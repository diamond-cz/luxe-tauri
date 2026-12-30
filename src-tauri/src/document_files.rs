//! File snapshots, not editable drafts. The WebView remains the sole document-session owner.
//! Tokens identify exact retained disk bytes; no digest algorithm or timestamp-only comparison.
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::Serialize;

use crate::source_text::{decode, encode, Encoding};
#[path = "safe_replace.rs"]
mod safe_replace;

const FILE_LIMIT: usize = 16 * 1024 * 1024;
const BASELINE_BUDGET: usize = 64 * 1024 * 1024;
const BASELINE_LIMIT: usize = 32;
static NEXT_ID: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum DocumentResponse<T> {
    Ok {
        value: T,
    },
    Error {
        code: String,
        message: String,
        native_code: Option<i32>,
        recovery: Vec<String>,
    },
}
impl<T> From<Result<T, DocumentFailure>> for DocumentResponse<T> {
    fn from(result: Result<T, DocumentFailure>) -> Self {
        match result {
            Ok(value) => Self::Ok { value },
            Err(error) => Self::Error {
                code: error.code.into(),
                message: error.message,
                native_code: error.native_code,
                recovery: error.recovery,
            },
        }
    }
}

#[derive(Debug)]
pub struct DocumentFailure {
    pub code: &'static str,
    pub message: String,
    pub native_code: Option<i32>,
    pub recovery: Vec<String>,
}
impl DocumentFailure {
    fn new(code: &'static str, message: impl ToString) -> Self {
        Self {
            code,
            message: message.to_string(),
            native_code: None,
            recovery: Vec::new(),
        }
    }
}
impl From<safe_replace::ReplacementFailure> for DocumentFailure {
    fn from(failure: safe_replace::ReplacementFailure) -> Self {
        let mut result = Self::new("recovery_required", &failure.error);
        result.native_code = failure.error.raw_os_error();
        result.recovery = failure
            .original_backup
            .into_iter()
            .chain(failure.replacement)
            .map(|path| path.to_string_lossy().into_owned())
            .collect();
        result
    }
}

impl From<std::io::Error> for DocumentFailure {
    fn from(error: std::io::Error) -> Self {
        let mut failure = Self::new("io", &error);
        failure.native_code = error.raw_os_error();
        failure
    }
}

#[derive(Debug, Serialize)]
pub struct DocumentIdentity {
    pub canonical_path: String,
}

/// Resolve an existing regular source without reading its text or leasing a baseline.
/// Exact OS canonical paths only: no blanket case folding or hard-link/file-ID claim.
pub fn resolve_document_path(path: &Path) -> Result<DocumentIdentity, DocumentFailure> {
    let canonical = fs::canonicalize(path)?;
    if !canonical.metadata()?.is_file() {
        return Err(DocumentFailure::new("io", "source is not a regular file"));
    }
    let canonical_path = canonical
        .to_str()
        .ok_or_else(|| DocumentFailure::new("io", "source path is not valid Unicode"))?
        .to_owned();
    Ok(DocumentIdentity { canonical_path })
}

#[derive(Serialize)]
pub struct OpenDocument {
    pub canonical_path: String,
    pub text: String,
    pub disk_token: String,
    pub encoding: String,
    pub newline: String,
}
#[derive(Debug, Serialize)]
pub struct SavedDocument {
    pub disk_token: String,
}
#[derive(Debug, Serialize)]
pub struct SaveAsTarget {
    pub canonical_path: String,
    pub target_token: String,
    pub exists: bool,
}
struct TargetBaseline {
    path: PathBuf,
    bytes: Option<Vec<u8>>,
    encoding: Encoding,
    recovery: Option<(Option<i32>, Vec<String>)>,
}
struct Baseline {
    path: PathBuf,
    bytes: Vec<u8>,
    encoding: Encoding,
    endings: Vec<bool>,
    recovery: Option<(Option<i32>, Vec<String>)>,
}
#[derive(Default)]
pub struct DocumentFiles {
    baselines: HashMap<String, Baseline>,
    targets: HashMap<String, TargetBaseline>,
}
fn bounded_read(path: &Path) -> Result<Vec<u8>, DocumentFailure> {
    let mut bytes = Vec::new();
    fs::File::open(path)?
        .take((FILE_LIMIT + 1) as u64)
        .read_to_end(&mut bytes)?;
    if bytes.len() > FILE_LIMIT {
        return Err(DocumentFailure::new("capacity", "source exceeds 16 MiB"));
    }
    Ok(bytes)
}
fn requested_identity(path: &Path, known: &Path) -> bool {
    if path == known {
        return true;
    }
    if let Ok(canonical) = fs::canonicalize(path) {
        return canonical == known;
    }
    // Only the returned canonical identity (or its canonical parent + same filename)
    // is accepted after deletion; arbitrary missing paths must not expose recovery data.
    match (path.parent(), path.file_name()) {
        (Some(parent), Some(name)) => {
            fs::canonicalize(parent).is_ok_and(|parent| parent.join(name) == known)
        }
        _ => false,
    }
}

