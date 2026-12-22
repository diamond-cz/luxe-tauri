import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
const require = createRequire(import.meta.url);
const domain = await loadPureTsModule(new URL("../../src/features/source/documentSession.ts", import.meta.url));
function load(path, overrides) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => overrides[id] ?? require(id), module, module.exports);
  return module.exports;
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function scenario() {
  const stores = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain });
  const pending = [];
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
    const read = () => new Promise(resolve => pending.push(resolve));
    const hook = load("../../src/hooks/useSourceDraft.ts", {
      react,
      "@/features/source/documentSession": domain,
      "@/features/source/documentWrites": { queueDocumentWrite: (_path, write) => write() },
      "@/stores/documentStore": { ...stores, useDocumentStore: Object.assign(selector => selector(stores.useDocumentStore.getState()), { getState: stores.useDocumentStore.getState }) },
      "@/ipc/cppParser": { cppClearCache: async () => {} },
      "@/ipc/text": {
        readTextFile: read,
        openDocumentFile: async () => ({ text: await read(), canonical_path: "shared.cpp", disk_token: "disk", encoding: "Utf8", newline: "lf" }),
        writeTempTextFile: async () => "TEMP/draft.cpp", writeTextFile: async () => {},
      },
    }).useSourceDraft;
    return {
      render(revision = 1) { stateIndex = refIndex = effectIndex = 0; const result = hook("shared.cpp", revision);
        for (const e of effects) if (e.fn) { const fn = e.fn; delete e.fn; e.cleanup = fn(); }
        return result;
      },
      unmount() { effects.forEach(e => e.cleanup?.()); effects.length = 0; },
    };
  }
  return { reader, pending, store: stores.useDocumentStore };
}

test("surviving real hook reader still publishes when its newer peer unmounts", async () => {
  const s = scenario(), a = s.reader(), b = s.reader();
  a.render(); b.render(); b.unmount();
  s.pending[0]("survivor"); await tick(); s.pending[1]("departed"); await tick();
  for (let i = 0; i < 5; i++) assert.equal(a.render().draft?.text, "survivor");
  assert.equal(a.render().error, null);
  a.unmount();
});

test("three short-lived readers cannot starve a stable reader and remount can read afresh", async () => {
  const s = scenario(), stable = s.reader(); stable.render();
  for (let i = 0; i < 3; i++) { const short = s.reader(); short.render(); short.unmount(); }
  s.pending[0]("stable"); await tick();
  for (let i = 1; i < 4; i++) s.pending[i]("obsolete");
  await tick(); assert.equal(stable.render().draft?.text, "stable"); stable.unmount();
  const remount = s.reader(); remount.render(2); s.pending[4]("fresh"); await tick();
  assert.equal(remount.render(2).draft?.text, "fresh"); remount.unmount();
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
