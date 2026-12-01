//! The bridge owns the state; this optional WebView is only a projection of it.
use std::sync::{atomic::Ordering, Arc, Mutex};
use tauri::Manager;

#[derive(Default)]
struct Creation {
    opening: bool,
    closing: bool,
    close_requested: bool,
}

impl Creation {
    fn begin(&mut self) -> bool {
        if self.opening || self.closing {
            return false;
        }
        self.opening = true;
        self.close_requested = false;
        true
    }

    fn request_close(&mut self) -> bool {
        if self.opening {
            self.close_requested = true;
            true
        } else {
            self.closing = true;
            false
        }
    }

    fn finish(&mut self) -> bool {
        self.opening = false;
        self.closing = self.close_requested;
        self.close_requested
    }
}

static CREATION: Mutex<Creation> = Mutex::new(Creation {
    opening: false,
    closing: false,
    close_requested: false,
});

fn trace(message: &str) {
    if std::env::var_os("LUXE_PLUGIN_LIFECYCLE_TRACE").is_some() {
        eprintln!("[luxe-status-window] {message}");
    }
}

struct OpenGuard {
    app: tauri::AppHandle,
    state: Arc<crate::BridgeState>,
}
impl Drop for OpenGuard {
    fn drop(&mut self) {
        let close = CREATION.lock().unwrap().finish();
        if close {
            if let Some(window) = self.app.get_webview_window("main") {
                if let Err(error) = window.destroy() {
                    eprintln!("could not close image-sync status window: {error}");
                }
            } else {
                CREATION.lock().unwrap().closing = false;
            }
        }
        if self.state.shutting_down.load(Ordering::Acquire) {
            self.app.exit(0);
        }
    }
}

pub fn is_opening() -> bool {
    CREATION.lock().unwrap().opening
}

pub fn on_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    if window.label() != "main" {
        return;
    }
    match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            // A native HWND can appear before the async WebView build returns.
            // Never destroy its parent while the controller is being created.
            if CREATION.lock().unwrap().request_close() {
                api.prevent_close();
                trace("close-deferred");
            }
        }
        tauri::WindowEvent::Destroyed => {
            CREATION.lock().unwrap().closing = false;
            trace("destroyed");
        }
        _ => {}
    }
}

pub fn open(app: &tauri::AppHandle, state: Arc<crate::BridgeState>) {
    if state.shutting_down.load(Ordering::Acquire) || !CREATION.lock().unwrap().begin() {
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
                    tauri::WebviewWindowBuilder::from_config(&handle, config)?
                        .visible(false)
                        .focused(false)
                        .build()?
                }
            };
            if state.shutting_down.load(Ordering::Acquire) {
                window.destroy()?;
                return Ok(());
            }
            window.show()?;
            window.unminimize()?;
            window.set_focus()?;
            trace("ready");
            Ok(())
        })();
        if let Err(error) = result {
            eprintln!("could not open image-sync status window: {error}");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::Creation;

    #[test]
    fn close_during_build_is_deferred_and_reopen_waits_for_destruction() {
        let mut creation = Creation::default();
        assert!(creation.begin());
        assert!(!creation.begin());
        assert!(creation.request_close());
        assert!(creation.finish());
        assert!(!creation.begin());
        creation.closing = false; // The native Destroyed event.
        assert!(creation.begin());
        assert!(!creation.finish());
    }

    #[test]
    fn normal_close_still_destroys_the_window_and_does_not_hide_it() {
        let mut creation = Creation::default();
        for _ in 0..20 {
            assert!(creation.begin());
            assert!(!creation.finish());
            assert!(!creation.request_close());
            assert!(!creation.begin());
            creation.closing = false;
        }
    }
}
