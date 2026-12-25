//! Read-only admission rule over the connection owner's existing sequence map.
//! Protocol validation, sequence advancement, delivery reservation and transport
//! remain with their current owners; this decision is not a business ACK.
use std::collections::HashMap;

pub(super) fn selection_rejection(
    last_sequence: &HashMap<String, u64>,
    source_instance: &str,
    sequence: u64,
    source_limit: usize,
) -> Option<&'static str> {
    if !last_sequence.contains_key(source_instance) && last_sequence.len() >= source_limit {
        Some("too-many-sources")
    } else if last_sequence
        .get(source_instance)
        .is_some_and(|last| sequence <= *last)
    {
        Some("stale-sequence")
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn admission_golden_preserves_first_duplicate_older_and_newer_sequence_decisions() {
        // Fixed cases reviewed against the original mod.rs branches at base 9d8fc50.
        // These are expected results, not a second implementation of the rule.
        let history = HashMap::from([("viewer".to_owned(), 7)]);
        let golden = [
            ("other", 1, None),
            ("viewer", 8, None),
            ("viewer", 7, Some("stale-sequence")),
            ("viewer", 6, Some("stale-sequence")),
            ("viewer", 1, Some("stale-sequence")),
        ];
        for (source, sequence, expected) in golden {
            assert_eq!(
                selection_rejection(&history, source, sequence, 32),
                expected
            );
            assert_eq!(history, HashMap::from([("viewer".to_owned(), 7)]));
        }
    }

    #[test]
    fn source_capacity_32_rejects_only_new_sources_without_evicting_history() {
        let mut history = HashMap::new();
        for index in 0..32 {
            let source = format!("viewer-{index}");
            assert_eq!(selection_rejection(&history, &source, 1, 32), None);
            // The connection, not the rule, advances accepted sequence state.
            history.insert(source, 1);
        }
        let before = history.clone();
        assert_eq!(
            selection_rejection(&history, "viewer-33", 1, 32),
            Some("too-many-sources")
        );
        assert_eq!(selection_rejection(&history, "viewer-0", 2, 32), None);
        assert_eq!(
            selection_rejection(&history, "viewer-0", 1, 32),
            Some("stale-sequence")
        );
        assert_eq!(history, before);
    }

    #[test]
    fn rule_adds_no_protocol_or_javascript_sequence_validation() {
        // The unchanged parse_message owns rejection of empty/long source IDs,
        // zero/unsafe sequences and invalid message kinds. Do not add new syntax
        // policy when moving this already-parsed-message admission rule.
        let history = HashMap::new();
        for source in ["", "luxe-self", "viewer"] {
            for sequence in [0, 1, 9_007_199_254_740_991, u64::MAX] {
                assert_eq!(selection_rejection(&history, source, sequence, 32), None);
            }
        }
        assert!(history.is_empty());
    }
}
