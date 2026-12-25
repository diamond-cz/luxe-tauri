//! Unit tests included by DocumentFiles, not a separate integration-test crate.
//! Deterministic operations change only this fixture's actual postconditions.
use super::*;
use std::cell::RefCell;

struct CopyFixture {
    root: PathBuf,
    source: PathBuf,
    target: PathBuf,
}
impl CopyFixture {
    fn new(existing: bool) -> Self {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        for _ in 0..128 {
            let root = std::env::temp_dir().join(format!(
                "luxe-copy-fault-{}-{nonce}-{}",
                std::process::id(),
                NEXT_ID.fetch_add(1, Ordering::Relaxed)
            ));
            match fs::create_dir(&root) {
                Ok(()) => {
                    let source = root.join("source.cpp");
                    let target = root.join("copy.cpp");
                    fs::write(&source, b"source\r\n").unwrap();
                    if existing {
                        fs::write(&target, b"old target\r\n").unwrap();
                    }
                    return Self {
                        root,
                        source,
                        target,
                    };
                }
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(error) => panic!("cannot create copy fault fixture: {error}"),
            }
        }
        panic!("copy fault fixture namespace exhausted")
    }
    fn open(&self, files: &mut DocumentFiles) -> (OpenDocument, SaveAsTarget) {
        (
            files.open(&self.source).unwrap(),
            files.prepare_copy(&self.target).unwrap(),
        )
    }
    fn artifacts(&self) -> Vec<PathBuf> {
        fs::read_dir(&self.root)
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .filter(|path| {
                path.file_name()
                    .unwrap()
                    .to_string_lossy()
                    .starts_with(".luxe-")
            })
            .collect()
    }
    fn source_unchanged(&self, files: &DocumentFiles, source: &OpenDocument) {
        assert_eq!(fs::read(&self.source).unwrap(), b"source\r\n");
        let baseline = &files.baselines[&source.disk_token];
        assert_eq!(baseline.path, fs::canonicalize(&self.source).unwrap());
        assert_eq!(baseline.bytes, b"source\r\n");
        assert!(baseline.recovery.is_none());
    }
}
impl Drop for CopyFixture {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}
fn commit_copy(
    temporary: &Path,
    target: &Path,
    original: &[u8],
) -> Result<(), safe_replace::ReplacementFailure> {
    safe_replace::commit(temporary, target, original, replace)
}
fn remove_copy(path: &Path) -> std::io::Result<()> {
    fs::remove_file(path)
}
fn publish_copy(temporary: &Path, target: &Path) -> std::io::Result<()> {
    fs::hard_link(temporary, target)
}

#[test]
fn copy_temp_written_failure_cleans_only_own_temp_and_retry_preserves_source_lease() {
    for existing in [false, true] {
        let fixture = CopyFixture::new(existing);
        let mut files = DocumentFiles::default();
        let (source, target) = fixture.open(&mut files);
        let temporary = RefCell::new(None);
        let error = files
            .save_copy_with(
                &source.disk_token,
                &target.target_token,
                "new copy\n",
                |temp, destination| {
                    assert_eq!(destination, Path::new(&target.canonical_path));
                    assert_eq!(fs::read(temp).unwrap(), b"new copy\r\n");
                    *temporary.borrow_mut() = Some(temp.to_owned());
                    // Simulate a failure after a partial overwrite of the owned TEMP,
                    // not just a fake code with an unchanged supposed partial state.
                    fs::write(temp, b"partial owned temporary")?;
                    Err(std::io::Error::from_raw_os_error(32))
                },
                |_, _, _| panic!("must not commit before post-write gate"),
                |_, _| panic!("must not publish before post-write gate"),
                remove_copy,
            )
            .unwrap_err();
        assert_eq!(error.code, "io");
        assert_eq!(error.native_code, Some(32));
        assert!(error.recovery.is_empty());
        assert!(!temporary.borrow().as_ref().unwrap().exists());
        if existing {
            assert_eq!(fs::read(&fixture.target).unwrap(), b"old target\r\n");
        } else {
            assert!(!fixture.target.exists());
        }
        fixture.source_unchanged(&files, &source);
        assert!(files.targets.contains_key(&target.target_token));
        files
            .save_copy(&source.disk_token, &target.target_token, "retry\n")
            .unwrap();
        assert_eq!(fs::read(&fixture.target).unwrap(), b"retry\r\n");
        assert!(!files.targets.contains_key(&target.target_token));
        fixture.source_unchanged(&files, &source);
    }
}

