//! Host bootstrap and global app state injected via `tauri::State<AppState>`.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Manager};
use tokio::sync::Mutex;
use tokio::time::sleep;

use crate::config::state_file::STATE_FILE_NAME;
use crate::config::state_schema::ImageTableModeColumns;
use crate::config::StateStore;
use crate::cpp_parser::CppParserCache;
use crate::error::{AppError, AppResult};

pub struct AppState {
    pub state_store: Arc<StateStore>,
    pub state_runtime: Arc<StateRuntime>,
    pub cpp_parser: Arc<CppParserCache>,
}

impl AppState {
    /// Host-only bootstrap: resolve application paths, then use the existing
    /// path-driven persistence service. The caller keeps the existing setup order.
    pub fn load_store(app: &AppHandle) -> AppResult<StateStore> {
        let fallback = app
            .path()
            .app_config_dir()
            .map_err(|err| AppError::Path(err.to_string()))?
            .join(STATE_FILE_NAME);
        let development = cfg!(debug_assertions);
        let executable = if development {
            None
        } else {
            std::env::current_exe().ok()
        };
        load_bootstrap_store(
            development,
            Path::new(env!("CARGO_MANIFEST_DIR")),
            executable,
            fallback,
        )
    }

    pub fn new(state_store: StateStore) -> Self {
        let state_store = Arc::new(state_store);
        Self {
            state_runtime: Arc::new(StateRuntime::new(Arc::clone(&state_store))),
            state_store,
            cpp_parser: Arc::new(CppParserCache::new()),
        }
    }
}

const DEBOUNCE_MS: u64 = 200;

/// One host scheduling owner per managed store. Readers keep the original Arc;
/// all writes/flushes share this cancel slot, never a per-command debouncer.
pub struct StateRuntime {
    store: Arc<StateStore>,
    debouncer: Mutex<Option<JoinHandle<()>>>,
}

impl StateRuntime {
    pub fn new(store: Arc<StateStore>) -> Self {
        Self {
            store,
            debouncer: Mutex::new(None),
        }
    }

    pub async fn patch_section(
        self: &Arc<Self>,
        section: &str,
        value: serde_json::Value,
    ) -> AppResult<()> {
        self.store.patch_section(section, value)?;
        self.schedule_flush().await;
        Ok(())
    }

    pub async fn save_image_table_mode(
        self: &Arc<Self>,
        mode: &str,
        value: ImageTableModeColumns,
        legacy_other: ImageTableModeColumns,
    ) -> AppResult<()> {
        self.store
            .save_image_table_mode(mode, value, legacy_other)?;
        self.schedule_flush().await;
        Ok(())
    }

    pub async fn save_isp7s_image_table_mode(
        self: &Arc<Self>,
        mode: &str,
        value: ImageTableModeColumns,
        legacy_other: ImageTableModeColumns,
    ) -> AppResult<()> {
        self.store
            .save_isp7s_image_table_mode(mode, value, legacy_other)?;
        self.schedule_flush().await;
        Ok(())
    }

    pub async fn schedule_flush(self: &Arc<Self>) {
        let mut guard = self.debouncer.lock().await;
        if let Some(prev) = guard.take() {
            prev.abort();
        }
        let me = Arc::clone(&self.store);
        let task = tauri::async_runtime::spawn(async move {
            sleep(Duration::from_millis(DEBOUNCE_MS)).await;
            if let Err(err) = me.write_now() {
                tracing::error!(%err, "state.toml flush failed");
            }
        });
        *guard = Some(task);
    }

    pub async fn flush_now(self: &Arc<Self>) -> AppResult<()> {
        // Cancel any pending debounce, then write synchronously under this slot.
        let mut guard = self.debouncer.lock().await;
        if let Some(prev) = guard.take() {
            prev.abort();
        }
        self.store.write_now()
    }
}

