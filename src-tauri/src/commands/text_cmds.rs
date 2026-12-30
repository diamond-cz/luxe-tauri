use crate::document_files::{
    resolve_document_path, DocumentFiles, DocumentIdentity, DocumentResponse, OpenDocument,
    SaveAsTarget, SavedDocument,
};
use crate::error::AppResult;
use once_cell::sync::Lazy;
use parking_lot::Mutex;

// Exact on-disk baselines only. No draft, undo history or frontend session authority lives here.
static DOCUMENT_FILES: Lazy<Mutex<DocumentFiles>> =
    Lazy::new(|| Mutex::new(DocumentFiles::default()));

#[tauri::command]
pub async fn resolve_document_file(path: String) -> DocumentResponse<DocumentIdentity> {
    match tauri::async_runtime::spawn_blocking(move || resolve_document_path(Path::new(&path)))
        .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

#[tauri::command]
pub async fn open_document_file(path: String) -> DocumentResponse<OpenDocument> {
    match tauri::async_runtime::spawn_blocking(move || DOCUMENT_FILES.lock().open(Path::new(&path)))
        .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

#[tauri::command]
pub async fn refresh_document_file(disk_token: String) -> DocumentResponse<Option<OpenDocument>> {
    match tauri::async_runtime::spawn_blocking(move || DOCUMENT_FILES.lock().refresh(&disk_token))
        .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

#[tauri::command]
pub async fn prepare_document_copy(path: String) -> DocumentResponse<SaveAsTarget> {
    match tauri::async_runtime::spawn_blocking(move || {
        DOCUMENT_FILES.lock().prepare_copy(Path::new(&path))
    })
    .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

#[tauri::command]
pub async fn save_document_copy(
    source_token: String,
    target_token: String,
    contents: String,
) -> DocumentResponse<()> {
    match tauri::async_runtime::spawn_blocking(move || {
        DOCUMENT_FILES
            .lock()
            .save_copy(&source_token, &target_token, &contents)
    })
    .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

#[tauri::command]
pub async fn release_document_file(disk_token: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || DOCUMENT_FILES.lock().release(&disk_token))
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn save_document_file(
    path: String,
    expected_disk_token: String,
    contents: String,
) -> DocumentResponse<SavedDocument> {
    match tauri::async_runtime::spawn_blocking(move || {
        DOCUMENT_FILES
            .lock()
            .save(Path::new(&path), &expected_disk_token, &contents)
    })
    .await
    {
        Ok(result) => result.into(),
        Err(error) => DocumentResponse::Error {
            code: "task".into(),
            message: error.to_string(),
            native_code: None,
            recovery: Vec::new(),
        },
    }
}

use std::{
    collections::hash_map::DefaultHasher,
    hash::{Hash, Hasher},
    path::Path,
};

#[tauri::command]
pub fn read_text_file(path: String) -> AppResult<String> {
    Ok(crate::source_text::read_source(Path::new(&path))?)
}

#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> AppResult<()> {
    crate::source_text::write_source(Path::new(&path), &contents)?;
    Ok(())
}

#[tauri::command]
pub fn write_temp_text_file(name_hint: String, contents: String) -> AppResult<String> {
    let mut hasher = DefaultHasher::new();
    name_hint.hash(&mut hasher);
    let hash = hasher.finish();

    let hint = Path::new(&name_hint);
    let stem = hint
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("source")
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || *ch == '-' || *ch == '_')
        .collect::<String>();
    let stem = if stem.is_empty() {
        "source".into()
    } else {
        stem
    };
    let ext = hint
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("cpp");
    let dir = std::env::temp_dir()
        .join("luxe-tauri-drafts")
        .join(std::process::id().to_string());
    std::fs::create_dir_all(&dir)?;
    let path = dir.join(format!("{stem}-{hash:016x}.{ext}"));
    std::fs::write(&path, contents)?;
    Ok(path.to_string_lossy().into_owned())
}
