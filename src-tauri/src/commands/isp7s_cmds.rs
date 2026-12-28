//! ISP7S configuration adapters. Parsing and persistence infrastructure remain shared.
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

use crate::config::{isp7s_schema::Isp7sSchema, state_schema::ImageTableModeColumns};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

#[tauri::command]
pub fn get_isp7s_schema(app: AppHandle) -> AppResult<Isp7sSchema> {
    Isp7sSchema::load(&resolve_schema_path(&app)?)
}

fn resolve_schema_path(app: &AppHandle) -> AppResult<PathBuf> {
    if let Ok(base) = app.path().resource_dir() {
        for path in [base.join("resources/Isp7s.toml"), base.join("Isp7s.toml")] {
            if path.is_file() {
                return Ok(path);
            }
        }
    }
    let dev = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/Isp7s.toml");
    if dev.is_file() {
        return Ok(dev);
    }
    Err(AppError::NotFound("Isp7s.toml".into()))
}

#[tauri::command]
pub async fn save_isp7s_image_table_mode(
    state: State<'_, AppState>,
    mode: String,
    value: ImageTableModeColumns,
    legacy_other: ImageTableModeColumns,
) -> AppResult<()> {
    state
        .state_runtime
        .save_isp7s_image_table_mode(&mode, value, legacy_other)
        .await
}
