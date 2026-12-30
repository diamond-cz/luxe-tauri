import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
const require = createRequire(import.meta.url);
const parserQueue = await loadPureTsModule(new URL("../../src/features/source/latestSourceParser.ts", import.meta.url));
const patches = await loadPureTsModule(new URL("../../src/features/source/sourcePatches.ts", import.meta.url));
const inputs = await loadPureTsModule(new URL("../../src/features/source/inputBuffers.ts", import.meta.url));
const domain = await loadPureTsModule(new URL("../../src/features/source/documentSession.ts", import.meta.url));
function load(path, overrides) {
  if (path.endsWith("/useSourceDraft.ts")) return tsModuleRuntime(overrides, {
    setTimeout: overrides.setTimeout ?? setTimeout, clearTimeout: overrides.clearTimeout ?? clearTimeout,
  })(new URL(path, import.meta.url).href);
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => overrides[id] ?? require(id), module, module.exports);
  return module.exports;
}
const tick = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };
function scenario() {
  const stores = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const pending = [], released = [];
  let lease = 0;
  function reader() {
    const values = [], refs = [], effects = [];
    let stateIndex, refIndex, effectIndex;
    const react = {
      useState(initial) { const i = stateIndex++; if (!(i in values)) values[i] = initial;
        return [values[i], value => { values[i] = typeof value === "function" ? value(values[i]) : value; }]; },
      useRef(initial) { return refs[refIndex++] ??= { current: initial }; },
      useCallback: fn => fn,
      useEffect(fn, deps) { const i = effectIndex++, previous = effects[i];
        if (!previous || deps.some((d, j) => d !== previous.deps[j])) {
          previous?.cleanup?.(); effects[i] = { deps, fn };
        }
      },
    };
    const read = () => new Promise((resolve, reject) => { resolve.reject = reject; pending.push(resolve); });
    const hook = load("../../src/hooks/useSourceDraft.ts", {
      react,
      "@/features/source/inputBuffers": inputs,
      "@/features/source/latestSourceParser": parserQueue,
    "@/features/source/sourcePatches": patches,
    "@/features/source/documentSession": domain,
      "@/features/source/documentWrites": { queueDocumentWrite: (_path, write) => write() },
      "@/stores/documentStore": { ...stores, useDocumentStore: Object.assign(selector => selector(stores.useDocumentStore.getState()), { getState: stores.useDocumentStore.getState }) },
      "@/ipc/cppParser": { cppClearCache: async () => {} },
      "@/ipc/text": {
        readTextFile: read,
        releaseDocumentFile: async token => { released.push(token); },
        resolveDocumentFile: async path => ({ canonical_path: path }),
        openDocumentFile: async path => { const disk_token = `lease-${++lease}`; return { text: await read(), canonical_path: path, disk_token, encoding: "Utf8", newline: "lf" }; },
        writeTempTextFile: async () => "TEMP/draft.cpp", writeTextFile: async () => {},
      },
    }).useSourceDraft;
    return {
      render(revision = 1, path = "shared.cpp") { stateIndex = refIndex = effectIndex = 0; const result = hook(path, revision);
        for (const e of effects) if (e.fn) { const fn = e.fn; delete e.fn; e.cleanup = fn(); }
        return result;
      },
      unmount() { effects.forEach(e => e.cleanup?.()); effects.length = 0; },
    };
  }
  return { reader, pending, released, store: stores.useDocumentStore, counts: stores.documentSessionResourceCounts, retain: stores.retainDocument };
}

test("surviving real hook reader still publishes when its newer peer unmounts", async () => {
  const s = scenario(), a = s.reader(), b = s.reader();
  a.render(); b.render(); await tick(); b.unmount();
  assert.equal(s.pending.length, 1, "same identity joins one actual read");
  s.pending[0]("survivor"); await tick();
  for (let i = 0; i < 5; i++) assert.equal(a.render().draft?.text, "survivor");
  assert.equal(a.render().error, null);
  a.unmount();
});

test("three short-lived readers cannot starve a stable reader and remount can read afresh", async () => {
  const s = scenario(), stable = s.reader(); stable.render(); await tick();
  for (let i = 0; i < 3; i++) { const short = s.reader(); short.render(); short.unmount(); }
  s.pending[0]("stable"); await tick();
  assert.equal(s.pending.length, 1);
  assert.equal(stable.render().draft?.text, "stable"); stable.unmount();
  const remount = s.reader(); remount.render(2); await tick(); s.pending[1]("fresh"); await tick();
  assert.equal(remount.render(2).draft?.text, "fresh"); remount.unmount();
});

