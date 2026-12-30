//! ISP7S AE/Tone directory catalogues. Only lightweight identities leave this module.
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use serde::Serialize;

use crate::error::{AppError, AppResult};

const MAX_HEADERS: usize = 1024;
const MAX_DIRECTORY_ENTRIES: usize = 4096;
const MAX_HEADER_BYTES: u64 = 16 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Serialize)]
pub struct AeHeader {
    pub name: String,
    pub path: PathBuf,
    pub param_id: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct AeDirectory {
    pub directory: PathBuf,
    pub project_directory: PathBuf,
    pub parameter_directory: PathBuf,
    pub parameter_db_path: Option<PathBuf>,
    pub param_id_table: Option<super::isp7s_param_ids::ParamIdTable>,
    pub headers: Vec<AeHeader>,
}

/// Only inspect two exact files. The optional database is never opened or parsed.
fn parameter_database(directory: &Path, project_directory: &Path, name: &str) -> Option<PathBuf> {
    [directory, project_directory].into_iter().find_map(|base| {
        let candidate = base.join(name);
        let metadata = std::fs::symlink_metadata(&candidate).ok()?;
        if !metadata.is_file() || metadata.file_type().is_symlink() {
            return None;
        }
        let canonical = std::fs::canonicalize(candidate).ok()?;
        (canonical.parent() == Some(base)).then_some(canonical)
    })
}

pub(crate) fn parameter_id_for(name: &str, folder: &str) -> Option<u32> {
    let lower = name.to_ascii_lowercase();
    let prefix = format!("{}_", folder.to_ascii_lowercase());
    let number = lower.strip_prefix(prefix.as_str())?.strip_suffix(".h")?;
    if number.is_empty() || !number.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    number.parse().ok()
}

/// Accept a GL root, ae root, cstruct root or the exact parameter directory.
/// Never recurse into unrelated groups and never silently follow headers outside it.
pub fn scan(path: &Path) -> AppResult<AeDirectory> {
    scan_group(path, "ae", "ae_group_Param", "ParameterDB_ae.db")
}

/// Tone groups share AE's bounded scanner and canonical file identity contract.
pub fn scan_tone(path: &Path, group: &str) -> AppResult<AeDirectory> {
    let folder = match group {
        "ltm" => "tone_groupltm_Param",
        "tnc" => "tone_grouptnc_Param",
        _ => return Err(AppError::Invalid("isp7s.tone_invalid_group".into())),
    };
    scan_group(path, "tone", folder, "ParameterDB_tone.db")
}

fn scan_group(path: &Path, category: &str, folder: &str, database: &str) -> AppResult<AeDirectory> {
    if !path.is_dir() {
        return Err(AppError::Invalid("isp7s.ae_directory_expected".into()));
    }
    let root = std::fs::canonicalize(path)?;
    let candidates = [
        root.join(category).join("cstruct").join(folder),
        root.join("cstruct").join(folder),
        root.join(folder),
        root.clone(),
    ];
    let parameter_directory = candidates
        .into_iter()
        .find(|candidate| {
            candidate.is_dir()
                && candidate
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| name.eq_ignore_ascii_case(folder))
        })
        .ok_or_else(|| {
            AppError::NotFound(
                if category == "ae" {
                    "isp7s.ae_parameter_directory_missing"
                } else {
                    "isp7s.tone_parameter_directory_missing"
                }
                .into(),
            )
        })?;
    let parameter_directory = std::fs::canonicalize(parameter_directory)?;
    let mut param_id_table = None;
    let mut headers = Vec::new();
    let mut ids = BTreeSet::new();
    let mut total = 0_u64;
    for (index, entry) in std::fs::read_dir(&parameter_directory)?.enumerate() {
        if index >= MAX_DIRECTORY_ENTRIES {
            return Err(AppError::Invalid("isp7s.ae_directory_limit".into()));
        }
        let entry = entry?;
        let entry_path = entry.path();
        if !entry_path
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("h"))
        {
            continue;
        }
        if entry.file_type()?.is_symlink() {
            return Err(AppError::Invalid(
                "isp7s.ae_header_outside_directory".into(),
            ));
        }
        let canonical = std::fs::canonicalize(&entry_path)?;
        let metadata = std::fs::metadata(&canonical)?;
        if !metadata.is_file() || canonical.parent() != Some(parameter_directory.as_path()) {
            return Err(AppError::Invalid(
                "isp7s.ae_header_outside_directory".into(),
            ));
        }
        total = total
            .checked_add(metadata.len())
            .ok_or_else(|| AppError::Invalid("isp7s.ae_directory_limit".into()))?;
        if headers.len() >= MAX_HEADERS
            || metadata.len() > MAX_HEADER_BYTES
            || total > MAX_TOTAL_BYTES
        {
            return Err(AppError::Invalid("isp7s.ae_directory_limit".into()));
        }
        let name = entry
            .file_name()
            .into_string()
            .map_err(|_| AppError::Invalid("isp7s.ae_header_name_invalid".into()))?;
        let param_id = parameter_id_for(&name, folder);
        if let Some(id) = param_id {
            if !ids.insert(id) {
                return Err(AppError::Invalid("isp7s.ae_duplicate_id".into()));
            }
        }
        // Use the common strict decoder, inspect all headers sequentially, and
        // immediately discard their text. Parser caches only see the selected file.
        let text = crate::source_text::read_source(&canonical)?;
        if text.len() as u64 > MAX_HEADER_BYTES {
            return Err(AppError::Invalid("isp7s.ae_directory_limit".into()));
        }
        if category == "ae" && name.eq_ignore_ascii_case("ae_group_ParamID.h") {
            if param_id_table.is_some() {
                return Err(AppError::Invalid("isp7s.ae_duplicate_id".into()));
            }
            param_id_table = Some(super::isp7s_param_ids::ParamIdTable {
                path: canonical.clone(),
                rows: super::isp7s_param_ids::parse_rows(&text)?,
            });
        }
        headers.push(AeHeader {
            name,
            path: canonical,
            param_id,
        });
    }
    if ids.is_empty() {
        return Err(AppError::NotFound(
            if category == "ae" {
                "isp7s.ae_no_parameters"
            } else {
                "isp7s.tone_no_parameters"
            }
            .into(),
        ));
    }
    headers.sort_by(|a, b| {
        a.param_id
            .unwrap_or(u32::MAX)
            .cmp(&b.param_id.unwrap_or(u32::MAX))
            .then(a.name.cmp(&b.name))
    });
    // Keep the actual category folder rather than appending ae/tone a second time.
    let directory = parameter_directory
        .parent()
        .and_then(Path::parent)
        .unwrap_or(&root)
        .to_path_buf();
    let project_directory = directory.parent().unwrap_or(&directory).to_path_buf();
    let parameter_db_path = parameter_database(&directory, &project_directory, database);
    Ok(AeDirectory {
        directory,
        project_directory,
        parameter_directory,
        parameter_db_path,
        param_id_table,
        headers,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let nonce = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let root = std::env::temp_dir()
                .join(format!("luxe-ae-directory-{}-{nonce}", std::process::id()));
            std::fs::create_dir_all(root.join("ae/cstruct/ae_group_Param")).unwrap();
            Self(root)
        }
        fn put(&self, name: &str, source: &[u8]) {
            std::fs::write(self.0.join("ae/cstruct/ae_group_Param").join(name), source).unwrap();
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn roots_all_headers_and_numeric_order() {
        let f = Fixture::new();
        for name in [
            "ae_group_Param_10.h",
            "ae_group_Param_2.h",
            "ae_group_Param_1.h",
            "ae_group_ParamID.h",
            "ae_group_Param.h",
        ] {
            f.put(name, b"{ { 7 } },");
        }
        f.put(
            "ae_group_ParamID.h",
            b"1, // Synthetic default\n2, // Synthetic min\n",
        );
        f.put("ignored.txt", b"ignore");
        for root in [
            f.0.clone(),
            f.0.join("ae"),
            f.0.join("ae/cstruct"),
            f.0.join("ae/cstruct/ae_group_Param"),
        ] {
            let found = scan(&root).unwrap();
            assert_eq!(found.headers.len(), 5);
            assert_eq!(
                found.project_directory,
                std::fs::canonicalize(&f.0).unwrap()
            );
            let table = found.param_id_table.as_ref().unwrap();
            assert_eq!(table.rows.len(), 2);
            assert_eq!(table.rows[0].label, "Synthetic default");
            assert_eq!(table.rows[1].value, 2);
            assert_eq!(
                found
                    .headers
                    .iter()
                    .filter_map(|h| h.param_id)
                    .collect::<Vec<_>>(),
                [1, 2, 10]
            );
            assert_eq!(
                found.directory,
                std::fs::canonicalize(f.0.join("ae")).unwrap()
            );
        }
        assert!(scan(&f.0.join("ae/cstruct/ae_group_Param/ae_group_Param_1.h")).is_err());
    }

    #[test]
    fn param_id_table_comes_only_from_the_current_directory_and_refresh() {
        let first = Fixture::new();
        first.put("ae_group_Param_1.h", b"{1},");
        first.put("ae_group_ParamID.h", b"1, // First directory\n");
        let second = Fixture::new();
        second.put("ae_group_Param_2.h", b"{2},");
        second.put("ae_group_ParamID.h", b"2, // Second directory\n");
        let a = scan(&first.0).unwrap().param_id_table.unwrap();
        let b = scan(&second.0).unwrap().param_id_table.unwrap();
        assert_ne!(a.path, b.path);
        assert_eq!(a.rows[0].label, "First directory");
        assert_eq!(b.rows[0].value, 2);
        first.put("ae_group_ParamID.h", b"1, // Updated label\n");
        assert_eq!(
            scan(&first.0).unwrap().param_id_table.unwrap().rows[0].label,
            "Updated label"
        );
        std::fs::remove_file(first.0.join("ae/cstruct/ae_group_Param/ae_group_ParamID.h")).unwrap();
        assert!(scan(&first.0).unwrap().param_id_table.is_none());
    }

    #[test]
    fn database_identity_uses_the_same_ae_root_for_every_import_entry() {
        let f = Fixture::new();
        f.put("ae_group_Param_1.h", b"{1},");
        let database = f.0.join("ae/ParameterDB_ae.db");
        // Binary, intentionally not a valid text header or a valid SQLite DB.
        let bytes = b"\xff\x00synthetic database identity only";
        std::fs::write(&database, bytes).unwrap();
        let expected = std::fs::canonicalize(&database).unwrap();
        for root in [
            f.0.clone(),
            f.0.join("ae"),
            f.0.join("ae/cstruct"),
            f.0.join("ae/cstruct/ae_group_Param"),
        ] {
            let found = scan(&root).unwrap();
            assert_eq!(found.parameter_db_path.as_ref(), Some(&expected));
            let json = serde_json::to_value(&found).unwrap();
            assert_eq!(
                json["parameter_db_path"],
                expected.to_string_lossy().as_ref()
            );
        }
        assert_eq!(std::fs::read(&database).unwrap(), bytes);
    }

    #[test]
    fn database_optional_root_fallback_and_ae_precedence_follow_refresh() {
        let first = Fixture::new();
        let second = Fixture::new();
        first.put("ae_group_Param_1.h", b"{1},");
        second.put("ae_group_Param_2.h", b"{2},");
        assert!(scan(&first.0).unwrap().parameter_db_path.is_none());
        let root_database = first.0.join("ParameterDB_ae.db");
        std::fs::write(&root_database, b"root fixture").unwrap();
        assert_eq!(
            scan(&first.0).unwrap().parameter_db_path,
            Some(std::fs::canonicalize(&root_database).unwrap())
        );
        let ae_database = first.0.join("ae/ParameterDB_ae.db");
        std::fs::write(&ae_database, b"ae fixture").unwrap();
        assert_eq!(
            scan(&first.0).unwrap().parameter_db_path,
            Some(std::fs::canonicalize(&ae_database).unwrap())
        );
        assert!(scan(&second.0).unwrap().parameter_db_path.is_none());
        std::fs::remove_file(ae_database).unwrap();
        std::fs::remove_file(root_database).unwrap();
        assert!(scan(&first.0).unwrap().parameter_db_path.is_none());
    }

    #[test]
    fn database_name_must_identify_a_regular_file_in_the_current_project() {
        let f = Fixture::new();
        f.put("ae_group_Param_1.h", b"{1},");
        std::fs::create_dir(f.0.join("ae/ParameterDB_ae.db")).unwrap();
        std::fs::write(f.0.join("ParameterDB_other.db"), b"not AE").unwrap();
        f.put("ParameterDB_ae.db", b"not at a supported location");
        assert!(scan(&f.0).unwrap().parameter_db_path.is_none());
    }

    #[cfg(unix)]
    #[test]
    fn database_symlinks_never_substitute_another_projects_file() {
        let f = Fixture::new();
        let other = Fixture::new();
        f.put("ae_group_Param_1.h", b"{1},");
        let target = other.0.join("ae/ParameterDB_ae.db");
        std::fs::write(&target, b"external fixture").unwrap();
        std::os::unix::fs::symlink(target, f.0.join("ae/ParameterDB_ae.db")).unwrap();
        assert!(scan(&f.0).unwrap().parameter_db_path.is_none());
    }

    #[test]
    fn tone_groups_are_isolated_numeric_catalogues_with_one_database() {
        let f = Fixture::new();
        for (group, folder) in [
            ("ltm", "tone_groupltm_Param"),
            ("tnc", "tone_grouptnc_Param"),
        ] {
            let directory = f.0.join("tone/cstruct").join(folder);
            std::fs::create_dir_all(&directory).unwrap();
            for id in [401, 7, 0] {
                std::fs::write(directory.join(format!("{folder}_{id}.h")), b"{1},").unwrap();
            }
            std::fs::write(directory.join(format!("{folder}ID.h")), b"support only").unwrap();
            std::fs::write(directory.join("ae_group_Param_999.h"), b"not this group").unwrap();
            for entry in [
                &f.0,
                &f.0.join("tone"),
                &f.0.join("tone/cstruct"),
                &directory,
            ] {
                let found = scan_tone(entry, group).unwrap();
                assert_eq!(
                    found.project_directory,
                    std::fs::canonicalize(&f.0).unwrap()
                );
                assert_eq!(
                    found
                        .headers
                        .iter()
                        .filter_map(|h| h.param_id)
                        .collect::<Vec<_>>(),
                    vec![0, 7, 401]
                );
                assert!(found.param_id_table.is_none());
                assert!(found.parameter_db_path.is_none());
            }
        }
        let db = f.0.join("tone/ParameterDB_tone.db");
        let bytes = b"\xff\x00Tone identity, not parsed";
        std::fs::write(&db, bytes).unwrap();
        for group in ["ltm", "tnc"] {
            assert_eq!(
                scan_tone(&f.0, group).unwrap().parameter_db_path,
                Some(std::fs::canonicalize(&db).unwrap())
            );
        }
        assert_eq!(std::fs::read(&db).unwrap(), bytes);
        assert!(scan_tone(&f.0, "../ae").is_err());
        assert!(scan_tone(&f.0.join("missing"), "ltm").is_err());
        let ltm = f.0.join("tone/cstruct/tone_groupltm_Param");
        std::fs::write(ltm.join("tone_groupltm_Param_0401.h"), b"{2},").unwrap();
        assert!(scan_tone(&f.0, "ltm").is_err());
        assert!(scan_tone(&f.0, "tnc").is_ok());
    }

    #[test]
    fn tone_missing_or_empty_group_does_not_fall_back_to_ae() {
        let f = Fixture::new();
        f.put("ae_group_Param_401.h", b"{1},");
        assert!(scan_tone(&f.0, "ltm").is_err());
        let dir = f.0.join("tone/cstruct/tone_grouptnc_Param");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("tone_grouptnc_ParamID.h"), b"support only").unwrap();
        assert!(scan_tone(&f.0, "tnc").is_err());
        std::fs::write(dir.join("tone_grouptnc_Param_1.h"), b"{1},").unwrap();
        let big = std::fs::File::create(dir.join("oversize.h")).unwrap();
        big.set_len(MAX_HEADER_BYTES + 1).unwrap();
        assert!(scan_tone(&f.0, "tnc").is_err());
    }

    #[test]
    fn missing_duplicate_and_oversize_fail_without_rewriting() {
        let f = Fixture::new();
        assert!(scan(&f.0).is_err());
        f.put("ae_group_Param_2.h", b"{2},");
        f.put("ae_group_Param_02.h", b"{3},");
        assert!(scan(&f.0).is_err());
        assert_eq!(
            std::fs::read(f.0.join("ae/cstruct/ae_group_Param/ae_group_Param_2.h")).unwrap(),
            b"{2},"
        );
        std::fs::remove_file(f.0.join("ae/cstruct/ae_group_Param/ae_group_Param_02.h")).unwrap();
        let big = std::fs::File::create(f.0.join("ae/cstruct/ae_group_Param/big.h")).unwrap();
        big.set_len(MAX_HEADER_BYTES + 1).unwrap();
        assert!(scan(&f.0).is_err());
    }
}
