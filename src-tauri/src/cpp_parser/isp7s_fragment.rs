//! Narrow adapter for numbered ISP7S header fragments, not general C includes.
use super::types::{ParseResult, StructNode};
use std::path::Path;

pub fn is_parameter_fragment(label: &str, source: &str) -> bool {
    let name = Path::new(label)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    crate::config::isp7s_ae_directory::parameter_id(name).is_some()
        && source.contains("ae_group_Param_group+++")
        && code_edges(source).0 == Some(b'{')
}

fn code_edges(source: &str) -> (Option<u8>, Option<usize>) {
    let bytes = source.as_bytes();
    let (mut first, mut last) = (None, None);
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_whitespace() {
            i += 1;
            continue;
        }
        if bytes[i..].starts_with(b"//") {
            i += 2;
            while i < bytes.len() && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if bytes[i..].starts_with(b"/*") {
            i += 2;
            while i + 1 < bytes.len() && !bytes[i..].starts_with(b"*/") {
                i += 1;
            }
            i = (i + 2).min(bytes.len());
            continue;
        }
        first.get_or_insert(bytes[i]);
        last = Some(i);
        if bytes[i] == b'"' || bytes[i] == b'\'' {
            let quote = bytes[i];
            i += 1;
            while i < bytes.len() {
                if bytes[i] == b'\\' {
                    i = (i + 2).min(bytes.len());
                } else if bytes[i] == quote {
                    i += 1;
                    break;
                } else {
                    i += 1;
                }
            }
        } else {
            i += 1;
        }
    }
    (first, last.filter(|&index| bytes[index] == b','))
}

pub fn wrapped(source: &str) -> String {
    // A separate synthetic line preserves every real line's UTF-8 column.
    // Replace the terminal fragment comma with one space, never mutate disk text.
    let mut body = source.to_owned();
    if let Some(comma) = code_edges(source).1 {
        body.replace_range(comma..comma + 1, " ");
    }
    format!("static const int __luxe_isp7s_parameter =\n{body}\n;")
}

pub fn restore_coordinates(parsed: &mut ParseResult) {
    for field in &mut parsed.fields {
        field.line = field.line.saturating_sub(1);
    }
    for comment in &mut parsed.comments {
        comment.line = comment.line.saturating_sub(1);
    }
    fn visit(node: &mut StructNode) {
        node.line_start = node.line_start.saturating_sub(1);
        node.line_end = node.line_end.saturating_sub(1);
        for field in &mut node.values {
            field.line = field.line.saturating_sub(1);
        }
        for child in &mut node.children {
            visit(child);
        }
    }
    visit(&mut parsed.tree);
    parsed.var_name = "ae_group_Param".into();
    parsed.var_type.clear();
}

#[cfg(test)]
mod tests {
    use super::super::parser::parse_source;

    #[test]
    fn fragment_has_original_utf8_columns_lines_paths_and_comments() {
        let source =
            "// 中文😀\r\n{ // ae_group_Param_group+++\r\n  { 21, 34 }, // sample\r\n}, // end\r\n";
        let mut syntax = tree_sitter::Parser::new();
        syntax.set_language(&tree_sitter_c::language()).unwrap();
        assert!(!syntax
            .parse(super::wrapped(source), None)
            .unwrap()
            .root_node()
            .has_error());
        let parsed = parse_source("ae_group_Param_2.h", source).unwrap();
        assert_eq!(parsed.fields.len(), 2);
        assert_eq!(parsed.fields[0].line, 3);
        assert_eq!(parsed.fields[0].path, "[0].0");
        assert_eq!(parsed.tree.line_start, 2);
        for field in &parsed.fields {
            let line = source.lines().nth(field.line as usize - 1).unwrap();
            assert_eq!(
                &line[field.column_start as usize..field.column_end as usize],
                field.value
            );
        }
        assert_eq!(parsed.comments[0].line, 1);
        assert_eq!(parsed.tree.children[0].values[0].line, 3);
    }

    #[test]
    fn normal_sources_and_unrelated_headers_keep_original_declaration_rules() {
        let source = "// ae_group_Param_group+++\nint cfg[] = { 21, 34 };";
        let a = parse_source("AE.cpp", source).unwrap();
        let b = parse_source("ae_group_Param_2.h", source).unwrap();
        assert_eq!(
            serde_json::to_value(a.fields).unwrap(),
            serde_json::to_value(b.fields).unwrap()
        );
        assert!(parse_source("unrelated.h", "{ 21, 34 },")
            .unwrap()
            .fields
            .is_empty());
    }
}