#[test]
fn copy_precommit_cleanup_failure_reports_owned_artifact_and_primary_native_provenance() {
    for existing in [false, true] {
        for native in [Some(32), None] {
            let fixture = CopyFixture::new(existing);
            let mut files = DocumentFiles::default();
            let (source, target) = fixture.open(&mut files);
            let primary = native
                .map(std::io::Error::from_raw_os_error)
                .unwrap_or_else(|| std::io::Error::other("primary write failure"));
            let original_message = primary.to_string();
            let error = files
                .save_copy_with(
                    &source.disk_token,
                    &target.target_token,
                    "new copy\n",
                    |temp, _| {
                        fs::write(temp, b"owned partial replacement")?;
                        Err(primary)
                    },
                    |_, _, _| panic!("precommit failure must not replace"),
                    |_, _| panic!("precommit failure must not publish"),
                    |temp| {
                        assert!(temp.is_file());
                        Err(std::io::Error::from_raw_os_error(5))
                    },
                )
                .unwrap_err();
            assert_eq!(error.code, "recovery_required");
            assert_eq!(error.native_code, native);
            assert!(error.message.starts_with(&original_message));
            assert!(error.message.contains("cleanup native code Some(5)"));
            assert_eq!(error.recovery.len(), 1);
            let retained = PathBuf::from(&error.recovery[0]);
            let owned_root = fs::canonicalize(&fixture.root).unwrap();
            assert_eq!(retained.parent(), Some(owned_root.as_path()));
            assert_eq!(fs::read(&retained).unwrap(), b"owned partial replacement");
            if existing {
                assert_eq!(fs::read(&fixture.target).unwrap(), b"old target\r\n");
            } else {
                assert!(!fixture.target.exists());
            }
            let retry = files
                .save_copy(&source.disk_token, &target.target_token, "blind retry")
                .unwrap_err();
            assert_eq!(retry.code, "recovery_required");
            assert_eq!(retry.native_code, native);
            assert_eq!(retry.recovery, error.recovery);
            let response: DocumentResponse<()> = Err(error).into();
            let json = serde_json::to_value(response).unwrap();
            assert_eq!(json["code"].as_str(), Some("recovery_required"));
            assert_eq!(json["native_code"].as_i64(), native.map(i64::from));
            assert_eq!(json["recovery"][0].as_str(), retained.to_str());
            let unrelated = files
                .prepare_copy(&fixture.root.join("unrelated.cpp"))
                .unwrap();
            files
                .save_copy(&source.disk_token, &unrelated.target_token, "unrelated\n")
                .unwrap();
            fixture.source_unchanged(&files, &source);
            files.release(&target.target_token);
            assert_eq!(fs::read(&retained).unwrap(), b"owned partial replacement");
            assert_eq!(
                files
                    .save_copy(&source.disk_token, &target.target_token, "expired")
                    .unwrap_err()
                    .code,
                "conflict"
            );
            // As in the existing service contract, a new prepare is a new snapshot,
            // not a persistent recovery index or automatic artifact deletion.
            let fresh = files.prepare_copy(&fixture.target).unwrap();
            assert_eq!(fresh.exists, existing);
            files
                .save_copy(&source.disk_token, &fresh.target_token, "fresh snapshot\n")
                .unwrap();
            assert_eq!(fs::read(&fixture.target).unwrap(), b"fresh snapshot\r\n");
            assert_eq!(fs::read(&retained).unwrap(), b"owned partial replacement");
            fixture.source_unchanged(&files, &source);
        }
    }
}

#[test]
fn copy_cleanup_error_after_actual_removal_does_not_invent_recovery_or_replace_primary_error() {
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let error = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "pending\n",
            |_, _| Err(std::io::Error::from_raw_os_error(32)),
            commit_copy,
            publish_copy,
            |temporary| {
                fs::remove_file(temporary)?;
                Err(std::io::Error::from_raw_os_error(5))
            },
        )
        .unwrap_err();
    assert_eq!(error.code, "io");
    assert_eq!(error.native_code, Some(32));
    assert!(error.recovery.is_empty());
    assert!(fixture.artifacts().is_empty());
    assert!(files.targets[&target.target_token].recovery.is_none());
    assert_eq!(fs::read(&fixture.target).unwrap(), b"old target\r\n");
    fixture.source_unchanged(&files, &source);
}

