//! Resolve the existing logical TOML path without changing workspace identities.
//!
//! A real sidecar remains an explicit compatibility override. Otherwise an
//! existing sibling JPEG is decoded lazily, in process, with no disk writes.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

const MAX_METADATA_TEXT_BYTES: u64 = 16 * 1024 * 1024;

/// Leaf failure only. Host/IPC formatting remains in AppError's explicit adapter.
#[derive(Debug)]
pub(crate) enum MetadataSourceError {
    Io(std::io::Error),
    Invalid(String),
    NotFound(String),
    Other(String),
}

impl From<std::io::Error> for MetadataSourceError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

type MetadataResult<T> = Result<T, MetadataSourceError>;

pub(super) struct MetadataSource {
    path: PathBuf,
    direct: bool,
}

impl MetadataSource {
    /// UI reads never start JPEG decoding, including when a sidecar disappeared
    /// after import or could not be written. Preparation is an explicit job.
    pub(super) fn prepared(path: &Path) -> MetadataResult<Self> {
        if !path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("toml"))
        {
            return Err(MetadataSourceError::Invalid(
                "prepared metadata must be a TOML path".into(),
            ));
        }
        Ok(Self {
            path: path.to_path_buf(),
            direct: false,
        })
    }

    pub(super) fn resolve(path: &Path) -> MetadataResult<Self> {
        if path.is_file() {
            let direct = is_jpeg(path);
            return Ok(Self {
                path: path.to_path_buf(),
                direct,
            });
        }
        if !path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extension.eq_ignore_ascii_case("toml"))
        {
            return Err(MetadataSourceError::NotFound(format!(
                "image metadata: {}",
                path.display()
            )));
        }

        // Windows paths are case-insensitive, so these also resolve .JPG,
        // .JPEG and mixed-case extensions without enumerating the directory.
        let candidates: Vec<_> = ["jpg", "jpeg"]
            .into_iter()
            .map(|extension| path.with_extension(extension))
            .filter(|candidate| candidate.is_file())
            .collect();
        if !candidates.is_empty() && path.with_extension("png").is_file() {
            return Err(ambiguous_source(path));
        }
        match candidates.len() {
            1 => {
                return Ok(Self {
                    path: candidates[0].clone(),
                    direct: true,
                })
            }
            0 => {}
            _ => return Err(ambiguous_source(path)),
        }

        // Windows does not enumerate the directory for every missing/PNG item.
        #[cfg(windows)]
        return Err(MetadataSourceError::NotFound(format!(
            "image metadata: {}",
            path.display()
        )));

        #[cfg(not(windows))]
        {
            // Portable uppercase-extension fixtures; retain at most one path.
            let parent = path.parent().unwrap_or_else(|| Path::new("."));
            let mut candidate = None;
            for entry in fs::read_dir(parent)? {
                let entry = entry?;
                if !entry.file_type()?.is_file() {
                    continue;
                }
                let source = entry.path();
                if source.file_stem() != path.file_stem() || !is_jpeg(&source) {
                    continue;
                }
                if candidate.is_some() {
                    return Err(ambiguous_source(path));
                }
                candidate = Some(source);
            }
            candidate
                .map(|path| Self { path, direct: true })
                .ok_or_else(|| {
                    MetadataSourceError::NotFound(format!("image metadata: {}", path.display()))
                })
        }
    }

    pub(super) fn path(&self) -> &Path {
        &self.path
    }

    pub(super) fn is_direct(&self) -> bool {
        self.direct
    }

    pub(super) fn cache_identity(&self) -> String {
        format!(
            "{}\0{}",
            if self.direct { "jpeg" } else { "toml" },
            self.path.to_string_lossy()
        )
    }

    pub(super) fn progress(&self, completed: usize) -> super::ExifParseProgress {
        super::ExifParseProgress {
            stage: if self.direct { "JPEG" } else { "TOML" },
            completed,
            total: self.progress_total(),
        }
    }

    pub(super) fn progress_total(&self) -> usize {
        if self.direct {
            super::mtk_exif::INSPECTION_STEPS + 2
        } else {
            2
        }
    }

    pub(super) fn read_text(&self) -> MetadataResult<String> {
        self.read_text_with_progress(&mut |_| {})
    }

    pub(super) fn read_text_with_progress(
        &self,
        on_progress: &mut impl FnMut(super::ExifParseProgress),
    ) -> MetadataResult<String> {
        on_progress(self.progress(0));
        if !self.direct {
            let mut bytes = Vec::new();
            fs::File::open(&self.path)?
                .take(MAX_METADATA_TEXT_BYTES + 1)
                .read_to_end(&mut bytes)?;
            if bytes.len() as u64 > MAX_METADATA_TEXT_BYTES {
                return Err(MetadataSourceError::Invalid(
                    "image metadata text exceeds the 16 MiB limit".into(),
                ));
            }
            on_progress(self.progress(1));
            return String::from_utf8(bytes).map_err(|error| {
                MetadataSourceError::Invalid(format!("image metadata is not UTF-8: {error}"))
            });
        }
        let metadata = super::read_jpeg_metadata(&self.path)?;
        on_progress(self.progress(1));
        let output = super::mtk_exif::decode_to_toml_with_progress(&metadata, |completed, _| {
            on_progress(self.progress(1 + completed));
        })
        .map_err(MetadataSourceError::Other)?;
        Ok(output.toml)
    }
}

