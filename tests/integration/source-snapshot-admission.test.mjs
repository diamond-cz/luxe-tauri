import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
function api(response) {
  const code = ts.transpileModule(readFileSync(new URL("../../src/ipc/cppParser.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} }; let calls = 0;
  new Function("require", "module", "exports", code)(() => ({ call: async () => { calls++; return response; } }), module, module.exports);
  return { ...module.exports, calls: () => calls };
}

test("snapshot admission preserves structured busy, capacity, and immutable source identity", async () => {
  const busy = api({ status: "busy", retry_after_ms: 120 });
  await assert.rejects(busy.parseSourceSnapshot("doc", 1, 2, "source"), error => error.code === "parse_busy" && error.retryAfterMs === 120);
  assert.equal(busy.calls(), 1);
  const large = api({ status: "error", code: "capacity", message: "input too large" });
  await assert.rejects(large.parseSourceSnapshot("doc", 1, 2, "source"), error => error.code === "capacity");
  const value = { document_id: "doc", session_id: 1, revision: 2, handle: "immutable" };
  assert.deepEqual(await api({ status: "ok", value }).parseSourceSnapshot("doc", 1, 2, "source"), value);
});