fn token() -> String {
    format!(
        "{}:{}",
        std::process::id(),
        NEXT_ID.fetch_add(1, Ordering::Relaxed)
    )
}
fn endings(text: &str) -> Vec<bool> {
    text.match_indices('\n')
        .map(|(index, _)| index > 0 && text.as_bytes()[index - 1] == b'\r')
        .collect()
}
fn newline_kind(endings: &[bool]) -> &'static str {
    if endings.iter().any(|v| *v) && endings.iter().any(|v| !*v) {
        "mixed"
    } else if endings.first() == Some(&true) {
        "crlf"
    } else {
        "lf"
    }
}
fn disk_text(text: &str, original: &[bool]) -> Result<String, DocumentFailure> {
    let normalized = text.replace("\r\n", "\n");
    if newline_kind(original) == "mixed" && normalized.matches('\n').count() != original.len() {
        return Err(DocumentFailure::new(
            "mixed_newlines",
            "line count changed in mixed-newline source; save to a separate file",
        ));
    }
    let mut output = String::with_capacity(normalized.len());
    for (index, part) in normalized.split_inclusive('\n').enumerate() {
        if let Some(body) = part.strip_suffix('\n') {
            output.push_str(body);
            if original
                .get(index)
                .copied()
                .unwrap_or_else(|| original.first().copied().unwrap_or(false))
            {
                output.push('\r');
            }
            output.push('\n');
        } else {
            output.push_str(part);
        }
    }
    Ok(output)
}

impl DocumentFiles {
    /// Read-only exact-byte probe. Unchanged files allocate no new baseline lease.
    /// A changed file is decoded and leased through the same bounded open path.
    pub fn refresh(&mut self, disk_token: &str) -> Result<Option<OpenDocument>, DocumentFailure> {
        let baseline = self
            .baselines
            .get(disk_token)
            .ok_or_else(|| DocumentFailure::new("conflict", "source lease expired"))?;
        if let Some((native_code, paths)) = baseline.recovery.as_ref() {
            let mut failure = DocumentFailure::new("recovery_required", "source requires recovery");
            failure.native_code = *native_code;
            failure.recovery = paths.clone();
            return Err(failure);
        }
        let path = fs::canonicalize(&baseline.path)?;
        if path != baseline.path {
            return Err(DocumentFailure::new(
                "conflict",
                "source canonical target changed",
            ));
        }
        let bytes = bounded_read(&path)?;
        if bytes == baseline.bytes {
            return Ok(None);
        }
        self.open_bytes(path, bytes).map(Some)
    }

    pub fn open(&mut self, path: &Path) -> Result<OpenDocument, DocumentFailure> {
        let path = fs::canonicalize(path)?;
        let bytes = bounded_read(&path)?;
        self.open_bytes(path, bytes)
    }

    fn open_bytes(
        &mut self,
        path: PathBuf,
        bytes: Vec<u8>,
    ) -> Result<OpenDocument, DocumentFailure> {
        let (text, encoding) = decode(&bytes).map_err(|e| DocumentFailure::new("encoding", e))?;
        let used: usize = self
            .baselines
            .values()
            .map(|baseline| baseline.bytes.len())
            .sum();
        if used + bytes.len() > BASELINE_BUDGET || self.baselines.len() >= BASELINE_LIMIT {
            return Err(DocumentFailure::new(
                "capacity",
                "disk baseline budget exhausted",
            ));
        }
        // Each open owns a separate lease. Releasing an ignored read cannot invalidate
        // a baseline adopted by another reader, even for identical canonical paths.
        let token = token();
        let endings = endings(&text);
        let result = OpenDocument {
            canonical_path: path.to_string_lossy().into_owned(),
            text,
            disk_token: token.clone(),
            encoding: format!("{encoding:?}"),
            newline: newline_kind(&endings).into(),
        };
        self.baselines.insert(
            token,
            Baseline {
                path,
                bytes,
                encoding,
                endings,
                recovery: None,
            },
        );
        Ok(result)
    }

