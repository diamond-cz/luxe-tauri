//! Preserve independently synced old bytes before a fallible native replacement.
//! A failed ReplaceFileW may already have moved/deleted the destination (1176/1177).
//! Never assume an error means the pre-call filesystem state is intact.
use std::fs;
#[path = "protected_file.rs"]
mod protected_file;
pub fn check_artifact_budget(
    target: &Path,
    additional_files: usize,
    additional_bytes: u64,
) -> io::Result<()> {
    let parent = target
        .parent()
        .ok_or_else(|| io::Error::other("target has no artifact directory"))?;
    let mut files = additional_files;
    let mut bytes = additional_bytes;
    for entry in fs::read_dir(parent)? {
        let entry = entry?;
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if name.starts_with(".luxe-") && (name.ends_with(".tmp") || name.ends_with(".bak")) {
            files = files.saturating_add(1);
            bytes = bytes.saturating_add(entry.metadata()?.len());
        }
        if files > 16 || bytes > 64 * 1024 * 1024 {
            return Err(io::Error::other("source artifact budget exhausted; verify recovery files and explicitly clean resolved copies before saving"));
        }
    }
    if files > 16 || bytes > 64 * 1024 * 1024 {
        return Err(io::Error::other("source artifact budget exhausted"));
    }
    Ok(())
}

pub fn check_copy_target(source: &Path, target: &Path) -> io::Result<()> {
    protected_file::check_copy_target(source, target)
}

pub fn create_restricted(path: &Path, source: &Path) -> io::Result<std::fs::File> {
    protected_file::create_new(path, source)
}
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

static NEXT_RECOVERY: AtomicU64 = AtomicU64::new(1);
#[derive(Debug)]
pub struct ReplacementFailure {
    pub error: io::Error,
    pub original_backup: Option<PathBuf>,
    pub replacement: Option<PathBuf>,
}

