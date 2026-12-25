//! Existing-path canonical identity is metadata only, not hard-link/file-ID identity.
//! All files are public TEMP fixtures; no cwd, permissions or system policy changes.
use luxe_tauri_lib::document_files::{resolve_document_path, DocumentFiles};
use std::fs;
use std::path::{Path, PathBuf};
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
                "luxe-canonical-{}-{nonce}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&path) {
                Ok(()) => return Self(path),
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(error) => panic!("cannot reserve canonical fixture: {error}"),
            }
        }
        panic!("canonical fixture namespace exhausted")
    }
    fn source(&self) -> PathBuf {
        let path = self.0.join("source.cpp");
        fs::write(&path, b"int x = 1;\r\n").unwrap();
        path
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}
fn identity(path: &Path) -> String {
    resolve_document_path(path).unwrap().canonical_path
}

#[test]
fn absolute_dot_segments_and_same_volume_relative_path_match_open_binding() {
    let fixture = Fixture::new();
    let path = fixture.source();
    fs::create_dir(fixture.0.join("nested")).unwrap();
    let expected = identity(&path);
    assert_eq!(
        identity(&fixture.0.join("nested/.././source.cpp")),
        expected
    );
    let cwd = fs::canonicalize(std::env::current_dir().unwrap()).unwrap();
    let target = fs::canonicalize(&path).unwrap();
    let from: Vec<_> = cwd.components().collect();
    let to: Vec<_> = target.components().collect();
    if from.first() == to.first() {
        let common = from.iter().zip(&to).take_while(|(a, b)| a == b).count();
        let mut relative = PathBuf::new();
        for _ in common..from.len() {
            relative.push("..");
        }
        for component in &to[common..] {
            relative.push(component.as_os_str());
        }
        assert!(!relative.is_absolute());
        assert_eq!(identity(&relative), expected);
    } else {
        eprintln!("UNVERIFIED: relative TEMP source is on another volume from the test cwd");
    }
    let mut files = DocumentFiles::default();
    let opened = files.open(&path).unwrap();
    assert_eq!(opened.canonical_path, expected);
    files.release(&opened.disk_token);
}

#[test]
fn resolve_neither_decodes_text_nor_allocates_a_baseline_and_rejects_missing_or_directory() {
    let fixture = Fixture::new();
    let path = fixture.0.join("not-text.cpp");
    fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();
    for _ in 0..64 {
        assert!(!identity(&path).is_empty());
    }
    assert!(DocumentFiles::default().open(&path).is_err());
    assert!(resolve_document_path(&fixture.0).is_err());
    assert!(resolve_document_path(&fixture.0.join("missing.cpp")).is_err());
    fs::write(&path, b"valid").unwrap();
    let mut files = DocumentFiles::default();
    let leases: Vec<_> = (0..32).map(|_| files.open(&path).unwrap()).collect();
    assert!(files.open(&path).is_err());
    for lease in leases {
        files.release(&lease.disk_token);
    }
}

#[test]
fn source_deletion_and_external_replacement_keep_existing_baseline_conflict_semantics() {
    let fixture = Fixture::new();
    let path = fixture.source();
    let expected = identity(&path);
    let mut files = DocumentFiles::default();
    let opened = files.open(&path).unwrap();
    let replacement = fixture.0.join("replacement.cpp");
    fs::write(&replacement, b"external replacement").unwrap();
    fs::rename(&replacement, &path).unwrap();
    assert_eq!(identity(&path), expected, "path identity is not a file-ID");
    assert_eq!(
        files
            .save(&path, &opened.disk_token, "must not overwrite")
            .unwrap_err()
            .code,
        "conflict"
    );
    assert_eq!(fs::read(&path).unwrap(), b"external replacement");
    fs::remove_file(&path).unwrap();
    assert!(resolve_document_path(&path).is_err());
    assert!(files
        .save(&path, &opened.disk_token, "still not empty")
        .is_err());
    files.release(&opened.disk_token);
}

#[test]
fn canonical_alias_source_and_open_target_copy_protections_remain_in_the_file_service() {
    let fixture = Fixture::new();
    let path = fixture.source();
    let other = fixture.0.join("other.cpp");
    fs::write(&other, b"other").unwrap();
    let mut files = DocumentFiles::default();
    let source = files.open(&path).unwrap();
    let same = files.prepare_copy(&fixture.0.join("./source.cpp")).unwrap();
    assert_eq!(
        files
            .save_copy(&source.disk_token, &same.target_token, "copy")
            .unwrap_err()
            .code,
        "same_source"
    );
    files.release(&same.target_token);
    let opened_other = files.open(&other).unwrap();
    let target = files.prepare_copy(&fixture.0.join("./other.cpp")).unwrap();
    assert_eq!(
        files
            .save_copy(&source.disk_token, &target.target_token, "copy")
            .unwrap_err()
            .code,
        "target_open"
    );
    files.release(&target.target_token);
    let new_path = fixture.0.join("new-copy.cpp");
    let target = files.prepare_copy(&new_path).unwrap();
    fs::write(&new_path, b"late arrival").unwrap();
    assert!(files
        .save_copy(&source.disk_token, &target.target_token, "copy")
        .is_err());
    assert_eq!(fs::read(&new_path).unwrap(), b"late arrival");
    files.release(&target.target_token);
    files.release(&opened_other.disk_token);
    files.release(&source.disk_token);
}

#[test]
fn existing_symlink_is_resolved_and_retargeting_changes_path_identity_when_permitted() {
    let fixture = Fixture::new();
    let source = fixture.source();
    let link = fixture.0.join("alias.cpp");
    #[cfg(windows)]
    let created = std::os::windows::fs::symlink_file(&source, &link);
    #[cfg(unix)]
    let created = std::os::unix::fs::symlink(&source, &link);
    #[cfg(not(any(windows, unix)))]
    let created: std::io::Result<()> = Err(std::io::ErrorKind::Unsupported.into());
    if let Err(error) = created {
        if error.kind() == std::io::ErrorKind::PermissionDenied
            || error.kind() == std::io::ErrorKind::Unsupported
            || error.raw_os_error() == Some(1314)
        {
            eprintln!("UNVERIFIED: symlink fixture unavailable without changing existing privileges: {error}");
            return;
        }
        panic!("cannot create symlink fixture: {error}");
    }
    assert_eq!(identity(&link), identity(&source));
    fs::remove_file(&link).unwrap();
    let other = fixture.0.join("other.cpp");
    fs::write(&other, b"other").unwrap();
    #[cfg(windows)]
    std::os::windows::fs::symlink_file(&other, &link).unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink(&other, &link).unwrap();
    assert_ne!(identity(&link), identity(&source));
    assert_eq!(identity(&link), identity(&other));
}

#[test]
fn distinct_existing_case_paths_are_never_blanket_lowercased() {
    let fixture = Fixture::new();
    let upper = fixture.0.join("Case.cpp");
    let lower = fixture.0.join("case.cpp");
    fs::write(&upper, b"upper").unwrap();
    if lower.exists() {
        eprintln!("UNVERIFIED: this TEMP directory is not case-sensitive; no policy changed");
        return;
    }
    fs::write(&lower, b"lower").unwrap();
    assert_ne!(identity(&upper), identity(&lower));
    assert_eq!(fs::read(&upper).unwrap(), b"upper");
    assert_eq!(fs::read(&lower).unwrap(), b"lower");
}
