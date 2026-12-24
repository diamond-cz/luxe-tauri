import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
function ipc(call) {
  const code = ts.transpileModule(readFileSync(new URL("../../src/ipc/text.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => id === "@/locales/i18n" ? { i18n: { t: key => key } } : { call }, module, module.exports);
  return module.exports;
}

test("document IPC keeps disk tokens and structured conflict codes without stringifying the payload", async () => {
  const calls = [];
  const api = ipc(async (command, args) => {
    calls.push([command, args]);
    if (command === "open_document_file") return { status: "ok", value: { text: "中文", canonical_path: "C:/AE.cpp", encoding: "Utf8", newline: "lf", disk_token: "t0" } };
    return { status: "error", code: "conflict", message: "external edit" };
  });
  const file = await api.openDocumentFile("AE.cpp"); assert.equal(file.disk_token, "t0");
  await assert.rejects(api.saveDocumentFile(file.canonical_path, file.disk_token, "new"), error => error.code === "conflict");
  assert.deepEqual(calls[1], ["save_document_file", { path: "C:/AE.cpp", expectedDiskToken: "t0", contents: "new" }]);
});

test("identity IPC resolves without opening or leasing a baseline and preserves structured failures", async () => {
  const calls = [];
  const api = ipc(async (command, args) => {
    calls.push([command, args]);
    return args.path === "missing" ? { status: "error", code: "io", message: "missing source", native_code: 2 }
      : { status: "ok", value: { canonical_path: "C:/source.cpp" } };
  });
  assert.deepEqual(await api.resolveDocumentFile("./source.cpp"), { canonical_path: "C:/source.cpp" });
  await assert.rejects(api.resolveDocumentFile("missing"), error => error.code === "io" && error.nativeCode === 2);
  assert.deepEqual(calls, [["resolve_document_file", { path: "./source.cpp" }], ["resolve_document_file", { path: "missing" }]]);
  const commands = readFileSync(new URL("../../src-tauri/src/commands/text_cmds.rs", import.meta.url), "utf8");
  const host = readFileSync(new URL("../../src-tauri/src/lib.rs", import.meta.url), "utf8");
  assert.ok(commands.includes("pub async fn resolve_document_file(path: String) -> DocumentResponse<DocumentIdentity>"));
  assert.ok(host.includes("commands::text_cmds::resolve_document_file,"));
});

test("write queue rejects excess retained source bytes before starting work", async () => {
  const { queueDocumentWrite } = await loadPureTsModule(new URL("../../src/features/source/documentWrites.ts", import.meta.url));
  let called = false;
  await assert.rejects(queueDocumentWrite("huge", async () => { called = true; }, 64 * 1024 * 1024 + 1), error => error.code === "capacity");
  assert.equal(called, false);
});

test("write queue is per source, releases settled work and recovers after a rejection", async () => {
  const { queueDocumentWrite } = await loadPureTsModule(new URL("../../src/features/source/documentWrites.ts", import.meta.url));
  const order = []; let release;
  const first = queueDocumentWrite("queue-A", () => new Promise(resolve => { order.push("first"); release = resolve; }));
  const second = queueDocumentWrite("queue-A", async () => { order.push("second"); throw new Error("conflict"); });
  const third = queueDocumentWrite("queue-A", async () => { order.push("third"); return 3; });
  await queueDocumentWrite("queue-B", async () => { order.push("other-source"); });
  assert.deepEqual(order, ["first", "other-source"]);
  const rejected = assert.rejects(second, /conflict/);
  release(); await first; await rejected; assert.equal(await third, 3);
  assert.deepEqual(order, ["first", "other-source", "second", "third"]);
});
