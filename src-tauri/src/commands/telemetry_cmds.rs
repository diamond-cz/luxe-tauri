use std::sync::Arc;

use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::telemetry::{Telemetry, TelemetryResult, TelemetryStatus};

pub(crate) fn setup(app: &AppHandle) {
    let service = Telemetry::new(
        app.path().app_local_data_dir().ok(),
        app.package_info().version.to_string(),
    );
    app.manage(Arc::clone(&service));
    service.start();
}

fn main_window(window: &WebviewWindow) -> TelemetryResult<()> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("window_not_allowed")
    }
}

#[tauri::command]
pub async fn telemetry_status(
    window: WebviewWindow,
    telemetry: State<'_, Arc<Telemetry>>,
) -> TelemetryResult<TelemetryStatus> {
    main_window(&window)?;
    Ok(telemetry.status().await)
}

#[tauri::command]
pub async fn telemetry_set_preferences(
    window: WebviewWindow,
    telemetry: State<'_, Arc<Telemetry>>,
    enabled: bool,
) -> TelemetryResult<TelemetryStatus> {
    main_window(&window)?;
    telemetry.inner().set_preferences(enabled).await?;
    Ok(telemetry.status().await)
}