    pub fn release(&mut self, disk_token: &str) {
        self.baselines.remove(disk_token);
        self.targets.remove(disk_token);
    }

    pub fn prepare_copy(&mut self, target: &Path) -> Result<SaveAsTarget, DocumentFailure> {
        let parent = target
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .ok_or_else(|| DocumentFailure::new("io", "save target must be absolute"))?;
        if !target.is_absolute() {
            return Err(DocumentFailure::new("io", "save target must be absolute"));
        }
        let name = target
            .file_name()
            .ok_or_else(|| DocumentFailure::new("io", "save target has no filename"))?;
        let path = fs::canonicalize(parent)?.join(name);
        let (path, bytes, encoding) = if path.try_exists()? {
            let path = fs::canonicalize(path)?;
            let bytes = bounded_read(&path)?;
            let (_, encoding) =
                decode(&bytes).map_err(|error| DocumentFailure::new("encoding", error))?;
            (path, Some(bytes), encoding)
        } else {
            (path, None, Encoding::Utf8)
        };
        let used: usize = self
            .targets
            .values()
            .map(|target| target.bytes.as_ref().map_or(0, Vec::len))
            .sum();
        if self.targets.len() >= 16 || used + bytes.as_ref().map_or(0, Vec::len) > BASELINE_BUDGET {
            return Err(DocumentFailure::new(
                "capacity",
                "save-copy target budget exhausted",
            ));
        }
        let id = token();
        let result = SaveAsTarget {
            canonical_path: path.to_string_lossy().into_owned(),
            target_token: id.clone(),
            exists: bytes.is_some(),
        };
        self.targets.insert(
            id,
            TargetBaseline {
                path,
                bytes,
                encoding,
                recovery: None,
            },
        );
        Ok(result)
    }

    /// Save a separate copy: never rename, clean, or retarget the source session.
    pub fn save_copy(
        &mut self,
        source_token: &str,
        target_token: &str,
        text: &str,
    ) -> Result<(), DocumentFailure> {
        self.save_copy_with(
            source_token,
            target_token,
            text,
            |_, _| Ok(()),
            |temporary, target, original| {
                safe_replace::commit(temporary, target, original, replace)
            },
            |temporary, target| fs::hard_link(temporary, target),
            |temporary| fs::remove_file(temporary),
        )
    }