/// Concrete host inputs keep both build-mode branches testable without an
/// AppHandle, a changed cwd, or access to real application/user configuration.
/// No new path authority: migration and fallback still belong to StateStore.
fn load_bootstrap_store(
    development: bool,
    manifest_dir: &Path,
    executable: Option<PathBuf>,
    fallback: PathBuf,
) -> AppResult<StateStore> {
    if development {
        return StateStore::load_development(manifest_dir, fallback);
    }
    let preferred = executable
        .and_then(|path| {
            path.parent()
                .map(|dir| dir.join("resources").join(STATE_FILE_NAME))
        })
        .unwrap_or_else(|| fallback.clone());
    StateStore::load_paths(preferred, fallback)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::StateRoot;
    use std::fs;
    use std::sync::atomic::{AtomicU64, Ordering};

    static NEXT: AtomicU64 = AtomicU64::new(0);
    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let nonce = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            for _ in 0..128 {
                let path = std::env::temp_dir().join(format!(
                    "luxe-state-bootstrap-{}-{nonce}-{}",
                    std::process::id(),
                    NEXT.fetch_add(1, Ordering::Relaxed)
                ));
                match fs::create_dir(&path) {
                    Ok(()) => return Self(path),
                    Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                    Err(error) => panic!("cannot create state bootstrap fixture: {error}"),
                }
            }
            panic!("state bootstrap fixture namespace exhausted")
        }
        fn fallback(&self) -> PathBuf {
            self.0.join("user/state.toml")
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn write_route(path: &Path, route: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut root = StateRoot::default();
        root.last_route = route.into();
        fs::write(path, toml::to_string_pretty(&root).unwrap()).unwrap();
    }

    #[tokio::test]
    async fn runtime_background_write_uses_the_real_200ms_task_and_same_store() {
        let fixture = Fixture::new();
        let store = StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap();
        let state = AppState::new(store);
        assert!(Arc::ptr_eq(&state.state_store, &state.state_runtime.store));
        state.state_store.root.write().last_route = "/scheduled".into();
        let before = std::time::Instant::now();
        state.state_runtime.schedule_flush().await;
        let task = state.state_runtime.debouncer.lock().await.take().unwrap();
        tokio::time::timeout(Duration::from_secs(5), task)
            .await
            .unwrap()
            .unwrap();
        assert!(before.elapsed() >= Duration::from_millis(DEBOUNCE_MS));
        let reloaded = StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap();
        assert_eq!(reloaded.snapshot().last_route, "/scheduled");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn concurrent_runtime_schedules_share_one_slot_and_flush_prevents_late_writes() {
        let fixture = Fixture::new();
        let state =
            AppState::new(StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap());
        let runtime = Arc::clone(&state.state_runtime);
        state.state_store.root.write().last_route = "/latest".into();
        runtime.schedule_flush().await;
        let first = runtime
            .debouncer
            .lock()
            .await
            .as_ref()
            .unwrap()
            .inner()
            .abort_handle();
        let mut jobs = Vec::new();
        for _ in 0..16 {
            let clone = Arc::clone(&runtime);
            jobs.push(tokio::spawn(async move {
                clone.schedule_flush().await;
            }));
        }
        for job in jobs {
            tokio::time::timeout(Duration::from_secs(5), job)
                .await
                .unwrap()
                .unwrap();
        }
        tokio::time::timeout(Duration::from_secs(5), async {
            while !first.is_finished() {
                tokio::task::yield_now().await;
            }
        })
        .await
        .unwrap();
        let pending = runtime
            .debouncer
            .lock()
            .await
            .as_ref()
            .unwrap()
            .inner()
            .abort_handle();
        runtime.flush_now().await.unwrap();
        assert!(runtime.debouncer.lock().await.is_none());
        tokio::time::timeout(Duration::from_secs(5), async {
            while !pending.is_finished() {
                tokio::task::yield_now().await;
            }
        })
        .await
        .unwrap();
        let root: StateRoot =
            toml::from_str(&fs::read_to_string(fixture.fallback()).unwrap()).unwrap();
        assert_eq!(root.last_route, "/latest");
        fs::write(fixture.fallback(), b"sentinel after flush").unwrap();
        tokio::time::sleep(Duration::from_millis(DEBOUNCE_MS + 50)).await;
        assert_eq!(
            fs::read(fixture.fallback()).unwrap(),
            b"sentinel after flush"
        );
        assert!(Arc::ptr_eq(&runtime, &state.state_runtime));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn mutation_precedes_schedule_wait_and_flush_queues_behind_the_same_cancel_lock() {
        let fixture = Fixture::new();
        let state =
            AppState::new(StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap());
        let runtime = Arc::clone(&state.state_runtime);
        let slot = runtime.debouncer.lock().await;
        // Poll the real methods once while the slot is held: mutation happens
        // synchronously, then the actual Tokio mutex queues patch before flush.
        let patch = runtime.patch_section("last_route", serde_json::json!("/queued"));
        tokio::pin!(patch);
        tokio::select! {
            biased;
            result = &mut patch => panic!("patch passed held slot: {result:?}"),
            _ = std::future::ready(()) => {}
        }
        assert_eq!(state.state_store.snapshot().last_route, "/queued");
        let flush = runtime.flush_now();
        tokio::pin!(flush);
        tokio::select! {
            biased;
            result = &mut flush => panic!("flush passed held slot: {result:?}"),
            _ = std::future::ready(()) => {}
        }
        drop(slot);
        tokio::time::timeout(Duration::from_secs(5), &mut patch)
            .await
            .unwrap()
            .unwrap();
        tokio::time::timeout(Duration::from_secs(5), &mut flush)
            .await
            .unwrap()
            .unwrap();
        assert!(runtime.debouncer.lock().await.is_none());
        let root: StateRoot =
            toml::from_str(&fs::read_to_string(fixture.fallback()).unwrap()).unwrap();
        assert_eq!(root.last_route, "/queued");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn flush_keeps_cancel_lock_while_waiting_for_the_real_writer_mutex() {
        let fixture = Fixture::new();
        let state =
            AppState::new(StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap());
        let runtime = Arc::clone(&state.state_runtime);
        let (held_tx, held_rx) = std::sync::mpsc::channel();
        let (release_tx, release_rx) = std::sync::mpsc::channel();
        let store = Arc::clone(&state.state_store);
        let blocker = std::thread::spawn(move || {
            store.with_writer_lock_for_test(|| {
                held_tx.send(()).unwrap();
                release_rx.recv_timeout(Duration::from_secs(5)).unwrap();
            })
        });
        held_rx.recv_timeout(Duration::from_secs(5)).unwrap();
        let flushing = Arc::clone(&runtime);
        let flush = tokio::spawn(async move { flushing.flush_now().await });
        tokio::time::timeout(Duration::from_secs(5), async {
            loop {
                if runtime.debouncer.try_lock().is_err() {
                    break;
                }
                tokio::task::yield_now().await;
            }
        })
        .await
        .unwrap();
        let scheduling = Arc::clone(&runtime);
        let mut patch = tokio::spawn(async move {
            scheduling
                .patch_section("last_route", serde_json::json!("/writer-wait"))
                .await
        });
        assert!(tokio::time::timeout(Duration::from_millis(20), &mut patch)
            .await
            .is_err());
        release_tx.send(()).unwrap();
        blocker.join().unwrap();
        tokio::time::timeout(Duration::from_secs(5), flush)
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        tokio::time::timeout(Duration::from_secs(5), patch)
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        runtime.flush_now().await.unwrap();
        assert!(runtime.debouncer.lock().await.is_none());
        let root: StateRoot =
            toml::from_str(&fs::read_to_string(fixture.fallback()).unwrap()).unwrap();
        assert_eq!(root.last_route, "/writer-wait");
    }

    #[tokio::test]
    async fn runtime_flush_failure_clears_pending_slot_and_recovers_with_same_store() {
        let fixture = Fixture::new();
        let state =
            AppState::new(StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap());
        let runtime = Arc::clone(&state.state_runtime);
        fs::remove_file(fixture.fallback()).unwrap();
        fs::create_dir(fixture.fallback()).unwrap();
        runtime
            .patch_section("last_route", serde_json::json!("/recover"))
            .await
            .unwrap();
        assert!(runtime.flush_now().await.is_err());
        assert!(runtime.debouncer.lock().await.is_none());
        fs::remove_dir(fixture.fallback()).unwrap();
        runtime.flush_now().await.unwrap();
        let root: StateRoot =
            toml::from_str(&fs::read_to_string(fixture.fallback()).unwrap()).unwrap();
        assert_eq!(root.last_route, "/recover");
        assert_eq!(state.state_store.snapshot().last_route, "/recover");
    }

    #[tokio::test]
    async fn rejected_mutations_neither_schedule_a_task_nor_replace_original_state() {
        let fixture = Fixture::new();
        let state =
            AppState::new(StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap());
        let before = serde_json::to_value(state.state_store.snapshot()).unwrap();
        let runtime = Arc::clone(&state.state_runtime);
        assert!(runtime
            .patch_section("mtk", serde_json::json!("not a section"))
            .await
            .is_err());
        assert!(runtime
            .save_image_table_mode(
                "unknown",
                ImageTableModeColumns::default(),
                ImageTableModeColumns::default()
            )
            .await
            .is_err());
        assert!(runtime.debouncer.lock().await.is_none());
        assert_eq!(
            serde_json::to_value(state.state_store.snapshot()).unwrap(),
            before
        );
    }

    #[test]
    fn development_bootstrap_keeps_manifest_preferred_then_legacy_then_user_precedence() {
        for (preferred, legacy, expected) in [
            (true, true, "/preferred"),
            (false, true, "/legacy"),
            (false, false, "/user"),
        ] {
            let fixture = Fixture::new();
            let manifest = fixture.0.join("project/src-tauri");
            let target = manifest.join("resources/state.toml");
            let old = fixture.0.join("project/resources/state.toml");
            write_route(&fixture.fallback(), "/user");
            if legacy {
                write_route(&old, "/legacy");
            }
            if preferred {
                write_route(&target, "/preferred");
            }
            let legacy_bytes = legacy.then(|| fs::read(&old).unwrap());
            let cwd = std::env::current_dir().unwrap();
            let store = load_bootstrap_store(
                true,
                &manifest,
                Some(fixture.0.join("ignored-release/LUXE.exe")),
                fixture.fallback(),
            )
            .unwrap();
            assert_eq!(store.path, target);
            assert_eq!(store.snapshot().last_route, expected);
            assert_eq!(std::env::current_dir().unwrap(), cwd);
            assert!(!fixture
                .0
                .join("ignored-release/resources/state.toml")
                .exists());
            if let Some(bytes) = legacy_bytes {
                assert_eq!(fs::read(&old).unwrap(), bytes);
            }
        }
    }

    #[test]
    fn release_bootstrap_uses_executable_resources_and_no_executable_uses_user_path() {
        for (executable, expected) in [(true, "/portable"), (false, "/user")] {
            let fixture = Fixture::new();
            let binary = fixture.0.join("portable/LUXE.exe");
            let portable = binary.parent().unwrap().join("resources/state.toml");
            write_route(&portable, "/portable");
            write_route(&fixture.fallback(), "/user");
            let store = load_bootstrap_store(
                false,
                &fixture.0.join("ignored-manifest/src-tauri"),
                executable.then_some(binary),
                fixture.fallback(),
            )
            .unwrap();
            assert_eq!(
                store.path,
                if executable {
                    portable
                } else {
                    fixture.fallback()
                }
            );
            assert_eq!(store.snapshot().last_route, expected);
            assert!(!fixture.0.join("ignored-manifest").exists());
        }
    }

    #[test]
    fn missing_portable_bootstrap_migrates_user_state_without_removing_its_source() {
        let fixture = Fixture::new();
        let binary = fixture.0.join("portable/LUXE.exe");
        write_route(&fixture.fallback(), "/user");
        let original = fs::read(fixture.fallback()).unwrap();
        let store =
            load_bootstrap_store(false, Path::new("unused"), Some(binary), fixture.fallback())
                .unwrap();
        assert_eq!(store.path, fixture.0.join("portable/resources/state.toml"));
        assert_eq!(store.snapshot().last_route, "/user");
        assert_eq!(fs::read(fixture.fallback()).unwrap(), original);
    }

    #[test]
    fn blocked_portable_parent_uses_fallback_without_changing_permissions_or_legacy() {
        let fixture = Fixture::new();
        let binary = fixture.0.join("blocked/LUXE.exe");
        fs::write(fixture.0.join("blocked"), b"file not directory").unwrap();
        write_route(&fixture.fallback(), "/user");
        let store =
            load_bootstrap_store(false, Path::new("unused"), Some(binary), fixture.fallback())
                .unwrap();
        assert_eq!(store.path, fixture.fallback());
        assert_eq!(store.snapshot().last_route, "/user");
        assert_eq!(
            fs::read(fixture.0.join("blocked")).unwrap(),
            b"file not directory"
        );
    }

    #[test]
    fn malformed_preferred_is_preserved_and_existing_fallback_still_wins() {
        let fixture = Fixture::new();
        let binary = fixture.0.join("portable/LUXE.exe");
        let preferred = fixture.0.join("portable/resources/state.toml");
        fs::create_dir_all(preferred.parent().unwrap()).unwrap();
        fs::write(&preferred, b"[invalid").unwrap();
        write_route(&fixture.fallback(), "/user");
        let store = load_bootstrap_store(
            false,
            Path::new("unused"),
            Some(binary.clone()),
            fixture.fallback(),
        )
        .unwrap();
        assert_eq!(store.path, fixture.fallback());
        assert_eq!(store.snapshot().last_route, "/user");
        assert_eq!(fs::read(&preferred).unwrap(), b"[invalid");
        fs::remove_file(fixture.fallback()).unwrap();
        let error =
            load_bootstrap_store(false, Path::new("unused"), Some(binary), fixture.fallback())
                .err()
                .unwrap();
        assert!(error.to_string().starts_with("TOML deserialize error:"));
        assert_eq!(fs::read(&preferred).unwrap(), b"[invalid");
        assert!(!fixture.fallback().exists());
    }

    #[test]
    fn bootstrap_defaults_and_app_state_share_the_same_single_store() {
        let fixture = Fixture::new();
        let store =
            load_bootstrap_store(false, Path::new("unused"), None, fixture.fallback()).unwrap();
        assert_eq!(store.path, fixture.fallback());
        assert_eq!(store.snapshot().last_route, StateRoot::default().last_route);
        let state = AppState::new(store);
        let commands_store = Arc::clone(&state.state_store);
        assert!(Arc::ptr_eq(&commands_store, &state.state_store));
        commands_store.root.write().last_route = "/settings".into();
        assert_eq!(state.state_store.snapshot().last_route, "/settings");
        commands_store.write_now().unwrap();
        let reloaded = StateStore::load_paths(fixture.fallback(), fixture.fallback()).unwrap();
        assert_eq!(reloaded.snapshot().last_route, "/settings");
    }
}
