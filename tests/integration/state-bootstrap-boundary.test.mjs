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
const originalService = fixture[servicePath], service = read(servicePath), host = read(hostPath), lib = read(libPath);
const begin = originalService.indexOf("    pub fn load(app: &AppHandle)");
const end = originalService.indexOf("    /// Shared by development startup", begin);
const oldLoad = originalService.slice(begin, end);
const compact = value => value.replace(/\s+/g, "");

test("static full service identity: bootstrap removal changes no path migration, debounce, writer, flush or existing fixture", () => {
  assert.equal(fixture.base, "ea9ef72378eeab48ef4813e268bdd420afcff0c0");
  assert.ok(begin >= 0 && end > begin);
  const expected = originalService.replace("use tauri::{AppHandle, Manager};\n", "")
    .replace('const STATE_FILE_NAME: &str = "state.toml";', 'pub(crate) const STATE_FILE_NAME: &str = "state.toml";')
    .replace(oldLoad, "");
  assert.equal(service, expected, "all other service code and its tests remain byte-identical");
  assert.doesNotMatch(service, /\bAppHandle\b|\bManager\b|pub fn load\(app/);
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
  const oldNew = fixture[hostPath].slice(fixture[hostPath].indexOf("    pub fn new("), fixture[hostPath].lastIndexOf("}"));
  const newNew = hostProduction.slice(hostProduction.indexOf("    pub fn new("), hostProduction.indexOf("\n}\n", hostProduction.indexOf("    pub fn new(")));
  assert.equal(compact(newNew), compact(oldNew), "Arc store/cache constructor remains the original");
  const changed = `            let store = AppState::load_store(handle).expect("state.toml load failed");
            let initial_shortcuts = store.snapshot().shortcuts.clone();
            app.manage(AppState::new(store));`;
  const previous = `            let store = StateStore::load(handle).expect("state.toml load failed");
            let initial_shortcuts = store.snapshot().shortcuts.clone();
            app.manage(AppState::new(store));`;
  assert.ok(lib.includes(changed));
  assert.equal(lib.replace(changed, previous), fixture[libPath], "only the bootstrap call changes; imports and the entire exit path stay in scope");
});

function assertExitFlushTypeBinding(source) {
  const imports = source.match(/^use crate::config::\{([^}]+)\};$/m)?.[1]
    .split(",").map(name => name.trim()) ?? [];
  assert.ok(imports.includes("StateStore"), "unqualified exit Arc<StateStore> requires its StateStore import");
  const exit = source.slice(source.indexOf("if let RunEvent::ExitRequested"));
  assert.ok(exit.includes("let store: Arc<StateStore> = Arc::clone(&state.state_store);"));
  const flush = exit.indexOf("rt.block_on(async move { store.flush_now().await })");
  assert.ok(flush >= 0 && flush < exit.indexOf("exit.allow_exit("), "original flush remains before exit authorization");
}

test("static entire-lib binding includes the unchanged exit flush type, not only the bootstrap caller", () => {
  assertExitFlushTypeBinding(lib);
  const missingImport = lib.replace("use crate::config::{LocaleCatalog, StateStore};", "use crate::config::LocaleCatalog;");
  assert.throws(() => assertExitFlushTypeBinding(missingImport), /requires its StateStore import/,
    "the static guard must reject the exact import-removal regression (not a Rust compilation claim)");
});

test("static scope: runtime ownership and old state concurrency tests are explicitly retained, not declared host-free", () => {
  for (const text of ["use tauri::async_runtime::JoinHandle;", "tauri::async_runtime::spawn(async move", "const DEBOUNCE_MS:     u64  = 200;", "pub async fn flush_now(", "let _writer = self.writer.lock();", "fn simultaneous_modes_keep_their_own_settings_after_reload()", "fn fractional_splitter_does_not_block_dp_path_persistence()"]) assert.ok(service.includes(text), text);
  assert.doesNotMatch(host.slice(0, host.indexOf("#[cfg(test)]")), /set_current_dir|set_permissions|create_dir|write_now|schedule_flush|trait |struct AppPaths/);
});