    // Concrete operation seams for deterministic TEMP postconditions. No global
    // fault state or alternate copy implementation; production uses the original
    // sync, native replacement, no-clobber publication and cleanup operations.
    fn save_copy_with(
        &mut self,
        source_token: &str,
        target_token: &str,
        text: &str,
        after_write: impl FnOnce(&Path, &Path) -> std::io::Result<()>,
        commit: impl FnOnce(&Path, &Path, &[u8]) -> Result<(), safe_replace::ReplacementFailure>,
        publish: impl FnOnce(&Path, &Path) -> std::io::Result<()>,
        cleanup: impl Fn(&Path) -> std::io::Result<()>,
    ) -> Result<(), DocumentFailure> {
        let source = self
            .baselines
            .get(source_token)
            .ok_or_else(|| DocumentFailure::new("conflict", "source lease expired"))?;
        let target = self
            .targets
            .get(target_token)
            .ok_or_else(|| DocumentFailure::new("conflict", "save target lease expired"))?;
        if let Some((native_code, paths)) = target.recovery.as_ref() {
            let mut failure = DocumentFailure::new(
                "recovery_required",
                "resolve the prior copy failure before retrying",
            );
            failure.native_code = *native_code;
            failure.recovery = paths.clone();
            return Err(failure);
        }
        if source.path == target.path {
            return Err(DocumentFailure::new(
                "same_source",
                "use Save for the current source",
            ));
        }
        if self
            .baselines
            .values()
            .any(|baseline| baseline.path == target.path)
        {
            return Err(DocumentFailure::new("target_open", "Save As target is already open; edit and save through its existing document session"));
        }
        let normalized = text.replace("\r\n", "\n");
        // Preserve mixed source endings when possible; after line insertion the copy adopts
        // the source's first ending explicitly, without rewriting the original document.
        let serialized = if newline_kind(&source.endings) == "mixed"
            && normalized.matches('\n').count() != source.endings.len()
        {
            disk_text(&normalized, &source.endings[..1])?
        } else {
            disk_text(&normalized, &source.endings)?
        };
        let bytes = encode(&serialized, target.encoding)
            .map_err(|error| DocumentFailure::new("encoding", error))?;
        if bytes.len() > FILE_LIMIT {
            return Err(DocumentFailure::new("capacity", "copy exceeds 16 MiB"));
        }
        let verify = || -> Result<(), DocumentFailure> {
            match &target.bytes {
                Some(expected) => {
                    if bounded_read(&target.path)? != *expected {
                        return Err(DocumentFailure::new("conflict", "save target changed"));
                    }
                    if fs::metadata(&target.path)?.permissions().readonly() {
                        return Err(DocumentFailure::new("io", "save target is read-only"));
                    }
                }
                None if target.path.try_exists()? => {
                    return Err(DocumentFailure::new("conflict", "save target appeared"))
                }
                None => {}
            }
            Ok(())
        };
        verify()?;
        if target.bytes.is_some() {
            safe_replace::check_copy_target(&source.path, &target.path)?;
        }
        safe_replace::check_artifact_budget(
            &target.path,
            if target.bytes.is_some() { 2 } else { 1 },
            bytes.len() as u64
                + target
                    .bytes
                    .as_ref()
                    .map_or(0, |original| original.len() as u64),
        )?;
        let temporary = target.path.with_file_name(format!(
            ".luxe-copy-{}-{}.tmp",
            std::process::id(),
            NEXT_ID.fetch_add(1, Ordering::Relaxed)
        ));
        let mut created = false;
        let mut replacement_started = false;
        let mut result = (|| -> Result<(), DocumentFailure> {
            let mut file = safe_replace::create_restricted(&temporary, &source.path)?;
            created = true;
            file.write_all(&bytes)?;
            file.sync_all()?;
            drop(file);
            after_write(&temporary, &target.path)?;
            verify()?;
            if let Some(original) = target.bytes.as_ref() {
                replacement_started = true;
                commit(&temporary, &target.path, original).map_err(DocumentFailure::from)?;
            } else {
                // Same-directory hard-link publication is no-clobber even if a writer wins
                // after verify. Unsupported filesystems fail closed; never fallback to overwrite.
                publish(&temporary, &target.path).map_err(|error| {
                    if error.kind() == std::io::ErrorKind::AlreadyExists {
                        DocumentFailure::new("conflict", error)
                    } else {
                        error.into()
                    }
                })?;
                if let Err(error) = cleanup(&temporary) {
                    tracing::warn!(path = %temporary.display(), %error, "copy committed; extra temporary hard link retained after cleanup failure");
                }
            }
            Ok(())
        })();
        if result.is_err() && created && !replacement_started {
            if let Err(cleanup_error) = cleanup(&temporary) {
                if temporary.is_file() {
                    let failure = result.as_mut().expect_err("copy failed before cleanup");
                    // Do not silently strand an owned partial/full replacement or
                    // permit blind retries while its cleanup is unresolved.
                    failure.message = format!("{}; copy temporary cleanup failed (cleanup native code {:?}): {cleanup_error}", failure.message, cleanup_error.raw_os_error());
                    failure.code = "recovery_required";
                    // native_code continues to describe the primary operation;
                    // cleanup diagnostics never silently replace its provenance.
                    failure
                        .recovery
                        .push(temporary.to_string_lossy().into_owned());
                }
            }
        }
        if let Err(failure) = result.as_ref() {
            if failure.code == "recovery_required" {
                self.targets
                    .get_mut(target_token)
                    .expect("target retained")
                    .recovery = Some((failure.native_code, failure.recovery.clone()));
            }
        }
        if result.is_ok() {
            self.targets.remove(target_token);
        }
        result
    }

    pub fn save(
        &mut self,
        path: &Path,
        expected_token: &str,
        text: &str,
    ) -> Result<SavedDocument, DocumentFailure> {
        self.save_with(path, expected_token, text, replace)
    }