#[test]
fn copy_rechecks_both_existing_and_absent_targets_after_the_temporary_is_synced() {
    for existing in [false, true] {
        let fixture = CopyFixture::new(existing);
        let mut files = DocumentFiles::default();
        let (source, target) = fixture.open(&mut files);
        let error = files
            .save_copy_with(
                &source.disk_token,
                &target.target_token,
                "pending\n",
                |_, destination| {
                    fs::write(destination, b"external writer")?;
                    Ok(())
                },
                |_, _, _| panic!("changed target must never reach commit"),
                |_, _| panic!("appeared target must never reach publish"),
                remove_copy,
            )
            .unwrap_err();
        assert_eq!(error.code, "conflict");
        assert_eq!(fs::read(&fixture.target).unwrap(), b"external writer");
        assert!(fixture.artifacts().is_empty());
        fixture.source_unchanged(&files, &source);
        files.release(&target.target_token);
        assert!(files.baselines.contains_key(&source.disk_token));
    }
}

#[test]
fn copy_existing_native_denial_and_real_partial_postconditions_pin_recovery_and_block_retry() {
    for code in [5, 32, 1175, 1176, 1177] {
        let fixture = CopyFixture::new(true);
        let mut files = DocumentFiles::default();
        let (source, target) = fixture.open(&mut files);
        let error = files
            .save_copy_with(
                &source.disk_token,
                &target.target_token,
                "new copy\n",
                |_, _| Ok(()),
                |temporary, destination, original| {
                    safe_replace::commit(temporary, destination, original, |_, destination| {
                        let backup = fixture
                            .artifacts()
                            .into_iter()
                            .find(|path| path.extension().is_some_and(|ext| ext == "bak"))
                            .unwrap();
                        assert_eq!(fs::read(backup).unwrap(), b"old target\r\n");
                        if code == 1176 {
                            fs::remove_file(destination)?;
                        }
                        if code == 1177 {
                            fs::rename(destination, fixture.root.join("moved-target.cpp"))?;
                        }
                        Err(std::io::Error::from_raw_os_error(code))
                    })
                },
                publish_copy,
                remove_copy,
            )
            .unwrap_err();
        assert_eq!(error.code, "recovery_required");
        assert_eq!(error.native_code, Some(code));
        assert_eq!(error.recovery.len(), 2);
        assert_eq!(fs::read(&error.recovery[0]).unwrap(), b"old target\r\n");
        assert_eq!(fs::read(&error.recovery[1]).unwrap(), b"new copy\r\n");
        if code == 1176 || code == 1177 {
            assert!(!fixture.target.exists());
        } else {
            assert_eq!(fs::read(&fixture.target).unwrap(), b"old target\r\n");
        }
        fixture.source_unchanged(&files, &source);
        let retry = files
            .save_copy(&source.disk_token, &target.target_token, "must not retry")
            .unwrap_err();
        assert_eq!(retry.code, "recovery_required");
        assert_eq!(retry.native_code, error.native_code);
        assert_eq!(retry.recovery, error.recovery);
        let paths = error.recovery.clone();
        let response: DocumentResponse<()> = Err(error).into();
        let json = serde_json::to_value(response).unwrap();
        assert_eq!(json["status"], "error");
        assert_eq!(json["code"], "recovery_required");
        assert_eq!(json["native_code"], code);
        files.release(&target.target_token);
        assert!(
            paths.iter().all(|path| Path::new(path).is_file()),
            "release must not consume disk recovery evidence"
        );
        assert!(files.baselines.contains_key(&source.disk_token));
    }
}

#[test]
fn copy_error_after_actual_replace_keeps_old_backup_even_when_destination_has_new_bytes() {
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let failure = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "committed maybe\n",
            |_, _| Ok(()),
            |temporary, destination, original| {
                safe_replace::commit(temporary, destination, original, |temp, destination| {
                    replace(temp, destination)?; // Real TEMP replacement, then simulate the returned-error postcondition.
                    Err(std::io::Error::from_raw_os_error(32))
                })
            },
            publish_copy,
            remove_copy,
        )
        .unwrap_err();
    assert_eq!(failure.code, "recovery_required");
    assert_eq!(failure.native_code, Some(32));
    assert_eq!(fs::read(&fixture.target).unwrap(), b"committed maybe\r\n");
    assert_eq!(failure.recovery.len(), 1);
    assert_eq!(fs::read(&failure.recovery[0]).unwrap(), b"old target\r\n");
    assert_eq!(
        files
            .save_copy(&source.disk_token, &target.target_token, "blind retry")
            .unwrap_err()
            .code,
        "recovery_required"
    );
    fixture.source_unchanged(&files, &source);
}

