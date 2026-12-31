import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Source-boundary checks only. They do not interpret Rust or exercise filesystem
// behavior; the real path/bootstrap fixtures must execute in exact-SHA Rust CI.
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/state-bootstrap-original.json"));
const servicePath = "src-tauri/src/config/state_file.rs";
const hostPath = "src-tauri/src/state.rs";
const libPath = "src-tauri/src/lib.rs";
const originalService = fixture[servicePath], service = read(servicePath), host = read(hostPath);
// Additive ISP7S registrations are covered by isp7s-workspace.test.mjs; keep the original startup oracle intact.
const lib = read(libPath).replace("            commands::isp7s_cmds::get_isp7s_schema,\n            commands::isp7s_cmds::scan_isp7s_ae_directory,\n            commands::isp7s_cmds::save_isp7s_image_table_mode,\n", "").replace("            commands::text_cmds::refresh_document_file,\n", "")
.replace("mod telemetry;\n", "").replace("            commands::telemetry_cmds::setup(handle);\n", "")
  .replace(/^ {12}commands::telemetry_cmds::telemetry_(?:status|set_preferences),\n/gm, "");
const begin = originalService.indexOf("    pub fn load(app: &AppHandle)");
const end = originalService.indexOf("    /// Shared by development startup", begin);
const oldLoad = originalService.slice(begin, end);
const compact = value => value.replace(/\s+/g, "");