    fn save_with(
        &mut self,
        path: &Path,
        expected_token: &str,
        text: &str,
        commit: impl FnOnce(&Path, &Path) -> std::io::Result<()>,
    ) -> Result<SavedDocument, DocumentFailure> {
        let baseline = self.baselines.get(expected_token).ok_or_else(|| {
            DocumentFailure::new(
                "conflict",
                "disk token is stale or belongs to another source",
            )
        })?;
        if !requested_identity(path, &baseline.path) {
            return Err(DocumentFailure::new(
                "conflict",
                "disk token belongs to another source",
            ));
        }
        if let Some((native_code, paths)) = baseline.recovery.as_ref() {
            let mut failure = DocumentFailure::new(
                "recovery_required",
                "resolve the prior replacement failure before retrying",
            );
            failure.native_code = *native_code;
            failure.recovery = paths.clone();
            return Err(failure);
        }
        let path = fs::canonicalize(path)?;
        if baseline.path != path {
            return Err(DocumentFailure::new(
                "conflict",
                "disk token belongs to another source",
            ));
        }
        if bounded_read(&path)? != baseline.bytes {
            return Err(DocumentFailure::new("conflict", "source changed on disk"));
        }
        let text = disk_text(text, &baseline.endings)?;
        let bytes =
            encode(&text, baseline.encoding).map_err(|e| DocumentFailure::new("encoding", e))?;
        let used: usize = self.baselines.values().map(|b| b.bytes.len()).sum();
        if bytes.len() > FILE_LIMIT || used - baseline.bytes.len() + bytes.len() > BASELINE_BUDGET {
            return Err(DocumentFailure::new(
                "capacity",
                "source or baseline budget exceeded",
            ));
        }
        safe_replace::check_artifact_budget(&path, 2, (bytes.len() + baseline.bytes.len()) as u64)?;
        let temporary = path.with_file_name(format!(
            ".luxe-{}-{}.tmp",
            std::process::id(),
            NEXT_ID.fetch_add(1, Ordering::Relaxed)
        ));
        let mut created = false;
        let mut replacement_started = false;
        let result = (|| -> Result<(), DocumentFailure> {
            if !fs::metadata(&path)?.is_file() || fs::metadata(&path)?.permissions().readonly() {
                return Err(DocumentFailure::new(
                    "io",
                    "source is not a writable regular file",
                ));
            }
            let mut file = safe_replace::create_restricted(&temporary, &path)?;
            created = true;
            file.write_all(&bytes)?;
            file.sync_all()?;
            drop(file);
            // This check is NOT an OS compare-and-swap against noncooperating writers.
            if bounded_read(&path)? != baseline.bytes {
                return Err(DocumentFailure::new(
                    "conflict",
                    "source changed before replacement",
                ));
            }
            replacement_started = true;
            safe_replace::commit(&temporary, &path, &baseline.bytes, commit)
                .map_err(DocumentFailure::from)?;
            Ok(())
        })();
        if result.is_err() && created && !replacement_started {
            let _ = fs::remove_file(&temporary);
        }
        if let Err(failure) = result.as_ref() {
            if failure.code == "recovery_required" {
                self.baselines
                    .get_mut(expected_token)
                    .expect("baseline retained")
                    .recovery = Some((failure.native_code, failure.recovery.clone()));
            }
        }
        result?;
        let next = token();
        let mut baseline = self
            .baselines
            .remove(expected_token)
            .expect("baseline retained under exclusive service access");
        baseline.bytes = bytes;
        baseline.endings = endings(&text);
        self.baselines.insert(next.clone(), baseline);
        Ok(SavedDocument { disk_token: next })
    }
}

