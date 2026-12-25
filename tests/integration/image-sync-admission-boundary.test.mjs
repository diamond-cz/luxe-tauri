import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// These are source-boundary checks, NOT a Rust interpreter or Rust behavior tests.
// The unchanged host source and explicit Rust golden/hub tests execute only in CI.
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/image-sync-admission-original.json"));
const host = read("src-tauri/src/image_sync/mod.rs");
const rule = read("src-tauri/src/image_sync/admission.rs");
const boundary = "#[cfg(test)]";
const production = source => source.slice(0, source.indexOf(boundary));

test("static baseline: the entire original production host is unchanged except one explicit rule call/import", () => {
  assert.equal(fixture.base, "9d8fc5075f9954f1c49a6851246e27ab888b95be");
  const registration = "#[cfg(any(windows, test))]\nmod admission;\n#[cfg(any(windows, test))]\nuse admission::selection_rejection;\n";
  const call = `                        let rejection = selection_rejection(
                            &last_sequence,
                            &message.source_instance,
                            message.sequence,
                            MAX_CLIENTS_PER_PROCESS,
                        );`;
  assert.ok(production(host).includes(registration)); assert.ok(production(host).includes(call));
  const restored = production(host).replace(registration, "").replace(call, fixture.rejection);
  assert.equal(restored, fixture.production, "framing/filter/sequence insertion/reserve/emit/timeout/ACK/write and all host ownership stay byte-identical");
});

test("static rule identity: only identifiers/formatting changed in the original read-only decision", () => {
  const pure = production(rule);
  assert.match(pure, /last_sequence: &HashMap<String, u64>/);
  assert.doesNotMatch(pure, /\b(?:tauri|tokio|State|Channel|AppHandle|Mutex|AtomicU64)\b|\.insert\(/);
  assert.equal((pure.match(/^use /gm) ?? []).length, 1);
  assert.ok(pure.includes("use std::collections::HashMap;"));
  const body = pure.slice(pure.indexOf("    if !last_sequence"), pure.lastIndexOf("}")).trim();
  const original = fixture.rejection.trim().replace(/^let rejection = /, "").replace(/;$/, "")
    .replaceAll("&message.source_instance", "source_instance").replaceAll("message.sequence", "sequence")
    .replaceAll("MAX_CLIENTS_PER_PROCESS", "source_limit");
  assert.equal(body.replace(/\s+/g, ""), original.replace(/\s+/g, ""));
});

test("static host contract: sequence advances before busy/emit and accepted comes only from application completion", () => {
  const source = production(host);
  const positions = ["let rejection = selection_rejection(", "last_sequence.insert(message.source_instance.clone(), message.sequence);", "let reservation = if confirmations.len() < MAX_PENDING_DELIVERIES", 'app.emit_to("main", SELECTION_EVENT, &delivery)', "timeout(Duration::from_secs(3), receiver)", "drop(guard);", "SyncEnvelope::ack(sequence, result)"]
    .map(value => { const at = source.indexOf(value); assert.ok(at >= 0, value); return at; });
  assert.deepEqual(positions, positions.slice().sort((a, b) => a - b));
  assert.ok(source.includes('SelectionResult::rejected("frontend-timeout")'));
  assert.ok(source.includes('SelectionResult::rejected("frontend-unavailable")'));
  assert.ok(source.includes('SelectionResult::rejected("receiver-busy")'));
  assert.ok(source.includes('message.kind != "selection" || message.source_instance.starts_with("luxe-")'));
  const marker = "    #[tokio::test]\n    async fn confirmation_is_application_result_and_late_completion_is_ignored()";
  assert.equal(host.slice(host.indexOf(marker)), fixture.existingHubTests, "both original real-hub tests and assertions remain unchanged");
  assert.ok(host.includes("fn pending_deliveries_are_bounded_and_cancellation_releases_capacity()"));
});