fn is_jpeg(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| {
            extension.eq_ignore_ascii_case("jpg") || extension.eq_ignore_ascii_case("jpeg")
        })
}

fn ambiguous_source(path: &Path) -> MetadataSourceError {
    MetadataSourceError::Invalid(format!(
        "multiple images share the metadata stem: {}",
        path.display()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::AppError;
    use crate::image_scan::{
        load_prepared_image_toml_batch, load_prepared_image_toml_fields_batch,
    };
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
                    "luxe-metadata-leaf-{}-{nonce}-{}",
                    std::process::id(),
                    NEXT.fetch_add(1, Ordering::Relaxed)
                ));
                match fs::create_dir(&path) {
                    Ok(()) => return Self(path),
                    Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                    Err(error) => panic!("cannot create metadata leaf fixture: {error}"),
                }
            }
            panic!("metadata leaf fixture namespace exhausted")
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn assert_host_error(leaf: MetadataSourceError, original: AppError) {
        let mapped = AppError::from(leaf);
        assert_eq!(mapped.to_string(), original.to_string());
        assert_eq!(
            serde_json::to_string(&mapped).unwrap(),
            serde_json::to_string(&original).unwrap()
        );
    }

    #[test]
    fn prepared_and_missing_compat_paths_keep_original_invalid_and_not_found_payloads() {
        let fixture = Fixture::new();
        let image = fixture.0.join("public.jpg");
        assert_host_error(
            MetadataSource::prepared(&image).err().unwrap(),
            AppError::Invalid("prepared metadata must be a TOML path".into()),
        );
        assert_host_error(
            MetadataSource::resolve(&image).err().unwrap(),
            AppError::NotFound(format!("image metadata: {}", image.display())),
        );
        let missing = fixture.0.join("public.toml");
        assert_host_error(
            MetadataSource::resolve(&missing).err().unwrap(),
            AppError::NotFound(format!("image metadata: {}", missing.display())),
        );
        assert!(!missing.exists());
    }

    #[test]
    fn compat_ambiguity_and_existing_toml_precedence_keep_source_identity() {
        let fixture = Fixture::new();
        let logical = fixture.0.join("capture.toml");
        fs::write(logical.with_extension("jpg"), b"jpeg one").unwrap();
        fs::write(logical.with_extension("jpeg"), b"jpeg two").unwrap();
        assert_host_error(
            MetadataSource::resolve(&logical).err().unwrap(),
            AppError::Invalid(format!(
                "multiple images share the metadata stem: {}",
                logical.display()
            )),
        );
        fs::remove_file(logical.with_extension("jpeg")).unwrap();
        let direct = MetadataSource::resolve(&logical).unwrap();
        assert!(direct.is_direct());
        assert_eq!(direct.path(), logical.with_extension("jpg"));
        assert_eq!(
            direct.cache_identity(),
            format!("jpeg\0{}", logical.with_extension("jpg").to_string_lossy())
        );
        fs::write(logical.with_extension("png"), b"ambiguous png").unwrap();
        assert_host_error(
            MetadataSource::resolve(&logical).err().unwrap(),
            AppError::Invalid(format!(
                "multiple images share the metadata stem: {}",
                logical.display()
            )),
        );
        fs::write(&logical, b"[AE]\nVALUE = 7\n").unwrap();
        let sidecar = MetadataSource::resolve(&logical).unwrap();
        assert!(!sidecar.is_direct());
        assert_eq!(sidecar.path(), logical);
    }

    #[test]
    fn prepared_text_success_preserves_exact_payload_progress_and_cache_identity() {
        let fixture = Fixture::new();
        let path = fixture.0.join("text.TOML");
        let text = "[AE]\r\nVALUE = 7 # 中文\r\n";
        fs::write(&path, text).unwrap();
        let source = MetadataSource::prepared(&path).unwrap();
        let mut progress = Vec::new();
        assert_eq!(
            source
                .read_text_with_progress(&mut |event| progress.push((
                    event.stage,
                    event.completed,
                    event.total
                )))
                .unwrap(),
            text
        );
        assert_eq!(progress, [("TOML", 0, 2), ("TOML", 1, 2)]);
        assert_eq!(
            source.cache_identity(),
            format!("toml\0{}", path.to_string_lossy())
        );
        assert!(!source.is_direct());
        assert_eq!(source.progress_total(), 2);
        let completed = source.progress(source.progress_total());
        assert_eq!(
            (completed.stage, completed.completed, completed.total),
            ("TOML", 2, 2)
        );
        assert_eq!(fs::read(&path).unwrap(), text.as_bytes());
    }

    #[test]
    fn removed_source_and_invalid_utf8_keep_original_error_and_progress_boundary() {
        let fixture = Fixture::new();
        let path = fixture.0.join("source.toml");
        fs::write(&path, b"valid").unwrap();
        let source = MetadataSource::resolve(&path).unwrap();
        fs::remove_file(&path).unwrap();
        let original = fs::File::open(&path).err().unwrap();
        let mut progress = Vec::new();
        let failure = source
            .read_text_with_progress(&mut |event| progress.push(event.completed))
            .unwrap_err();
        assert_host_error(failure, AppError::Io(original));
        assert_eq!(progress, [0]);
        fs::write(&path, [0xff]).unwrap();
        progress.clear();
        let utf8 = String::from_utf8(vec![0xff]).unwrap_err();
        assert_host_error(
            source
                .read_text_with_progress(&mut |event| progress.push(event.completed))
                .unwrap_err(),
            AppError::Invalid(format!("image metadata is not UTF-8: {utf8}")),
        );
        assert_eq!(progress, [0, 1]);
    }

    #[test]
    fn oversized_prepared_source_keeps_16_mib_limit_without_successful_progress() {
        let fixture = Fixture::new();
        let path = fixture.0.join("large.toml");
        fs::File::create(&path)
            .unwrap()
            .set_len(MAX_METADATA_TEXT_BYTES + 1)
            .unwrap();
        let source = MetadataSource::prepared(&path).unwrap();
        let mut progress = Vec::new();
        assert_host_error(
            source
                .read_text_with_progress(&mut |event| progress.push(event.completed))
                .unwrap_err(),
            AppError::Invalid("image metadata text exceeds the 16 MiB limit".into()),
        );
        assert_eq!(progress, [0]);
        assert_eq!(
            fs::metadata(&path).unwrap().len(),
            MAX_METADATA_TEXT_BYTES + 1
        );
    }

    #[test]
    fn malformed_jpeg_io_and_native_decode_failure_keep_distinct_original_variants() {
        let fixture = Fixture::new();
        let path = fixture.0.join("broken.jpg");
        fs::write(&path, b"not jpeg").unwrap();
        let source = MetadataSource::resolve(&path).unwrap();
        assert!(source.is_direct());
        let mut progress = Vec::new();
        assert_host_error(
            source
                .read_text_with_progress(&mut |event| progress.push(event.completed))
                .unwrap_err(),
            AppError::Io(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "not a JPEG",
            )),
        );
        assert_eq!(progress, [0]);
        fs::write(&path, [0xff, 0xd8, 0xff, 0xd9]).unwrap();
        progress.clear();
        assert_host_error(
            source
                .read_text_with_progress(&mut |event| progress.push(event.completed))
                .unwrap_err(),
            AppError::Other("not an MTK JPEG".into()),
        );
        assert_eq!(progress, [0, 1]);
    }

    #[test]
    fn native_success_uses_the_same_decoder_payload_and_progress_without_writing_sidecar() {
        let fixture = Fixture::new();
        let path = fixture.0.join("native.jpg");
        // Existing public AE_6_11 fixture payload, not a decoder implementation.
        let mut payload = vec![0x06, 0xf2, 0xf1, 0xf0];
        payload.extend_from_slice(&0u16.to_le_bytes());
        payload.extend_from_slice(&1u16.to_le_bytes());
        for word in [36u32, 36, 0xe28f_a520, 11] {
            payload.extend_from_slice(&word.to_le_bytes());
        }
        payload.extend_from_slice(&[0; 24]);
        for word in [0x0100_0000u32, 11, 0x0100_0001, 123] {
            payload.extend_from_slice(&word.to_le_bytes());
        }
        let mut jpeg = vec![0xff, 0xd8, 0xff, 0xe6];
        jpeg.extend_from_slice(&((payload.len() + 2) as u16).to_be_bytes());
        jpeg.extend(payload);
        jpeg.extend([0xff, 0xd9]);
        fs::write(&path, &jpeg).unwrap();
        let source = MetadataSource::resolve(&path).unwrap();
        let mut actual_progress = Vec::new();
        let actual = source
            .read_text_with_progress(&mut |event| {
                actual_progress.push((event.stage, event.completed, event.total))
            })
            .unwrap();
        let mut decoder_progress = Vec::new();
        let metadata = super::super::read_jpeg_metadata(&path).unwrap();
        let expected =
            super::super::mtk_exif::decode_to_toml_with_progress(&metadata, |completed, _| {
                decoder_progress.push(completed)
            })
            .unwrap();
        assert_eq!(actual, expected.toml);
        assert!(actual.contains("AE_TAG_ALGO_VER"));
        let total = source.progress_total();
        let mut expected_progress = vec![("JPEG", 0, total), ("JPEG", 1, total)];
        expected_progress.extend(
            decoder_progress
                .into_iter()
                .map(|completed| ("JPEG", 1 + completed, total)),
        );
        assert_eq!(actual_progress, expected_progress);
        assert!(!path.with_extension("toml").exists());
        assert_eq!(fs::read(&path).unwrap(), jpeg);
    }

    #[test]
    fn actual_prepared_batch_entries_keep_good_rows_and_empty_failed_rows() {
        let fixture = Fixture::new();
        let good = fixture.0.join("good.toml");
        let bad = fixture.0.join("bad.toml");
        fs::write(&good, b"[AE]\nVALUE = 7\n").unwrap();
        fs::write(&bad, [0xff]).unwrap();
        let good = good.to_string_lossy().into_owned();
        let bad = bad.to_string_lossy().into_owned();
        let result =
            load_prepared_image_toml_batch(vec![bad.clone(), good.clone(), bad.clone()]).unwrap();
        assert_eq!(result.len(), 2);
        assert!(result[&bad].is_empty());
        assert_eq!(result[&good]["VALUE"], "7");
        let fields = load_prepared_image_toml_fields_batch(
            vec![bad.clone(), good.clone()],
            vec!["VALUE".into()],
        )
        .unwrap();
        assert!(fields[&bad].is_empty());
        assert_eq!(fields[&good]["VALUE"], "7");
    }
}