pub fn commit(
    temporary: &Path,
    target: &Path,
    original: &[u8],
    replace: impl FnOnce(&Path, &Path) -> io::Result<()>,
) -> Result<(), ReplacementFailure> {
    let recovery_budget = check_artifact_budget(target, 1, original.len() as u64);
    if let Err(error) = recovery_budget {
        return Err(ReplacementFailure {
            error,
            original_backup: None,
            replacement: temporary.is_file().then(|| temporary.to_owned()),
        });
    }
    let backup = target.with_file_name(format!(
        ".luxe-recovery-{}-{}.bak",
        std::process::id(),
        NEXT_RECOVERY.fetch_add(1, Ordering::Relaxed)
    ));
    // create_new: never clobber a recovery file, including after PID reuse.
    let mut created = false;
    let prepared = (|| -> io::Result<()> {
        let mut file = create_restricted(&backup, target)?;
        created = true;
        file.write_all(original)?;
        file.sync_all()?;
        Ok(())
    })();
    if let Err(error) = prepared {
        // The native operation was never invoked. Retain any partial backup and the
        // complete replacement so cleanup failure cannot erase recovery evidence.
        return Err(ReplacementFailure {
            error,
            original_backup: created.then_some(backup),
            replacement: temporary.is_file().then(|| temporary.to_owned()),
        });
    }
    let verify = (|| -> io::Result<()> {
        let mut current = Vec::new();
        fs::File::open(target)?
            .take(original.len() as u64 + 1)
            .read_to_end(&mut current)?;
        if current != original {
            return Err(io::Error::new(
                io::ErrorKind::Other,
                "destination changed while preparing recovery backup",
            ));
        }
        Ok(())
    })();
    if let Err(error) = verify {
        return Err(ReplacementFailure {
            error,
            original_backup: Some(backup),
            replacement: temporary.is_file().then(|| temporary.to_owned()),
        });
    }
    if let Err(error) = replace(temporary, target) {
        // Includes ordinary denial and partial outcomes 1175/1176/1177. No blind
        // retry or automatic overwrite: the caller receives exact recovery paths.
        return Err(ReplacementFailure {
            error,
            original_backup: Some(backup),
            replacement: temporary.is_file().then(|| temporary.to_owned()),
        });
    }
    // Successful replace establishes the new destination. A leftover backup is safe;
    // cleanup failure must not turn a committed save into a misleading failed write.
    if let Err(error) = fs::remove_file(&backup) {
        tracing::warn!(path = %backup.display(), %error, "saved source recovery backup retained after cleanup failure");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> (PathBuf, PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!(
            "luxe-recovery-test-{}-{}",
            std::process::id(),
            NEXT_RECOVERY.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&root).unwrap();
        let target = root.join("source.cpp");
        let replacement = root.join("pending.tmp");
        fs::write(&target, b"old bytes").unwrap();
        fs::write(&replacement, b"new bytes").unwrap();
        (root, target, replacement)
    }
    #[test]
    fn denied_and_partial_native_failures_keep_recoverable_old_and_new_bytes() {
        for code in [5, 32, 1175, 1176, 1177] {
            let (root, target, replacement) = fixture();
            let failure = commit(&replacement, &target, b"old bytes", |_, destination| {
                if code == 1176 {
                    fs::remove_file(destination)?;
                }
                if code == 1177 {
                    fs::rename(destination, destination.with_extension("moved"))?;
                }
                Err(io::Error::from_raw_os_error(code))
            })
            .unwrap_err();
            assert_eq!(failure.error.raw_os_error(), Some(code));
            assert_eq!(
                fs::read(failure.original_backup.unwrap()).unwrap(),
                b"old bytes"
            );
            assert_eq!(
                fs::read(failure.replacement.unwrap()).unwrap(),
                b"new bytes"
            );
            if code == 1176 || code == 1177 {
                assert!(!target.exists());
            }
            fs::remove_dir_all(root).unwrap();
        }
    }
    #[test]
    fn successful_commit_with_backup_cleanup_failure_does_not_report_a_failed_write() {
        let (root, target, replacement) = fixture();
        commit(
            &replacement,
            &target,
            b"old bytes",
            |source, destination| {
                fs::remove_file(destination)?;
                fs::rename(source, destination)?;
                let backup = fs::read_dir(&root)?
                    .map(|entry| entry.unwrap().path())
                    .find(|path| path.extension().is_some_and(|ext| ext == "bak"))
                    .unwrap();
                fs::rename(&backup, backup.with_extension("retained"))?;
                fs::create_dir(&backup)?; // remove_file now fails; committed target must remain success.
                Ok(())
            },
        )
        .unwrap();
        assert_eq!(fs::read(&target).unwrap(), b"new bytes");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn failed_manual_recovery_does_not_consume_the_retained_backup() {
        let (root, target, replacement) = fixture();
        let failure = commit(&replacement, &target, b"old bytes", |_, destination| {
            fs::remove_file(destination)?;
            Err(io::Error::from_raw_os_error(1176))
        })
        .unwrap_err();
        let backup = failure.original_backup.unwrap();
        fs::write(&target, b"another writer").unwrap();
        assert!(fs::hard_link(&backup, &target).is_err()); // no overwrite during recovery either.
        assert_eq!(fs::read(&backup).unwrap(), b"old bytes");
        assert_eq!(
            fs::read(failure.replacement.unwrap()).unwrap(),
            b"new bytes"
        );
        assert_eq!(fs::read(&target).unwrap(), b"another writer");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn missing_recovery_parent_never_invokes_replace_or_changes_target() {
        let (root, target, replacement) = fixture();
        // A target with no parent directory makes preparation fail before replace.
        let missing = root.join("missing/source.cpp");
        let result = commit(&replacement, &missing, b"old bytes", |_, _| {
            panic!("must not invoke native replacement")
        });
        assert!(result.is_err());
        assert_eq!(fs::read(&replacement).unwrap(), b"new bytes");
        assert_eq!(fs::read(&target).unwrap(), b"old bytes");
        fs::remove_dir_all(root).unwrap();
    }
}