#[test]
fn copy_successful_existing_commit_with_backup_cleanup_failure_remains_success_and_retires_target()
{
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let retained = RefCell::new(None);
    files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "committed\n",
            |_, _| Ok(()),
            |temporary, destination, original| {
                safe_replace::commit(temporary, destination, original, |temp, destination| {
                    replace(temp, destination)?;
                    let backup = fixture
                        .artifacts()
                        .into_iter()
                        .find(|path| path.extension().is_some_and(|ext| ext == "bak"))
                        .unwrap();
                    let safe_copy = backup.with_extension("retained");
                    fs::rename(&backup, &safe_copy)?;
                    fs::create_dir(&backup)?; // Actual remove_file failure, without permissions or native-error tricks.
                    *retained.borrow_mut() = Some(safe_copy);
                    Ok(())
                })
            },
            publish_copy,
            remove_copy,
        )
        .unwrap();
    assert_eq!(fs::read(&fixture.target).unwrap(), b"committed\r\n");
    assert_eq!(
        fs::read(retained.borrow().as_ref().unwrap()).unwrap(),
        b"old target\r\n"
    );
    assert!(!files.targets.contains_key(&target.target_token));
    fixture.source_unchanged(&files, &source);
}

#[test]
fn copy_new_publication_cleanup_failure_keeps_extra_link_but_never_reports_unsaved() {
    let fixture = CopyFixture::new(false);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let temp = RefCell::new(None);
    files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "published\n",
            |_, _| Ok(()),
            commit_copy,
            publish_copy,
            |path| {
                assert!(fixture.target.is_file());
                assert_eq!(fs::read(path).unwrap(), b"published\r\n");
                *temp.borrow_mut() = Some(path.to_owned());
                Err(std::io::Error::from_raw_os_error(5)) // Leave the actual extra hard link in place.
            },
        )
        .unwrap();
    assert_eq!(fs::read(&fixture.target).unwrap(), b"published\r\n");
    assert_eq!(
        fs::read(temp.borrow().as_ref().unwrap()).unwrap(),
        b"published\r\n"
    );
    assert!(!files.targets.contains_key(&target.target_token));
    files.release(&target.target_token);
    fixture.source_unchanged(&files, &source);
    assert_eq!(
        files
            .save_copy(&source.disk_token, &target.target_token, "stale lease")
            .unwrap_err()
            .code,
        "conflict"
    );
}

#[test]
fn copy_new_no_clobber_race_at_publication_keeps_the_other_writer_and_source() {
    let fixture = CopyFixture::new(false);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let error = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "pending\n",
            |_, _| Ok(()),
            commit_copy,
            |temporary, destination| {
                fs::write(destination, b"late external writer")?;
                fs::hard_link(temporary, destination) // Actual AlreadyExists, not a fake status-only fault.
            },
            remove_copy,
        )
        .unwrap_err();
    assert_eq!(error.code, "conflict");
    assert_eq!(fs::read(&fixture.target).unwrap(), b"late external writer");
    assert!(fixture.artifacts().is_empty());
    fixture.source_unchanged(&files, &source);
    files.release(&target.target_token);
}

#[test]
fn copy_late_recovery_budget_failure_retains_new_temp_without_invoking_replace() {
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let error = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "new copy\n",
            |_, _| {
                for i in 0..15 {
                    fs::write(
                        fixture.root.join(format!(".luxe-late-{i}.bak")),
                        b"unrelated retained",
                    )?;
                }
                Ok(())
            },
            |temporary, destination, original| {
                safe_replace::commit(temporary, destination, original, |_, _| {
                    panic!("budget failure must precede replacement")
                })
            },
            publish_copy,
            remove_copy,
        )
        .unwrap_err();
    assert_eq!(error.code, "recovery_required");
    assert_eq!(error.recovery.len(), 1);
    assert_eq!(fs::read(&error.recovery[0]).unwrap(), b"new copy\r\n");
    assert_eq!(fs::read(&fixture.target).unwrap(), b"old target\r\n");
    fixture.source_unchanged(&files, &source);
    assert_eq!(
        files
            .save_copy(&source.disk_token, &target.target_token, "blind")
            .unwrap_err()
            .code,
        "recovery_required"
    );
}

