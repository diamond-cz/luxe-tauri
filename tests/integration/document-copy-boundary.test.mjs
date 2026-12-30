import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/document-copy-original.json"));
// The external-refresh addition is checked independently by header-file-refresh
// and real Rust TEMP tests. Keep the original copy/save core oracle intact.
function withoutRefreshRust(source) {
  const start = source.indexOf("    /// Read-only exact-byte probe.");
  const end = source.indexOf("    pub fn open(", start);
  assert.ok(start >= 0 && end > start);
  source = source.slice(0, start) + source.slice(end);
  source = source.replace("        self.open_bytes(path, bytes)\n    }\n\n    fn open_bytes(\n        &mut self,\n        path: PathBuf,\n        bytes: Vec<u8>,\n    ) -> Result<OpenDocument, DocumentFailure> {\n", "");
  const testStart = source.indexOf("    #[test]\n    fn refresh_compares_bytes_");
  const testEnd = source.indexOf("    #[test]\n    fn copy_uses_checked_target", testStart);
  assert.ok(testStart >= 0 && testEnd > testStart);
  return source.slice(0, testStart) + source.slice(testEnd);
}
const file = "src-tauri/src/document_files.rs", current = withoutRefreshRust(read(file)), original = fixture[file];
const oldStart = original.indexOf("    pub fn save_copy("), oldEnd = original.indexOf("    pub fn save(\n", oldStart);
const start = current.indexOf("    fn save_copy_with("), end = current.indexOf("    pub fn save(\n", start);
const bodyStart = source => source.indexOf("        let source = self");
const oldBody = original.slice(oldStart, oldEnd).slice(bodyStart(original.slice(oldStart, oldEnd)));
const body = current.slice(start, end).slice(bodyStart(current.slice(start, end)));
const cleanupStart = body.indexOf("        if result.is_err() && created && !replacement_started {");
const cleanupEnd = body.indexOf("        if let Err(failure) = result.as_ref() {", cleanupStart);
const oldCleanupStart = oldBody.indexOf("        if result.is_err() && created && !replacement_started {");
const oldCleanupEnd = oldBody.indexOf("        if let Err(failure) = result.as_ref() {", oldCleanupStart);
const compact = source => source.replace(/\s+/g, "");

test("static copy core has only explicit concrete fault seams plus the retained-temp cleanup diagnostic fix", () => {
  assert.equal(fixture.base, "2d7d6adc941a4ad39e3dbed1c327c938c0c63ea8");
  assert.ok(oldStart >= 0 && start > oldStart && cleanupEnd > cleanupStart);
  const restored = (body.slice(0, cleanupStart) + oldBody.slice(oldCleanupStart, oldCleanupEnd) + body.slice(cleanupEnd))
    .replace("        let mut result =", "        let result =")
    .replace("            after_write(&temporary, &target.path)?;\n", "")
    .replace("commit(&temporary, &target.path, original).map_err(DocumentFailure::from)?;", "safe_replace::commit(&temporary, &target.path, original, replace).map_err(DocumentFailure::from)?;")
    .replace("publish(&temporary, &target.path)", "fs::hard_link(&temporary, &target.path)")
    .replace("if let Err(error) = cleanup(&temporary)", "if let Err(error) = fs::remove_file(&temporary)");
  assert.equal(compact(restored), compact(oldBody));
  const wrapper = current.slice(oldStart, start);
  for (const originalOperation of ["safe_replace::commit(temporary, target, original, replace)", "fs::hard_link(temporary, target)", "fs::remove_file(temporary)", "|_, _| Ok(())"]) assert.ok(wrapper.includes(originalOperation));
  assert.equal(current.slice(0, oldStart), original.slice(0, oldStart));
  const module = '\n#[cfg(test)]\n#[path = "../tests/support/document_copy_faults.rs"]\nmod copy_fault_tests;\n';
  assert.equal(current.slice(end).replace(module, ""), original.slice(oldEnd), "original save/resolve/prepare and original Rust assertions unchanged");
});

function assertCleanupRecovery(block) {
  for (const fragment of ["if let Err(cleanup_error) = cleanup(&temporary)", "if temporary.is_file()", 'failure.code = "recovery_required"', "failure.recovery.push(temporary.to_string_lossy().into_owned())", "cleanup native code"])
    assert.ok(compact(block).includes(compact(fragment)), "retained owned temporary requires explicit recovery: " + fragment);
  assert.doesNotMatch(block, /failure\.native_code\s*=/, "primary operation native code must not be silently replaced by cleanup code");
}
test("static regression: original suppressed cleanup failure lacks recovery, fixed branch names only an actually retained owned temp", () => {
  assert.throws(() => assertCleanupRecovery(oldBody.slice(oldCleanupStart, oldCleanupEnd)), /retained owned temporary requires explicit recovery/);
  assertCleanupRecovery(body.slice(cleanupStart, cleanupEnd));
  assert.ok(body.includes('failure.code == "recovery_required"'));
  assert.ok(body.includes(".recovery = Some((failure.native_code, failure.recovery.clone()))"));
});

