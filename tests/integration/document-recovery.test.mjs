import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

function api() {
  const source = readFileSync(new URL("../../src/ipc/text.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} }; let writes = 0;
  new Function("require", "module", "exports", outputText)(id => id === "@/locales/i18n" ? {
    i18n: { t: (key, data) => `${key} ${data.code} ${data.paths}` },
  } : { call: async () => { writes++; return { status: "error", code: "recovery_required", message: "partial native failure", native_code: 1176,
    recovery: ["C:/TEMP/old.bak", "C:/TEMP/new.tmp"] }; } }, module, module.exports);
  return { ...module.exports, writes: () => writes };
}

test("partial replacement error retains native code and both recovery paths without automatic retry", async () => {
  const files = api();
  await assert.rejects(files.saveDocumentFile("AE.cpp", "token", "new"), error => {
    assert.equal(error.code, "recovery_required"); assert.equal(error.nativeCode, 1176);
    assert.deepEqual(error.recovery, ["C:/TEMP/old.bak", "C:/TEMP/new.tmp"]);
    assert.match(error.message, /1176/); assert.match(error.message, /old\.bak/); assert.match(error.message, /new\.tmp/);
    return true;
  });
  assert.equal(files.writes(), 1);
});
