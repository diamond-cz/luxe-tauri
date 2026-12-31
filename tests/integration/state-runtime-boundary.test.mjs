import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/state-runtime-original.json"));
const servicePath = "src-tauri/src/config/state_file.rs", hostPath = "src-tauri/src/state.rs";
const service = read(servicePath), host = read(hostPath), old = fixture[servicePath];
const compact = value => value.replace(/\/\/[^\n]*/g, "").replace(/\s+/g, "");
const strings = value => value.match(/"(?:\\.|[^"\\])*"/g) ?? [];
const methods = source => {
  const start = source.indexOf("    pub async fn schedule_flush(");
  const end = source.indexOf("    pub fn write_now(", start);
  const flushStart = source.indexOf("    pub async fn flush_now(");
  const flushEnd = source.indexOf("\n}", flushStart);
  return { schedule: source.slice(start, end), flush: source.slice(flushStart, flushEnd) };
};
const originalMethods = methods(old);
const testMarker = "#[cfg(test)]\nmod image_table_mode_tests";

test("static persistence core is unchanged after deleting only runtime ownership and scheduling", () => {
  assert.equal(fixture.base, "26f51a4356fa141beb1d529366355e678d52635a");
  let expected = old.slice(0, old.indexOf(testMarker))
    .replace("use std::time::Duration;\n", "")
    .replace("use tauri::async_runtime::JoinHandle;\nuse tokio::sync::Mutex;\nuse tokio::time::sleep;\n", "")
    .replace("const DEBOUNCE_MS:     u64  = 200;\n", "")
    .replace("    debouncer:     Arc<Mutex<Option<JoinHandle<()>>>>,\n", "")
    .replace("            debouncer: Arc::new(Mutex::new(None)),\n", "")
    .replace("pub async fn patch_section(", "pub fn patch_section(")
    .replace("pub async fn save_image_table_mode(", "pub fn save_image_table_mode(")
    .replaceAll("        self.schedule_flush().await;\n", "")
    .replace(originalMethods.schedule, "").replace(originalMethods.flush, "");
  let actual = service.slice(0, service.indexOf(testMarker));
  const hookStart = actual.indexOf("    #[cfg(test)]\n    pub(crate) fn with_writer_lock_for_test");
  const hookEnd = actual.indexOf("    pub fn write_now", hookStart);
  assert.ok(hookStart >= 0 && hookEnd > hookStart);
  actual = actual.slice(0, hookStart) + actual.slice(hookEnd);
  assert.equal(compact(actual), compact(expected));
  assert.deepEqual(strings(actual), strings(expected), "path/TOML/error/write payload literals unchanged");
  assert.doesNotMatch(service.slice(0, service.indexOf(testMarker)), /tauri::|tokio::|JoinHandle|debouncer/);
});

test("static moved methods preserve lock-abort-200ms-spawn-slot and locked flush-write order", () => {
  const runtime = host.slice(host.indexOf("impl StateRuntime {"), host.indexOf("/// Concrete host inputs"));
  const movedStart = runtime.indexOf("    pub async fn schedule_flush(");
  const movedFlushStart = runtime.indexOf("    pub async fn flush_now(");
  const schedule = runtime.slice(movedStart, movedFlushStart);
  const flush = runtime.slice(movedFlushStart, runtime.lastIndexOf("\n}"));
  assert.equal(compact(schedule), compact(originalMethods.schedule.replace("Arc::clone(self)", "Arc::clone(&self.store)")));
  assert.equal(compact(flush), compact(originalMethods.flush.replace("self.write_now()", "self.store.write_now()")));
  assert.ok(host.includes("const DEBOUNCE_MS: u64 = 200;"));
  assert.equal((runtime.match(/debouncer:/g) ?? []).length, 1, "one initialized slot in this concrete owner");
  assert.ok(host.includes("state_runtime: Arc::new(StateRuntime::new(Arc::clone(&state_store)))"));
  const patch = runtime.slice(runtime.indexOf("pub async fn patch_section"), runtime.indexOf("pub async fn save_image_table_mode"));
  assert.ok(patch.indexOf("self.store.patch_section(section, value)?;") < patch.indexOf("self.schedule_flush().await;"));
});

test("static all three actual command callers and exit flush route only to the shared host owner", () => {
  for (const file of ["state_cmds.rs", "shortcut_cmds.rs", "window_cmds.rs"]) {
    const path = "src-tauri/src/commands/" + file;
    assert.equal(read(path).replaceAll(".state_runtime", ".state_store"), fixture[path]);
  }
  const lib = read("src-tauri/src/lib.rs").replace("            commands::isp7s_cmds::get_isp7s_schema,\n            commands::isp7s_cmds::scan_isp7s_ae_directory,\n            commands::isp7s_cmds::save_isp7s_image_table_mode,\n", "").replace("            commands::text_cmds::refresh_document_file,\n", "")
.replace("mod telemetry;\n", "").replace("            commands::telemetry_cmds::setup(handle);\n", "")
  .replace(/^ {12}commands::telemetry_cmds::telemetry_(?:status|set_preferences),\n/gm, "");
  const restored = lib.replace("use crate::config::LocaleCatalog;", "use crate::config::{LocaleCatalog, StateStore};")
    .replace("use crate::state::{AppState, StateRuntime};", "use crate::state::AppState;")
    .replace("let runtime: Arc<StateRuntime> = Arc::clone(&state.state_runtime);", "let store: Arc<StateStore> = Arc::clone(&state.state_store);")
    .replace("runtime.flush_now().await", "store.flush_now().await");
  assert.equal(restored, fixture["src-tauri/src/lib.rs"]);
});

test("static original workspace and mode/fractional tests preserve all assertions and only swap write scheduling API", () => {
  const path = "src-tauri/tests/workspace_persistence.rs";
  const restored = read(path).replace("use luxe_tauri_lib::state::StateRuntime;\n", "")
    .replace("    let runtime = std::sync::Arc::new(StateRuntime::new(std::sync::Arc::clone(&store)));\n", "")
    .replaceAll("runtime.", "store.");
  assert.equal(restored, fixture[path]);
  const tests = service.slice(service.indexOf(testMarker));
  const restoredTests = tests.replace("    use crate::state::StateRuntime;\n", "")
    .replaceAll("        let runtime = Arc::new(StateRuntime::new(Arc::clone(&store)));\n", "")
    .replaceAll("runtime.", "store.");
  assert.equal(restoredTests, old.slice(old.indexOf(testMarker)));
  const firstBootstrapTest = "    #[test]\n    fn development_bootstrap_keeps_manifest_preferred_then_legacy_then_user_precedence()";
  assert.equal(host.slice(host.indexOf(firstBootstrapTest)), fixture[hostPath].slice(fixture[hostPath].indexOf(firstBootstrapTest)), "all six bootstrap tests unchanged");
});
