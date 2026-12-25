import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/document-copy-original.json"));
const file = "src-tauri/src/document_files.rs", current = read(file), original = fixture[file];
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

test("static original recovery helper and whole frontend hook/typed commands/runtime stay unchanged", () => {
  for (const path of ["src-tauri/src/safe_replace.rs", "src/hooks/useSourceDraft.ts", "src-tauri/src/commands/text_cmds.rs", "src/ipc/text.ts"]) assert.equal(read(path), fixture[path]);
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
