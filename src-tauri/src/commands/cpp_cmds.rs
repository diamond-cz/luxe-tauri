use std::path::PathBuf;
use std::sync::Arc;

use tauri::{AppHandle, Manager, State};

use crate::config::{FaceTableSchema, Isp6sSchema, NormalTableSchema};
use crate::cpp_parser::{
    card_source::{resolve_source, CardSourceHit, CardSourceSpec},
    path_query::{self, ValuesAtPath},
    search::{self, SectionInfo},
    types::{FieldEntry, ParseResult, StructNode},
};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

use crate::cpp_parser::snapshot_admission::{AdmissionFailure, SnapshotAdmission};
static SOURCE_SNAPSHOT_ADMISSION: once_cell::sync::Lazy<Arc<SnapshotAdmission>> =
    once_cell::sync::Lazy::new(|| Arc::new(SnapshotAdmission::default()));

#[derive(serde::Serialize)]
pub struct SourceSnapshotResult {
    pub document_id: String,
    pub session_id: u64,
    pub revision: u64,
    pub handle: String,
}

#[derive(serde::Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum SourceSnapshotResponse {
    Ok { value: SourceSnapshotResult },
    Busy { retry_after_ms: u32 },
    Error { code: String, message: String },
}

#[tauri::command]
pub async fn parse_source_snapshot(
    state: State<'_, AppState>,
    document_id: String,
    session_id: u64,
    revision: u64,
    contents: String,
) -> SourceSnapshotResponse {
    // Reject oversize or busy requests before an await or a retained String queue.
    // The permit moves into the worker: dropping this IPC future cannot unlock it early.
    let permit = match SOURCE_SNAPSHOT_ADMISSION.try_admit(contents.len()) {
        Ok(permit) => permit,
        Err(AdmissionFailure::TooLarge) => {
            return SourceSnapshotResponse::Error {
                code: "capacity".into(),
                message: "source snapshot exceeds 16 MiB".into(),
            }
        }
        Err(AdmissionFailure::Busy) => {
            return SourceSnapshotResponse::Busy {
                retry_after_ms: 120,
            }
        }
    };
    let cache = Arc::clone(&state.cpp_parser);
    match tauri::async_runtime::spawn_blocking(move || -> AppResult<SourceSnapshotResult> {
        let _permit = permit;
        let handle = cache.parse_snapshot(&document_id, contents)?;
        Ok(SourceSnapshotResult {
            document_id,
            session_id,
            revision,
            handle,
        })
    })
    .await
    {
        Ok(Ok(value)) => SourceSnapshotResponse::Ok { value },
        Ok(Err(error)) => SourceSnapshotResponse::Error {
            code: "parse".into(),
            message: error.to_string(),
        },
        Err(error) => SourceSnapshotResponse::Error {
            code: "task".into(),
            message: error.to_string(),
        },
    }
}

#[tauri::command]
pub fn release_source_snapshot(state: State<'_, AppState>, handle: String) {
    state.cpp_parser.release_snapshot(&handle);
}

fn resolve_path(p: &str) -> PathBuf {
    PathBuf::from(p)
}

#[tauri::command]
pub async fn parse_cpp_file(state: State<'_, AppState>, path: String) -> AppResult<ParseResult> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok((*parsed).clone())
}

#[tauri::command]
pub async fn cpp_get_fields_at_path(
    state: State<'_, AppState>,
    path: String,
    query: String,
) -> AppResult<Vec<FieldEntry>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(path_query::get_fields_at_path(&parsed, &query)
        .into_iter()
        .cloned()
        .collect())
}

#[tauri::command]
pub async fn cpp_get_values_at_path(
    state: State<'_, AppState>,
    path: String,
    query: String,
    key: Option<u8>,
) -> AppResult<ValuesAtPath> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(path_query::get_values_at_path(
        &parsed,
        &query,
        key.unwrap_or(0),
    ))
}

#[tauri::command]
pub async fn cpp_get_node_at_path(
    state: State<'_, AppState>,
    path: String,
    query: String,
) -> AppResult<Option<StructNode>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(path_query::get_node_at_path(&parsed, &query).cloned())
}

#[tauri::command]
pub async fn cpp_search_by_comment(
    state: State<'_, AppState>,
    path: String,
    pattern: String,
    case_sensitive: Option<bool>,
) -> AppResult<Vec<FieldEntry>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(
        search::search_by_comment(&parsed, &pattern, case_sensitive.unwrap_or(false))
            .into_iter()
            .cloned()
            .collect(),
    )
}