test("static original recovery and complete save/copy hook paths stay unchanged outside the explicit read-only header refresh addition", () => {
  assert.equal(read("src-tauri/src/safe_replace.rs"), fixture["src-tauri/src/safe_replace.rs"]);
  const hook = read("src/hooks/useSourceDraft.ts")
    .replace('import { retainHeaderRefresh } from "@/services/headerFileRefresh";\n', "")
    .replace('  const [externalError, setExternalError] = useState<string | null>(null);\n  useEffect(() => {\n    setExternalError(null);\n    return filePath && draft ? retainHeaderRefresh(filePath, setExternalError) : undefined;\n  }, [filePath, draft?.sessionId]);\n', "")
    .replace("error: error ?? externalError,", "error,");
  const oldHook = fixture["src/hooks/useSourceDraft.ts"];
  // Shared parse ownership is exercised by sharedSourceParser/document-canonical
  // regressions. Keep the complete canonical disk loader and all patch/write/
  // history paths byte-identical to the old oracle outside that declared change.
  const between = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end));
  assert.equal(between(hook, "function sourceOperation(", "export function useSourceDraft("),
    between(oldHook, "function sourceOperation(", "export function useSourceDraft("));
  assert.equal(between(hook, "  useEffect(() => {\n    if (!displayPath)", "  useEffect(() => {\n    if (!draft || !dirty)"),
    between(oldHook, "  useEffect(() => {\n    if (!displayPath)", "  useEffect(() => {\n    if (!draft || !dirty)"));
  assert.equal(hook.slice(hook.indexOf("  const onPatch =")), oldHook.slice(oldHook.indexOf("  const onPatch =")));
  const command = read("src-tauri/src/commands/text_cmds.rs");
  const refreshStart = command.indexOf("#[tauri::command]\npub async fn refresh_document_file");
  const refreshEnd = command.indexOf("#[tauri::command]\npub async fn prepare_document_copy", refreshStart);
  assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);
  assert.equal(command.slice(0, refreshStart) + command.slice(refreshEnd), fixture["src-tauri/src/commands/text_cmds.rs"]);
  const ipc = read("src/ipc/text.ts").replace("DocumentFileResponse, DocumentFileRefresh,", "DocumentFileResponse,")
    .replace('export const refreshDocumentFile = async (diskToken: string) =>\n  documentValue(await call<DocumentFileResponse<DocumentFileRefresh>>("refresh_document_file", { diskToken }));\n', "");
  assert.equal(ipc, fixture["src/ipc/text.ts"]);
  const page = "src/views/mtk/isp6s/ImagePane/ParamMapMode.tsx";
  // Type contracts now live in contracts.ts; compare complete emitted runtime,
  // not a rewritten golden or selected UI fragments. The architecture test guards type ownership.
  const runtime = source => ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve,
  } }).outputText;
  assert.equal(runtime(read(page).replace("            title={[err, actionMessage].filter(Boolean).join(\"\\n\") || undefined}\n", "")), runtime(fixture[page]), "only full-message hover is added; type-only extraction cannot change UI layout/text or retry runtime");
  assert.ok(body.indexOf("verify()?;") < body.indexOf("commit(&temporary"));
  assert.ok(body.includes("if error.kind() == std::io::ErrorKind::AlreadyExists"));
  assert.ok(body.includes('"copy committed; extra temporary hard link retained after cleanup failure"'));
  assert.ok(body.includes("if result.is_ok() {\n            self.targets.remove(target_token);"));
});

test("static source/target/release ownership remains lease-scoped, with no new index or automatic artifact deletion", () => {
  const releaseStart = original.indexOf("    pub fn release("), releaseEnd = original.indexOf("    pub fn prepare_copy(", releaseStart);
  assert.ok(current.includes(original.slice(releaseStart, releaseEnd)));
  assert.ok(original.slice(releaseStart, releaseEnd).includes("self.targets.remove(disk_token)"));
  assert.doesNotMatch(original.slice(releaseStart, releaseEnd), /remove_file|remove_dir/);
  assert.ok(body.indexOf('"resolve the prior copy failure before retrying"') < body.indexOf("after_write(&temporary"));
});
