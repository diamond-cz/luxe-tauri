//! Read-only presentation of ae_group_ParamID.h; never evaluate C expressions.
use crate::error::{AppError, AppResult};
use serde::Serialize;
use std::path::PathBuf;

const MAX_ROWS: usize = 4096;
const MAX_LABEL_BYTES: usize = 1024;

#[derive(Debug, Serialize)]
pub struct ParamIdRow {
    pub label: String,
    pub value: u32,
    pub line: u32,
}

#[derive(Debug, Serialize)]
pub struct ParamIdTable {
    pub path: PathBuf,
    pub rows: Vec<ParamIdRow>,
}

/// The fragment format is `<decimal>, // <label>`. Full-line and block comments
/// are ignored; non-data lines do not become empty rows or guessed parameters.
pub fn parse_rows(source: &str) -> AppResult<Vec<ParamIdRow>> {
    let mut rows = Vec::new();
    let mut in_block = false;
    for (line_index, line) in source.lines().enumerate() {
        let mut code = String::new();
        let mut tail = line;
        let mut label = None;
        while !tail.is_empty() {
            if in_block {
                if let Some(end) = tail.find("*/") {
                    tail = &tail[end + 2..];
                    in_block = false;
                } else {
                    break;
                }
            } else {
                let block = tail.find("/*");
                let single = tail.find("//");
                if single.is_some() && (block.is_none() || single < block) {
                    let at = single.unwrap();
                    code.push_str(&tail[..at]);
                    label = Some(tail[at + 2..].trim());
                    break;
                }
                if let Some(at) = block {
                    code.push_str(&tail[..at]);
                    code.push(' ');
                    tail = &tail[at + 2..];
                    in_block = true;
                } else {
                    code.push_str(tail);
                    break;
                }
            }
        }
        let Some(label) = label else { continue };
        let Some(number) = code.trim().strip_suffix(',').map(str::trim) else {
            continue;
        };
        if number.is_empty() || !number.bytes().all(|byte| byte.is_ascii_digit()) {
            continue;
        }
        let value = number
            .parse::<u32>()
            .map_err(|_| AppError::Invalid("isp7s.param_id_invalid".into()))?;
        if rows.len() >= MAX_ROWS || label.len() > MAX_LABEL_BYTES {
            return Err(AppError::Invalid("isp7s.param_id_limit".into()));
        }
        rows.push(ParamIdRow {
            label: label.into(),
            value,
            line: (line_index + 1) as u32,
        });
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn decimal_values_and_comment_labels_keep_file_order_and_original_lines() {
        let text = "// header\r\n401, // Synthetic front\r\n2, // 中文😀 // extra\r\n/*\r\n999, // not a row\r\n*/\r\n0, // Zero\r\n";
        let rows = parse_rows(text).unwrap();
        assert_eq!(
            rows.iter().map(|row| row.value).collect::<Vec<_>>(),
            [401, 2, 0]
        );
        assert_eq!(
            rows.iter().map(|row| row.line).collect::<Vec<_>>(),
            [2, 3, 7]
        );
        assert_eq!(rows[1].label, "中文😀 // extra");
    }
    #[test]
    fn no_c_evaluation_and_payload_limits() {
        assert!(parse_rows(
            "#include \"x.h\"\n1+2, // expression\n0x10, // hex\n// 7, // comment\n"
        )
        .unwrap()
        .is_empty());
        assert!(parse_rows("4294967296, // overflow").is_err());
        assert!(parse_rows(&format!("1, // {}", "x".repeat(MAX_LABEL_BYTES + 1))).is_err());
        assert!(parse_rows(&"1, // row\n".repeat(MAX_ROWS + 1)).is_err());
    }
}