test("static bootstrap paths and synchronous writer stay identical after explicit runtime extraction", () => {
  assert.equal(fixture.base, "ea9ef72378eeab48ef4813e268bdd420afcff0c0");
  assert.ok(begin >= 0 && end > begin);
  const pathStart = "    /// Shared by development startup";
  const pathEnd = "    pub fn snapshot(";
  const paths = source => source.slice(source.indexOf(pathStart), source.indexOf(pathEnd))
    .replace("            debouncer: Arc::new(Mutex::new(None)),\n", "");
  assert.equal(paths(service), paths(originalService));
  const writer = source => {
    const start = source.indexOf("    pub fn write_now(");
    return source.slice(start, source.indexOf("\n    }", start) + 6);
  };
  assert.equal(writer(service), writer(originalService));
  assert.doesNotMatch(service.split("#[cfg(test)]")[0], /\bAppHandle\b|\bManager\b|pub fn load\(app/);
});
test("static debug/release parameter dispatch is the original concrete path-selection body", () => {
  const helperStart = host.indexOf("    if development {", host.indexOf("fn load_bootstrap_store("));
  const helperEnd = host.indexOf("\n}\n", helperStart);
  const actual = host.slice(helperStart, helperEnd);
  const bodyStart = oldLoad.indexOf("        if cfg!(debug_assertions)");
  const bodyEnd = oldLoad.lastIndexOf("    }");
  const expected = oldLoad.slice(bodyStart, bodyEnd)
    .replace("if cfg!(debug_assertions)", "if development")
    .replace('Self::load_development(Path::new(env!("CARGO_MANIFEST_DIR")), fallback)', "StateStore::load_development(manifest_dir, fallback)")
    .replace("std::env::current_exe().ok()", "executable")
    .replace("Self::load_paths", "StateStore::load_paths");
  const formattedOriginal = compact(expected).replace(
    '.and_then(|path|path.parent().map(|dir|dir.join("resources").join(STATE_FILE_NAME)))',
    '.and_then(|path|{path.parent().map(|dir|dir.join("resources").join(STATE_FILE_NAME))})',
  );
  assert.equal(compact(actual), formattedOriginal);
  assert.ok(host.includes("use crate::config::state_file::STATE_FILE_NAME;"), "one shared filename constant");
});

test("static actual host/lib startup creates and manages one original AppState/store with the same failure boundary", () => {
  const hostProduction = host.slice(0, host.indexOf("#[cfg(test)]"));
  const load = hostProduction.slice(hostProduction.indexOf("    pub fn load_store(app:"), hostProduction.indexOf("    pub fn new("));
  const oldFallback = oldLoad.slice(oldLoad.indexOf("        let fallback"), oldLoad.indexOf("        if cfg!(debug_assertions)"));
  const fallback = load.slice(load.indexOf("        let fallback"), load.indexOf("        let development"));
  assert.equal(compact(fallback), compact(oldFallback));
  assert.ok(compact(load).includes('letdevelopment=cfg!(debug_assertions);letexecutable=ifdevelopment{None}else{std::env::current_exe().ok()};'));
  assert.ok(compact(load).includes('load_bootstrap_store(development,Path::new(env!("CARGO_MANIFEST_DIR")),executable,fallback,)'));
  assert.ok(load.includes("-> AppResult<StateStore>"));
  assert.ok(hostProduction.includes("state_runtime: Arc::new(StateRuntime::new(Arc::clone(&state_store)))"));
  const changed = `            let store = AppState::load_store(handle).expect("state.toml load failed");
            let initial_shortcuts = store.snapshot().shortcuts.clone();
            app.manage(AppState::new(store));`;
  const previous = `            let store = StateStore::load(handle).expect("state.toml load failed");
            let initial_shortcuts = store.snapshot().shortcuts.clone();
            app.manage(AppState::new(store));`;
  assert.ok(lib.includes(changed));
  const restored = lib.replace(changed, previous)
    .replace("use crate::config::LocaleCatalog;", "use crate::config::{LocaleCatalog, StateStore};")
    .replace("use crate::state::{AppState, StateRuntime};", "use crate::state::AppState;")
    .replace("let runtime: Arc<StateRuntime> = Arc::clone(&state.state_runtime);", "let store: Arc<StateStore> = Arc::clone(&state.state_store);")
    .replace("runtime.flush_now().await", "store.flush_now().await");
  assert.equal(restored, fixture[libPath], "only the declared host runtime/boot routing changes; the exit path remains intact");});

function assertExitFlushTypeBinding(source) {
  const imports = source.match(/^use crate::state::\{([^}]+)\};$/m)?.[1]
    .split(",").map(name => name.trim()) ?? [];
  assert.ok(imports.includes("StateRuntime"), "unqualified exit Arc<StateRuntime> requires its StateRuntime import");
  const exit = source.slice(source.indexOf("if let RunEvent::ExitRequested"));
  assert.ok(exit.includes("let runtime: Arc<StateRuntime> = Arc::clone(&state.state_runtime);"));
  const flush = exit.indexOf("rt.block_on(async move { runtime.flush_now().await })");
  assert.ok(flush >= 0 && flush < exit.indexOf("exit.allow_exit("), "original flush remains before exit authorization");
}

test("static entire-lib binding includes the host runtime exit flush type, not only the bootstrap caller", () => {
  assertExitFlushTypeBinding(lib);
  const missingImport = lib.replace("use crate::state::{AppState, StateRuntime};", "use crate::state::AppState;");
  assert.throws(() => assertExitFlushTypeBinding(missingImport), /requires its StateRuntime import/,
    "the static guard rejects the same missing-name class without claiming Rust compilation");
});
test("static scope: the original 200ms task and cancel ownership now live only in the existing host", () => {
  for (const fragment of ["use tauri::async_runtime::JoinHandle;", "tauri::async_runtime::spawn(async move", "const DEBOUNCE_MS: u64 = 200;", "pub async fn flush_now("]) assert.ok(host.includes(fragment), fragment);
  assert.ok(service.includes("let _writer = self.writer.lock();"));
  assert.ok(service.includes("fn simultaneous_modes_keep_their_own_settings_after_reload()"));
  assert.ok(service.includes("fn fractional_splitter_does_not_block_dp_path_persistence()"));
  assert.doesNotMatch(service.split("impl StateStore")[0], /tauri::async_runtime::JoinHandle|tokio::sync::Mutex/);
});