#[cfg(windows)]
fn replace(temporary: &Path, target: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{ReplaceFileW, REPLACE_FILE_FLAGS};
    let source: Vec<u16> = temporary.as_os_str().encode_wide().chain(Some(0)).collect();
    let target: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    // Both paths are live terminated buffers, same directory/volume; no pre-delete or backup overwrite.
    unsafe {
        ReplaceFileW(
            PCWSTR(target.as_ptr()),
            PCWSTR(source.as_ptr()),
            PCWSTR::null(),
            REPLACE_FILE_FLAGS(0),
            None,
            None,
        )
    }
    // Preserve the Win32 code (not merely a formatted HRESULT) for recovery diagnostics.
    .map_err(|error| std::io::Error::from_raw_os_error(error.code().0 & 0xffff))
}
#[cfg(not(windows))]
fn replace(temporary: &Path, target: &Path) -> std::io::Result<()> {
    fs::rename(temporary, target)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(bytes: &[u8]) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "luxe-document-{}-{}",
            std::process::id(),
            NEXT_ID.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("AE.cpp");
        fs::write(&path, bytes).unwrap();
        path
    }
    #[test]
    fn refresh_compares_bytes_without_new_unchanged_leases_and_preserves_old_save_conflicts() {
        let path = fixture(b"int value = 1;\r\n");
        let mut files = DocumentFiles::default();
        let original = files.open(&path).unwrap();
        for _ in 0..4 {
            assert!(files.refresh(&original.disk_token).unwrap().is_none());
        }
        assert_eq!(files.baselines.len(), 1);
        // Same byte count; detection is independent of timestamp granularity.
        fs::write(&path, b"int value = 9;\r\n").unwrap();
        let changed = files.refresh(&original.disk_token).unwrap().unwrap();
        assert_eq!(changed.text, "int value = 9;\r\n");
        assert_eq!(changed.newline, "crlf");
        assert_eq!(changed.canonical_path, original.canonical_path);
        assert_ne!(changed.disk_token, original.disk_token);
        assert_eq!(
            files
                .save(&path, &original.disk_token, "overwrite")
                .unwrap_err()
                .code,
            "conflict"
        );
        assert!(files.refresh(&changed.disk_token).unwrap().is_none());
        files.release(&changed.disk_token);
        files.release(&original.disk_token);
        assert!(files.baselines.is_empty());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn refresh_missing_invalid_encoding_and_oversize_leave_the_old_baseline_untouched() {
        let path = fixture(b"original");
        let mut files = DocumentFiles::default();
        let original = files.open(&path).unwrap();
        fs::remove_file(&path).unwrap();
        assert!(files.refresh(&original.disk_token).is_err());
        fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();
        assert!(files.refresh(&original.disk_token).is_err());
        let file = fs::File::create(&path).unwrap();
        file.set_len((FILE_LIMIT + 1) as u64).unwrap();
        drop(file);
        assert!(files.refresh(&original.disk_token).is_err());
        assert_eq!(files.baselines.len(), 1);
        assert_eq!(files.baselines[&original.disk_token].bytes, b"original");
        fs::write(&path, b"recreated").unwrap();
        assert_eq!(
            files.refresh(&original.disk_token).unwrap().unwrap().text,
            "recreated"
        );
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn copy_uses_checked_target_and_never_changes_the_source_lease() {
        let path = fixture(b"source\r\n");
        let mut files = DocumentFiles::default();
        let source = files.open(&path).unwrap();
        let target = path.with_file_name("copy.cpp");
        let prepared = files.prepare_copy(&target).unwrap();
        assert!(!prepared.exists);
        files
            .save_copy(&source.disk_token, &prepared.target_token, "copy\n")
            .unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"copy\r\n");
        assert_eq!(fs::read(&path).unwrap(), b"source\r\n");
        files
            .save(&path, &source.disk_token, "source edit\n")
            .unwrap();
        let existing = files.prepare_copy(&target).unwrap();
        fs::write(&target, b"external").unwrap();
        assert_eq!(
            files
                .save_copy("expired-source", &existing.target_token, "bad")
                .unwrap_err()
                .code,
            "conflict"
        );
        let current = files.open(&path).unwrap();
        assert_eq!(
            files
                .save_copy(&current.disk_token, &existing.target_token, "bad")
                .unwrap_err()
                .code,
            "conflict"
        );
        assert_eq!(fs::read(&target).unwrap(), b"external");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn copy_replaces_an_unchanged_existing_target_with_original_encoding() {
        let path = fixture(b"source\r\n");
        let target = path.with_file_name("existing.cpp");
        fs::write(
            &target,
            encode("old target\r\n", Encoding::Utf16Le).unwrap(),
        )
        .unwrap();
        let mut files = DocumentFiles::default();
        let source = files.open(&path).unwrap();
        let prepared = files.prepare_copy(&target).unwrap();
        assert!(prepared.exists);
        files
            .save_copy(&source.disk_token, &prepared.target_token, "new target\n")
            .unwrap();
        assert_eq!(
            fs::read(&target).unwrap(),
            encode("new target\r\n", Encoding::Utf16Le).unwrap()
        );
        assert_eq!(fs::read(&path).unwrap(), b"source\r\n");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn copy_cannot_overwrite_another_open_document_session() {
        let path = fixture(b"source");
        let target = path.with_file_name("other.cpp");
        fs::write(&target, b"other baseline").unwrap();
        let mut files = DocumentFiles::default();
        let source = files.open(&path).unwrap();
        let other = files.open(&target).unwrap();
        let prepared = files.prepare_copy(&target).unwrap();
        assert_eq!(
            files
                .save_copy(&source.disk_token, &prepared.target_token, "bypass")
                .unwrap_err()
                .code,
            "target_open"
        );
        assert_eq!(fs::read(&target).unwrap(), b"other baseline");
        files
            .save(&target, &other.disk_token, "through session")
            .unwrap();
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn copy_new_target_race_and_same_source_fail_closed() {
        let path = fixture(b"source");
        let mut files = DocumentFiles::default();
        let source = files.open(&path).unwrap();
        let target = path.with_file_name("new.cpp");
        let prepared = files.prepare_copy(&target).unwrap();
        fs::write(&target, b"winner").unwrap();
        assert_eq!(
            files
                .save_copy(&source.disk_token, &prepared.target_token, "bad")
                .unwrap_err()
                .code,
            "conflict"
        );
        assert_eq!(fs::read(&target).unwrap(), b"winner");
        let same = files.prepare_copy(&path).unwrap();
        assert_eq!(
            files
                .save_copy(&source.disk_token, &same.target_token, "bad")
                .unwrap_err()
                .code,
            "same_source"
        );
        assert_eq!(fs::read(&path).unwrap(), b"source");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn copy_preserves_source_mixed_endings_and_defaults_new_file_to_utf8() {
        let path = fixture(&encode("中文\r\nb\nc\r\n", Encoding::Utf16Le).unwrap());
        let mut files = DocumentFiles::default();
        let source = files.open(&path).unwrap();
        let target = path.with_file_name("new.cpp");
        let prepared = files.prepare_copy(&target).unwrap();
        files
            .save_copy(&source.disk_token, &prepared.target_token, "中文\nb\nc\n")
            .unwrap();
        assert_eq!(fs::read(&target).unwrap(), "中文\r\nb\nc\r\n".as_bytes());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn independent_open_leases_and_old_release_cannot_invalidate_an_adopted_baseline() {
        let path = fixture(b"original");
        let mut files = DocumentFiles::default();
        let first = files.open(&path).unwrap();
        let second = files.open(&path).unwrap();
        assert_ne!(first.disk_token, second.disk_token);
        files.release(&first.disk_token);
        let saved = files.save(&path, &second.disk_token, "accepted").unwrap();
        files.release(&first.disk_token);
        files.release(&second.disk_token);
        files.save(&path, &saved.disk_token, "latest").unwrap();
        assert_eq!(files.baselines.len(), 1);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn canceled_reads_release_capacity_without_discarding_live_leases() {
        let path = fixture(b"original");
        let mut files = DocumentFiles::default();
        let adopted = files.open(&path).unwrap();
        for _ in 0..64 {
            let unused = files.open(&path).unwrap();
            files.release(&unused.disk_token);
        }
        assert_eq!(files.baselines.len(), 1);
        files
            .save(&path, &adopted.disk_token, "still valid")
            .unwrap();
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn missing_destination_retry_retains_original_native_failure_and_recovery_paths() {
        let path = fixture(b"old");
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        let first = files
            .save_with(&path, &opened.disk_token, "new", |_, target| {
                fs::remove_file(target)?;
                Err(std::io::Error::from_raw_os_error(1176))
            })
            .unwrap_err();
        assert!(!path.exists());
        let retry = files.save(&path, &opened.disk_token, "retry").unwrap_err();
        assert_eq!(retry.code, "recovery_required");
        assert_eq!(retry.native_code, Some(1176));
        assert_eq!(retry.recovery, first.recovery);
        assert!(!path.exists());
        assert_eq!(fs::read(&retry.recovery[0]).unwrap(), b"old");
        assert_eq!(fs::read(&retry.recovery[1]).unwrap(), b"new");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn recovery_tokens_are_bound_to_the_known_path_even_when_it_is_missing() {
        let path = fixture(b"A");
        let other = path.with_file_name("B.cpp");
        fs::write(&other, b"B").unwrap();
        let mut files = DocumentFiles::default();
        let a = files.open(&path).unwrap();
        let b = files.open(&other).unwrap();
        let original = files
            .save_with(&path, &a.disk_token, "new A", |_, target| {
                fs::remove_file(target)?;
                Err(std::io::Error::from_raw_os_error(1176))
            })
            .unwrap_err();
        let retry = files.save(&path, &a.disk_token, "retry").unwrap_err();
        assert_eq!(retry.code, "recovery_required");
        assert_eq!(retry.recovery, original.recovery);
        for (request, token) in [
            (&other, a.disk_token.as_str()),
            (&path, b.disk_token.as_str()),
            (&path, "unknown"),
        ] {
            let mismatch = files.save(request, token, "wrong").unwrap_err();
            assert_eq!(mismatch.code, "conflict");
            assert!(mismatch.recovery.is_empty());
            assert_eq!(mismatch.native_code, None);
        }
        assert_eq!(fs::read(&other).unwrap(), b"B");
        assert!(!path.exists());
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn exhausted_artifact_budget_does_not_create_new_temporaries_on_repeated_save() {
        let path = fixture(b"source");
        let directory = path.parent().unwrap();
        for index in 0..16 {
            fs::write(
                directory.join(format!(".luxe-recovery-full-{index}.bak")),
                vec![0; 1024],
            )
            .unwrap();
        }
        let mut files = DocumentFiles::default();
        for _ in 0..20 {
            let opened = files.open(&path).unwrap();
            assert!(files
                .save(&path, &opened.disk_token, &"new".repeat(1024))
                .is_err());
            files.release(&opened.disk_token);
        }
        assert_eq!(fs::read_dir(directory).unwrap().count(), 17);
        assert_eq!(fs::read(&path).unwrap(), b"source");
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn artifact_byte_budget_is_checked_before_any_new_source_bytes_are_written() {
        let path = fixture(b"source");
        let directory = path.parent().unwrap();
        let full = fs::File::create(directory.join(".luxe-full.tmp")).unwrap();
        full.set_len(64 * 1024 * 1024).unwrap();
        drop(full);
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        assert!(files.save(&path, &opened.disk_token, "new").is_err());
        assert_eq!(fs::read_dir(directory).unwrap().count(), 2);
        assert_eq!(fs::read(&path).unwrap(), b"source");
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn exact_bytes_conflict_and_mixed_newlines_are_preserved() {
        let path = fixture(b"a\r\nb\nc\r\n");
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        let saved = files.save(&path, &opened.disk_token, "A\nb\nc\n").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"A\r\nb\nc\r\n");
        assert_eq!(
            files
                .save(&path, &saved.disk_token, "A\nnew\nb\nc\n")
                .unwrap_err()
                .code,
            "mixed_newlines"
        );
        fs::write(&path, b"external").unwrap();
        assert_eq!(
            files.save(&path, &saved.disk_token, "x").unwrap_err().code,
            "conflict"
        );
        assert_eq!(fs::read(&path).unwrap(), b"external");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
    #[test]
    fn failed_commit_retains_recovery_copies_and_blocks_retry_until_reload() {
        let path = fixture(b"before");
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        let result = files.save_with(&path, &opened.disk_token, "after", |_, _| {
            Err(std::io::Error::new(
                std::io::ErrorKind::PermissionDenied,
                "injected",
            ))
        });
        let failure = result.unwrap_err();
        assert_eq!(failure.code, "recovery_required");
        assert_eq!(fs::read(&path).unwrap(), b"before");
        assert_eq!(failure.recovery.len(), 2);
        assert_eq!(fs::read(&failure.recovery[0]).unwrap(), b"before");
        assert_eq!(fs::read(&failure.recovery[1]).unwrap(), b"after");
        assert_eq!(
            files
                .save(&path, &opened.disk_token, "retry")
                .unwrap_err()
                .code,
            "recovery_required"
        );
        let reloaded = files.open(&path).unwrap();
        files.save(&path, &reloaded.disk_token, "retry").unwrap();
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
    #[test]
    fn rejected_encoding_and_stale_tokens_never_change_disk() {
        let path = fixture(b"before");
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        assert_eq!(
            files
                .save(&path, &opened.disk_token, "bad\0text")
                .unwrap_err()
                .code,
            "encoding"
        );
        assert_eq!(fs::read(&path).unwrap(), b"before");
        let saved = files.save(&path, &opened.disk_token, "after").unwrap();
        files.release(&opened.disk_token);
        assert_eq!(
            files
                .save(&path, &opened.disk_token, "stale")
                .unwrap_err()
                .code,
            "conflict"
        );
        files.save(&path, &saved.disk_token, "latest").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"latest");
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn gbk_unrepresentable_edit_keeps_original_bytes() {
        let bytes = encode("中文\r\n", Encoding::Gbk).unwrap();
        let path = fixture(&bytes);
        let mut files = DocumentFiles::default();
        let opened = files.open(&path).unwrap();
        assert_eq!(
            files
                .save(&path, &opened.disk_token, "中文😀\n")
                .unwrap_err()
                .code,
            "encoding"
        );
        assert_eq!(fs::read(&path).unwrap(), bytes);
        fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn unicode_boms_roundtrip_and_encoding_errors_do_not_write() {
        for encoding in [
            Encoding::Utf8,
            Encoding::Utf8Bom,
            Encoding::Utf16Le,
            Encoding::Utf16Be,
        ] {
            let bytes = encode("中文\r\n", encoding).unwrap();
            let path = fixture(&bytes);
            let mut files = DocumentFiles::default();
            let opened = files.open(&path).unwrap();
            files.save(&path, &opened.disk_token, "中文\n").unwrap();
            assert_eq!(fs::read(&path).unwrap(), bytes);
            fs::remove_dir_all(path.parent().unwrap()).unwrap();
        }
    }
}

#[cfg(test)]
#[path = "../tests/support/document_copy_faults.rs"]
mod copy_fault_tests;