#[test]
fn copy_recovery_release_and_explicit_no_clobber_restore_allow_a_fresh_target_lease() {
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let error = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "pending\n",
            |_, _| Ok(()),
            |temporary, destination, original| {
                safe_replace::commit(temporary, destination, original, |_, destination| {
                    fs::remove_file(destination)?;
                    Err(std::io::Error::from_raw_os_error(1176))
                })
            },
            publish_copy,
            remove_copy,
        )
        .unwrap_err();
    files.release(&target.target_token);
    // Explicit fixture recovery only, with CREATE_NEW no-clobber. Preserve the
    // retained backup and inherit this TEMP directory's ordinary file descriptor;
    // no ACL policy is altered or claimed by a hard-link restoration shortcut.
    let mut restored = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&fixture.target)
        .unwrap();
    restored
        .write_all(&fs::read(&error.recovery[0]).unwrap())
        .unwrap();
    restored.sync_all().unwrap();
    drop(restored);
    let fresh = files.prepare_copy(&fixture.target).unwrap();
    files
        .save_copy(&source.disk_token, &fresh.target_token, "fresh copy\n")
        .unwrap();
    assert_eq!(fs::read(&fixture.target).unwrap(), b"fresh copy\r\n");
    assert_eq!(fs::read(&error.recovery[0]).unwrap(), b"old target\r\n");
    assert_eq!(fs::read(&error.recovery[1]).unwrap(), b"pending\r\n");
    fixture.source_unchanged(&files, &source);
}

#[test]
fn copy_partial_missing_target_new_prepare_is_new_file_not_automatic_old_target_recovery() {
    let fixture = CopyFixture::new(true);
    let mut files = DocumentFiles::default();
    let (source, target) = fixture.open(&mut files);
    let failure = files
        .save_copy_with(
            &source.disk_token,
            &target.target_token,
            "uncertain copy\n",
            |_, _| Ok(()),
            |temporary, destination, original| {
                safe_replace::commit(temporary, destination, original, |_, destination| {
                    fs::remove_file(destination)?;
                    Err(std::io::Error::from_raw_os_error(1176))
                })
            },
            publish_copy,
            remove_copy,
        )
        .unwrap_err();
    assert!(!fixture.target.exists());
    files.release(&target.target_token);
    assert!(failure
        .recovery
        .iter()
        .all(|path| Path::new(path).is_file()));
    let fresh = files.prepare_copy(&fixture.target).unwrap();
    assert!(
        !fresh.exists,
        "missing post-partial target is treated as a new target, not restored behind the user"
    );
    files
        .save_copy(
            &source.disk_token,
            &fresh.target_token,
            "explicit new copy\n",
        )
        .unwrap();
    assert_eq!(fs::read(&fixture.target).unwrap(), b"explicit new copy\r\n");
    assert_eq!(fs::read(&failure.recovery[0]).unwrap(), b"old target\r\n");
    assert_eq!(
        fs::read(&failure.recovery[1]).unwrap(),
        b"uncertain copy\r\n"
    );
    fixture.source_unchanged(&files, &source);
}

#[test]
fn copy_prepare_failure_has_no_target_lease_and_releasing_another_target_never_retires_source() {
    let fixture = CopyFixture::new(false);
    let mut files = DocumentFiles::default();
    let source = files.open(&fixture.source).unwrap();
    assert!(files
        .prepare_copy(&fixture.root.join("missing/copy.cpp"))
        .is_err());
    assert!(files.targets.is_empty());
    fixture.source_unchanged(&files, &source);
    let first = files.prepare_copy(&fixture.target).unwrap();
    let other_path = fixture.root.join("other-copy.cpp");
    let second = files.prepare_copy(&other_path).unwrap();
    files.release(&first.target_token);
    assert!(files.targets.contains_key(&second.target_token));
    files
        .save_copy(&source.disk_token, &second.target_token, "second\n")
        .unwrap();
    assert!(!fixture.target.exists());
    assert_eq!(fs::read(other_path).unwrap(), b"second\r\n");
    fixture.source_unchanged(&files, &source);
}