test("last reader without a request releases the departed reader's current lease", async () => {
  const s = scenario(); s.store.getState().open("shared.cpp", "clean", 1);
  const a = s.reader(), b = s.reader(); a.render(1); b.render(2); await tick();
  assert.equal(s.pending.length, 1); b.unmount();
  s.pending[0]("unused reply"); await tick();
  assert.equal(s.counts().loads, 0); // Completed requests do not retain the captured session.
  a.unmount(); assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
  const c = s.reader(); c.render(3); await tick(); s.pending[1]("fresh"); await tick();
  assert.equal(c.render(3).draft.text, "fresh"); c.unmount();
});

test("last reader releases a different-baseline lease and old finally cannot delete a fresh request", async () => {
  const s = scenario(); s.store.getState().open("shared.cpp", "base1", 1);
  const a = s.reader(); a.render(2); await tick();
  s.store.getState().open("shared.cpp", "base2", 3);
  const b = s.reader(); b.render(4); await tick(); b.unmount(); a.unmount();
  assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
  const c = s.reader(); c.render(5); await tick();
  s.pending[0]("old1"); s.pending[1]("old2"); await tick();
  assert.equal(s.counts().loads, 1);
  s.pending[2]("fresh"); await tick(); assert.equal(c.render(5).draft.text, "fresh");
  c.unmount(); assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
});

test("64 released paths leave no reader or load references after clean-session eviction", async () => {
  const s = scenario();
  for (let i = 0; i < 64; i++) {
    const path = `source-${i}.cpp`;
    s.store.getState().open(path, `text-${i}`, 1);
    const a = s.reader(), b = s.reader(); a.render(1, path); b.render(2, path); await tick();
    b.unmount(); s.pending[i]("unused"); await tick(); a.unmount();
    assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
  }
  assert.equal(Object.keys(s.store.getState().sessions).length, 16);
});

test("shared readers adopt one file lease and a canceled generation cannot release that token", async () => {
  const s = scenario(), a = s.reader(), b = s.reader();
  a.render(); b.render(); await tick();
  assert.equal(s.pending.length, 1);
  s.pending[0]("winner"); await tick();
  assert.equal(s.store.getState().sessions["shared.cpp"].baseline.disk_token, "lease-1");
  assert.deepEqual(s.released, []);
  a.unmount(); b.unmount();
  const c = s.reader(); c.render(2); await tick(); c.unmount(); s.pending[1]("canceled"); await tick();
  assert.deepEqual(s.released, ["lease-2"]);
});

test("request failure settles its lease and retry owns a fresh generation", async () => {
  const s = scenario(), a = s.reader(); a.render(); await tick();
  s.pending[0].reject(new Error("read failed")); await tick();
  assert.equal(s.counts().loads, 0); assert.match(a.render().error, /read failed/);
  a.render(2); await tick(); s.pending[1]("recovered"); await tick();
  assert.equal(a.render(2).draft.text, "recovered");
  a.unmount(); assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
});

test("release is idempotent and cannot remove another reader's registration", () => {
  const s = scenario(), releaseA = s.retain("shared.cpp");
  releaseA(); const releaseB = s.retain("shared.cpp"); releaseA();
  assert.equal(s.counts().readers, 1); releaseB();
  assert.deepEqual(s.counts(), { readers: 0, loads: 0 });
});

test("no-op edit permits reload but actual session replacement rejects old publication", () => {
  const s = scenario(), state = () => s.store.getState();
  state().open("shared.cpp", "before", 1);
  const ticket = state().beginLoad("shared.cpp");
  state().edit("shared.cpp", "before", state().sessions["shared.cpp"].draft.version);
  state().completeLoad("shared.cpp", "after", 2, ticket);
  assert.equal(state().sessions["shared.cpp"].draft.text, "after");
  const old = state().beginLoad("shared.cpp");
  state().open("shared.cpp", "replacement", 3);
  const current = state().sessions["shared.cpp"];
  state().completeLoad("shared.cpp", "old", 4, old);
  assert.equal(state().sessions["shared.cpp"], current);
});
