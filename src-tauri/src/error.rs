use serde::{Serialize, Serializer};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("TOML deserialize error: {0}")]
    TomlDe(#[from] toml::de::Error),

    #[error("TOML serialize error: {0}")]
    TomlSer(#[from] toml::ser::Error),

    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("HTTP error: {0}")]
    Http(#[from] reqwest::Error),

    #[error("Tauri error: {0}")]
    Tauri(#[from] tauri::Error),

    #[error("Global shortcut error: {0}")]
    GlobalShortcut(#[from] tauri_plugin_global_shortcut::Error),

    #[error("Path resolution error: {0}")]
    Path(String),

    #[error("Invalid input: {0}")]
    Invalid(String),

    #[error("Not found: {0}")]
    NotFound(String),

    #[error("{0}")]
    Other(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

// Preserve the existing host variants and their exact Display/JSON strings.
// The leaf never imports this platform-wide error type.
impl From<crate::image_scan::MetadataSourceError> for AppError {
    fn from(error: crate::image_scan::MetadataSourceError) -> Self {
        use crate::image_scan::MetadataSourceError;
        match error {
            MetadataSourceError::Io(error) => Self::Io(error),
            MetadataSourceError::Invalid(message) => Self::Invalid(message),
            MetadataSourceError::NotFound(message) => Self::NotFound(message),
            MetadataSourceError::Other(message) => Self::Other(message),
        }
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod metadata_error_tests {
    use super::*;
    use crate::image_scan::MetadataSourceError;

    #[test]
    fn leaf_adapter_preserves_original_display_and_json_string_variants() {
        let cases = [
            (
                MetadataSourceError::Invalid("bad metadata 中文".into()),
                AppError::Invalid("bad metadata 中文".into()),
            ),
            (
                MetadataSourceError::NotFound("image metadata: public.toml".into()),
                AppError::NotFound("image metadata: public.toml".into()),
            ),
            (
                MetadataSourceError::Other("not an MTK JPEG".into()),
                AppError::Other("not an MTK JPEG".into()),
            ),
        ];
        for (leaf, original) in cases {
            let mapped = AppError::from(leaf);
            assert_eq!(mapped.to_string(), original.to_string());
            assert_eq!(
                serde_json::to_string(&mapped).unwrap(),
                serde_json::to_string(&original).unwrap()
            );
        }
    }

    #[test]
    fn leaf_io_adapter_keeps_the_original_native_error_and_serialization() {
        let code = 2;
        let mapped = AppError::from(MetadataSourceError::from(
            std::io::Error::from_raw_os_error(code),
        ));
        let original = AppError::Io(std::io::Error::from_raw_os_error(code));
        assert_eq!(mapped.to_string(), original.to_string());
        assert_eq!(
            serde_json::to_string(&mapped).unwrap(),
            serde_json::to_string(&original).unwrap()
        );
        match mapped {
            AppError::Io(error) => {
                assert_eq!(error.raw_os_error(), Some(code));
                assert_eq!(error.kind(), std::io::ErrorKind::NotFound);
            }
            _ => panic!("leaf I/O error changed its host variant"),
        }
    }
}
