//! The bridge owns the state; this optional WebView is only a projection of it.
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use tauri::Manager;

static OPENING: AtomicBool = AtomicBool::new(false);

struct OpenGuard {
    app: tauri::AppHandle,
    state: Arc<crate::BridgeState>,
}
impl Drop for OpenGuard {
    fn drop(&mut self) {
        OPENING.store(false, Ordering::Release);
        if self.state.shutting_down.load(Ordering::Acquire) {
            self.app.exit(0);
        }
    }
}

pub fn is_opening() -> bool {
    OPENING.load(Ordering::Acquire)
}

pub fn open(app: &tauri::AppHandle, state: Arc<crate::BridgeState>) {
    if state.shutting_down.load(Ordering::Acquire) || OPENING.swap(true, Ordering::AcqRel) {
        return;
    }
    let handle = app.clone();
    // Tauri dispatches native creation to its event thread. Calling build from
    // an event handler itself can deadlock WebView2; use one bounded worker.
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = OpenGuard {
            app: handle.clone(),
            state: state.clone(),
        };
        if state.shutting_down.load(Ordering::Acquire) {
            return;
        }
        let result = (|| -> tauri::Result<()> {
            let window = match handle.get_webview_window("main") {
                Some(window) => window,
                None => {
                    let config = handle
                        .config()
                        .app
                        .windows
                        .iter()
                        .find(|window| window.label == "main")
                        .expect("status window configuration");
                    tauri::WebviewWindowBuilder::from_config(&handle, config)?.build()?
                }
            };
            if state.shutting_down.load(Ordering::Acquire) {
                window.destroy()?;
                return Ok(());
            }
            window.show()?;
            window.unminimize()?;
            window.set_focus()?;
            Ok(())
        })();
        if let Err(error) = result {
            eprintln!("could not open image-sync status window: {error}");
        }
    });
}