#[tauri::command]
pub async fn cpp_search_by_value(
    state: State<'_, AppState>,
    path: String,
    value: String,
) -> AppResult<Vec<FieldEntry>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(search::search_by_value(&parsed, &value)
        .into_iter()
        .cloned()
        .collect())
}

#[tauri::command]
pub async fn cpp_get_fields_by_line(
    state: State<'_, AppState>,
    path: String,
    line: u32,
) -> AppResult<Vec<FieldEntry>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(search::get_fields_by_line(&parsed, line)
        .into_iter()
        .cloned()
        .collect())
}

#[tauri::command]
pub async fn cpp_get_fields_in_range(
    state: State<'_, AppState>,
    path: String,
    start: u32,
    end: u32,
) -> AppResult<Vec<FieldEntry>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(search::get_fields_in_range(&parsed, start, end)
        .into_iter()
        .cloned()
        .collect())
}

#[tauri::command]
pub async fn cpp_get_section_names(
    state: State<'_, AppState>,
    path: String,
) -> AppResult<Vec<SectionInfo>> {
    let cache = Arc::clone(&state.cpp_parser);
    let p = resolve_path(&path);
    let parsed = tauri::async_runtime::spawn_blocking(move || cache.get(&p))
        .await
        .map_err(|err| AppError::Other(format!("join error: {err}")))??;
    Ok(search::get_section_names(&parsed))
}

#[tauri::command]
pub async fn cpp_clear_cache(state: State<'_, AppState>) -> AppResult<()> {
    state.cpp_parser.clear();
    Ok(())
}

#[tauri::command]
pub fn get_isp6s_schema(app: AppHandle) -> AppResult<Isp6sSchema> {
    let p = resolve_isp6s_path(&app)?;
    Isp6sSchema::load(&p)
}

#[tauri::command]
pub fn get_normal_table_schema(app: AppHandle) -> AppResult<NormalTableSchema> {
    let p = resolve_normal_table_path(&app)?;
    NormalTableSchema::load(&p)
}

#[tauri::command]
pub fn get_face_table_schema(app: AppHandle) -> AppResult<FaceTableSchema> {
    let p = resolve_face_table_path(&app)?;
    FaceTableSchema::load(&p)
}

#[tauri::command]
pub async fn cpp_resolve_card_source(
    state: State<'_, AppState>,
    path: String,
    spec: CardSourceSpec,
) -> AppResult<CardSourceHit> {
    let cache = Arc::clone(&state.cpp_parser);
    let path = resolve_path(&path);
    tauri::async_runtime::spawn_blocking(move || {
        let (source, parsed) = cache.pin(&path)?;
        resolve_source(&source, &parsed, &spec)
    })
    .await
    .map_err(|err| AppError::Other(format!("join error: {err}")))?
}

fn resolve_isp6s_path(app: &AppHandle) -> AppResult<PathBuf> {
    if let Ok(base) = app.path().resource_dir() {
        let p = base.join("resources").join("Isp6s.toml");
        if p.is_file() {
            return Ok(p);
        }
        let p = base.join("Isp6s.toml");
        if p.is_file() {
            return Ok(p);
        }
    }
    // Dev fallback — relative to CARGO_MANIFEST_DIR
    let dev = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("Isp6s.toml");
    if dev.is_file() {
        return Ok(dev);
    }
    Err(AppError::NotFound("Isp6s.toml".into()))
}

fn resolve_normal_table_path(app: &AppHandle) -> AppResult<PathBuf> {
    if let Ok(base) = app.path().resource_dir() {
        let p = base.join("resources").join("normal_table.toml");
        if p.is_file() {
            return Ok(p);
        }
        let p = base.join("normal_table.toml");
        if p.is_file() {
            return Ok(p);
        }
    }
    let dev = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("normal_table.toml");
    if dev.is_file() {
        return Ok(dev);
    }
    Err(AppError::NotFound("normal_table.toml".into()))
}

fn resolve_face_table_path(app: &AppHandle) -> AppResult<PathBuf> {
    if let Ok(base) = app.path().resource_dir() {
        let p = base.join("resources").join("face_table.toml");
        if p.is_file() {
            return Ok(p);
        }
        let p = base.join("face_table.toml");
        if p.is_file() {
            return Ok(p);
        }
    }
    let dev = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("face_table.toml");
    if dev.is_file() {
        return Ok(dev);
    }
    Err(AppError::NotFound("face_table.toml".into()))
}
