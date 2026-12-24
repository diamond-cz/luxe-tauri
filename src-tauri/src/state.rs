//! Host bootstrap and global app state injected via `tauri::State<AppState>`.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use crate::config::state_file::STATE_FILE_NAME;
use crate::config::StateStore;
use crate::cpp_parser::CppParserCache;
use crate::error::{AppError, AppResult};

pub struct AppState {
    pub state_store: Arc<StateStore>,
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
        Self {
            state_store: Arc::new(state_store),
            cpp_parser: Arc::new(CppParserCache::new()),
        }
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
