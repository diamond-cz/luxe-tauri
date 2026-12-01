//! Keep the event loop alive until native windows have released their WebViews.
//! Shared with the image-sync sidecar; never terminate browser processes here.

// Tauri's RESTART_EXIT_CODE cannot be prevented. Defer that request until our
// ordinary, preventable exit request has released all windows.
const PREPARE_RESTART: i32 = i32::MAX - 1;

pub fn request_restart(app: &tauri::AppHandle) {
    app.exit(PREPARE_RESTART);
}

#[derive(Debug, Default)]
pub struct WebviewExit {
    pending_code: Option<i32>,
}

#[derive(Debug, PartialEq)]
enum ExitAction {
    KeepRunning,
    DestroyWindows,
    Reissue(i32),
    Allow,
}

impl WebviewExit {
    fn action(&mut self, code: Option<i32>, has_windows: bool, background: bool) -> ExitAction {
        if code == Some(tauri::RESTART_EXIT_CODE) && !has_windows {
            return ExitAction::Allow;
        }
        if code.is_none() && self.pending_code.is_none() && background {
            return ExitAction::KeepRunning;
        }
        if has_windows {
            if self.pending_code.is_some() {
                return ExitAction::KeepRunning;
            }
            self.pending_code = Some(code.unwrap_or(0));
            return ExitAction::DestroyWindows;
        }
        if let Some(pending) = self.pending_code {
            if code != Some(pending) {
                return ExitAction::Reissue(pending);
            }
        }
        ExitAction::Allow
    }

    /// False means the caller must prevent this exit request. `destroy()` queues
    /// native destruction without JS close handlers; the final window emits a
    /// new exit request after Wry has released its controller and context.
    pub fn allow_exit(
        &mut self,
        app: &tauri::AppHandle,
        code: Option<i32>,
        background: bool,
    ) -> bool {
        // Manager::windows() requires Tauri's unstable feature. Both apps use
        // WebviewWindow, which the stable API enumerates without that feature.
        let windows = app.webview_windows();
        match self.action(code, !windows.is_empty(), background) {
            ExitAction::KeepRunning => false,
            ExitAction::DestroyWindows => {
                let mut failed = false;
                for window in windows.values() {
                    if let Err(error) = window.destroy() {
                        failed = true;
                        eprintln!(
                            "could not destroy window {} before exit: {error}",
                            window.label()
                        );
                    }
                }
                if failed {
                    self.pending_code = None;
                }
                false
            }
            ExitAction::Reissue(code) => {
                if code == PREPARE_RESTART {
                    app.request_restart();
                } else {
                    app.exit(code);
                }
                false
            }
            ExitAction::Allow if code == Some(PREPARE_RESTART) => {
                app.request_restart();
                false
            }
            ExitAction::Allow => true,
        }
    }
}

use tauri::Manager;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closing_last_status_window_keeps_bridge_alive_but_shutdown_exits() {
        let mut exit = WebviewExit::default();
        for _ in 0..20 {
            assert_eq!(exit.action(None, false, true), ExitAction::KeepRunning);
        }
        assert_eq!(exit.action(Some(0), false, true), ExitAction::Allow);
    }

    #[test]
    fn explicit_exit_destroys_windows_before_preserving_exit_code() {
        for code in [0, 7, PREPARE_RESTART] {
            let mut exit = WebviewExit::default();
            assert_eq!(
                exit.action(Some(code), true, false),
                ExitAction::DestroyWindows
            );
            assert_eq!(
                exit.action(Some(code), true, false),
                ExitAction::KeepRunning
            );
            assert_eq!(exit.action(None, false, false), ExitAction::Reissue(code));
            assert_eq!(exit.action(Some(code), false, false), ExitAction::Allow);
        }
    }

    #[test]
    fn real_restart_is_issued_only_after_window_teardown() {
        let mut exit = WebviewExit::default();
        assert_eq!(
            exit.action(Some(PREPARE_RESTART), true, false),
            ExitAction::DestroyWindows
        );
        assert_eq!(
            exit.action(None, false, false),
            ExitAction::Reissue(PREPARE_RESTART)
        );
        assert_eq!(
            exit.action(Some(tauri::RESTART_EXIT_CODE), false, false),
            ExitAction::Allow
        );
    }

    #[test]
    fn sidecar_shutdown_with_open_window_does_not_become_background_again() {
        let mut exit = WebviewExit::default();
        assert_eq!(exit.action(Some(0), true, true), ExitAction::DestroyWindows);
        assert_eq!(exit.action(None, false, true), ExitAction::Reissue(0));
        assert_eq!(exit.action(Some(0), false, true), ExitAction::Allow);
    }
}
