import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { loadSourceInputRuntime } from "../helpers/source-input-runtime.mjs";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
const require = createRequire(import.meta.url);
const writeQueue = await loadPureTsModule(new URL("../../src/features/source/documentWrites.ts", import.meta.url));
const parserQueue = await loadPureTsModule(new URL("../../src/features/source/latestSourceParser.ts", import.meta.url));
const patches = await loadPureTsModule(new URL("../../src/features/source/sourcePatches.ts", import.meta.url));
const domain = await loadPureTsModule(new URL("../../src/features/source/documentSession.ts", import.meta.url));
function load(path, overrides) {
  if (path.endsWith("/useSourceDraft.ts")) return tsModuleRuntime(overrides, {
    setTimeout: overrides.setTimeout ?? setTimeout, clearTimeout: overrides.clearTimeout ?? clearTimeout,
  })(new URL(path, import.meta.url).href);
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", "setTimeout", "clearTimeout", code)(id => overrides[id] ?? require(id), module, module.exports,
    overrides.setTimeout ?? setTimeout, overrides.clearTimeout ?? clearTimeout);
  return module.exports;
}
const tick = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };

function setup(options = {}) {
  const stores = options.stores ?? load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const values = [], refs = [], effects = [];
  let cursor = 0, ref = 0, effect = 0;
  const react = {
    useState(initial) { const i = cursor++; if (!(i in values)) values[i] = initial;
      return [values[i], next => { values[i] = typeof next === "function" ? next(values[i]) : next; }]; },
    useRef(initial) { const i = ref++; return refs[i] ??= { current: initial }; },
    useCallback: fn => fn,
    useEffect(fn, deps) { const i = effect++, previous = effects[i];
      if (!previous || deps.some((value, j) => value !== previous.deps[j])) {
        previous?.cleanup?.(); effects[i] = { deps, pending: fn };
      }
    },
  };
  const { input } = loadSourceInputRuntime(react);
  let finishSave, rejectSave;
  const saves = [];
  const released = [], copies = [], parses = [], snapshotReleases = [], prepares = [];
  const timers = new Map(); let timerId = 0;
  let reads = 0;
  const hook = load("../../src/hooks/useSourceDraft.ts", {
    react,
    "@/features/source/documentWrites": writeQueue,
    "@/features/source/inputBuffers": input,
    "@/features/source/latestSourceParser": parserQueue,
    "@/features/source/sourcePatches": patches,
    "@/features/source/documentSession": domain,
    "@/stores/documentStore": { ...stores, useDocumentStore: Object.assign(selector => selector(stores.useDocumentStore.getState()), { getState: stores.useDocumentStore.getState }) },
    setTimeout: fn => { const id = ++timerId; timers.set(id, fn); return id; },
    clearTimeout: id => timers.delete(id),
    "@/ipc/cppParser": {
      cppClearCache: async () => {},
      parseSourceSnapshot: (documentId, sessionId, revision, contents) => new Promise((resolve, reject) => parses.push({ documentId, sessionId, revision, contents, resolve, reject })),
      releaseSourceSnapshot: async handle => { snapshotReleases.push(handle); },
    },
    "@/ipc/text": {
      DocumentFileError: class extends Error { constructor(code) { super(code); this.code = code; } },
      releaseDocumentFile: async (token) => { released.push(token); },
      prepareDocumentCopy: async (path) => {
        prepares.push(path); if (options.prepare) await options.prepare();
        return { canonical_path: path, target_token: "target-copy", exists: false };
      },
      saveDocumentCopy: async (sourceToken, targetToken, contents) => {
        copies.push({ sourceToken, targetToken, contents });
        if (options.copyFailure) throw Object.assign(new Error(options.copyFailure), { code: options.copyFailure });
      },
      resolveDocumentFile: async path => ({ canonical_path: path }),
      openDocumentFile: async (path) => { const index = ++reads; return { canonical_path: path, disk_token: index === 1 ? "opened" : `opened-${index}`, encoding: "Utf8", newline: "crlf",
        text: options.read ? await options.read() : "int x = 1;\r\n" }; },
      writeTempTextFile: async () => "TEMP/draft.cpp",
      saveDocumentFile: (path, token, contents) => new Promise((resolve, reject) => {
        saves.push({ path, token, contents });
        const index = saves.length;
        finishSave = () => resolve({ disk_token: `saved-${index}` }); rejectSave = reject;
      }),
      writeTextFile: async () => {},
    },
  }).useSourceDraft;
  return {
    stores, saves, released, copies, parses, snapshotReleases, input, prepares,
    runTimers() { const queued = [...timers.values()]; timers.clear(); queued.forEach(fn => fn()); },
    render(path = "AE.cpp", revision = 1) { cursor = ref = effect = 0; const result = hook(path, revision);
      for (const e of effects) if (e.pending) { const fn = e.pending; delete e.pending; e.cleanup = fn(); }
      return result;
    },
    unmount() { effects.forEach(e => e.cleanup?.()); effects.length = 0; values.length = 0; refs.length = 0; },
    finish: () => finishSave(), fail: () => rejectSave(new Error("disk-full")), reads: () => reads,
  };
}

function mountParameter(input) {
  const slots = [], effects = []; let at = 0, dirty = false;
  const react = {
    useState(initial) { const i = at++; if (!(i in slots)) slots[i] = initial;
      return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; dirty = true; }]; },
    useRef(initial) { return slots[at++] ??= { current: initial }; },
    useEffect(fn, deps) { const i = at++, previous = effects[i];
      if (!previous || deps.some((value, j) => !Object.is(value, previous.deps[j]))) {
        previous?.cleanup?.(); effects[i] = { deps, pending: fn };
      }
    },
  };
  const hook = load("../../src/hooks/useSourceInputBuffer.ts", { react, "@/features/source/inputBuffers": input });
  const code = ts.transpileModule(readFileSync(new URL("../../src/views/mtk/isp6s/ImagePane/ParaCheckMode.tsx", import.meta.url), "utf8")
    + "\nexport { ParameterCell };", { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} };
  const imports = { react, "@/hooks/useSourceInputBuffer": hook,
    "@fluentui/react-components": { Button: "button" }, "@fluentui/react-icons": { Save24Regular: "i" },
    "@/ipc/cppParser": {}, "./paraCheckSource": load("../../src/views/mtk/isp6s/ImagePane/paraCheckSource.ts", {}) };
  new Function("require", "module", "exports", code)(id => imports[id] ?? require(id), module, module.exports);
  return {
    render(props) { for (let turn = 0; turn < 10; turn++) {
      at = 0; dirty = false; const tree = module.exports.ParameterCell(props);
      effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
      if (!dirty) return tree.props;
    } throw Error("Parameter did not settle"); },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}

test("full Parameter module right-click cannot reauthorize stale input, save wrong text, or report an ACK", async () => {
  const app = setup(); app.render(); await tick(); let view = app.render(), jumps = 0;
  const ui = mountParameter(app.input);
  const props = (value, source) => ({ value, editable: true, imageValue: value, sourceName: "AE", label: "fixture",
    onPendingEdit() {}, onSourceJump() { jumps++; }, onCommit: text => source.onPatch({ sessionId: source.draft.sessionId,
      revision: source.draft.version, patches: [{ startUtf8: 8, endUtf8: 9, expectedText: source.draft.text.slice(8, 9), text }] }) });
  try {
    let projection = props("1", view), input = ui.render(projection);
    input.onChange({ target: { value: "3" } }); ui.render(projection);
    assert.equal(view.onTextChange("int x = 4;\n"), true); view = app.render(); projection = props("4", view);
    input = ui.render(projection); assert.equal(input.value, "3");
    input.onContextMenu({ preventDefault() {}, stopPropagation() {} }); await tick();
    assert.equal(app.render().draft.text, "int x = 4;\n"); assert.equal(jumps, 0);
    await assert.rejects(app.render().onSave(), /input_pending/); assert.equal(app.saves.length, 0);
    input = ui.render(projection); input.onKeyDown({ key: "Escape", nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur: () => input.onBlur() } });
    await tick(); assert.equal(ui.render(projection).value, "4");
    const saving = app.render().onSave(); await tick(); assert.equal(app.saves[0].contents, "int x = 4;\r\n");
    app.finish(); await saving; assert.equal(app.render().dirty, false);
    assert.equal(app.render().undoHistoryRef.current.length, 1);
  } finally { ui.unmount(); app.unmount(); }
});

test("save snapshot capture revalidates input epoch after flush, before save or Save As prepare", async () => {
  for (const mode of ["save", "saveAs"]) for (const kind of ["composition", "changed-back-to-settled"]) {
    const app = setup(); app.render(); await tick(); let view = app.render();
    view.onTextChange("accepted dirty"); view = app.render();
    const before = app.stores.useDocumentStore.getState().sessions["AE.cpp"];
    let pending = true;
    const buffer = app.input.createSourceInputBuffer(() => ({ value: () => "new input", pending: () => pending, commit: () => false }));
    try {
      const saving = mode === "save" ? view.onSave() : view.onSaveAs("TEMP/copy.cpp");
      queueMicrotask(() => {
        buffer.compositionStart();
        if (kind === "changed-back-to-settled") { pending = false; buffer.reset(); }
      });
      await assert.rejects(saving, /input_pending/);
      assert.equal(app.saves.length, 0); assert.equal(app.prepares.length, 0); assert.equal(app.copies.length, 0);
      assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"], before);
    } finally { buffer.dispose(); app.unmount(); }
  }
});

test("a registered edit after save IPC starts remains dirty without invalidating the in-flight save ACK", async () => {
  const app = setup(); app.render(); await tick(); let view = app.render();
  view.onTextChange("R"); view = app.render(); const saving = view.onSave(); await tick();
  assert.equal(app.saves[0].contents, "R");
  let local = "R+1";
  const buffer = app.input.createSourceInputBuffer(() => ({ value: () => local,
    pending: () => local !== app.render().draft.text, commit: () => view.onTextChange(local) }));
  try {
    buffer.changed(); assert.equal(await buffer.flush(), true);
    app.finish(); await saving; view = app.render();
    assert.equal(view.draft.savedText, "R"); assert.equal(view.draft.text, "R+1"); assert.equal(view.dirty, true);
  } finally { buffer.dispose(); app.unmount(); }
});

test("new input while Save As prepares its target prevents copy IPC and releases only that target lease", async () => {
  let release; const app = setup({ prepare: () => new Promise(resolve => { release = resolve; }) });
  app.render(); await tick(); const view = app.render();
  const before = app.stores.useDocumentStore.getState().sessions["AE.cpp"];
  const buffer = app.input.createSourceInputBuffer(() => ({ value: () => "new composition", pending: () => true, commit: () => false }));
  try {
    const saving = view.onSaveAs("TEMP/copy.cpp"); await tick(); assert.equal(app.prepares.length, 1);
    buffer.compositionStart(); release(); await assert.rejects(saving, /input_pending/);
    assert.equal(app.copies.length, 0); assert.ok(app.released.includes("target-copy"));
    assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"], before);
  } finally { buffer.dispose(); app.unmount(); }
});

test("real hook capacity refusal retains unaccepted control text and the entire previous draft/history", async () => {
  const factory = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const stores = factory.createDocumentStore({ textBytes: 16, singleTextBytes: 8 });
  const app = setup({ stores, read: async () => "a" }); app.render(); await tick(); const view = app.render();
  const before = stores.useDocumentStore.getState().sessions["AE.cpp"];
  let local = "12345";
  const buffer = app.input.createSourceInputBuffer(() => ({ value: () => local, pending: () => local !== app.render().draft.text, commit: () => view.onTextChange(local) }));
  try {
    buffer.changed(); assert.equal(await buffer.flush(), false);
    assert.equal(app.render().error, "capacity"); assert.equal(local, "12345");
    assert.equal(stores.useDocumentStore.getState().sessions["AE.cpp"], before);
    await assert.rejects(view.onSave(), /input_pending/); assert.equal(app.saves.length, 0);
  } finally { buffer.dispose(); app.unmount(); }
  assert.equal(stores.documentTextUsage().reservations, 0);
});

test("real rejected open releases its file/load leases and never evicts protected state", async () => {
  const factory = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const stores = factory.createDocumentStore({ textBytes: 16, singleTextBytes: 8 });
  const app = setup({ stores, read: async () => "12345" }); app.render(); await tick();
  assert.equal(app.render().draft, null); assert.equal(app.render().error, "capacity");
  assert.deepEqual(app.released, ["opened"]); app.unmount();
  assert.equal(stores.documentTextUsage().reservations, 0);
});

test("real canceled parse holds its logical snapshot lease until invoke settles and then releases its handle", async () => {
  const factory = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const stores = factory.createDocumentStore({ sessions: 1 });
  const app = setup({ stores, read: async () => "a" }); app.render(); await tick(); let view = app.render();
  view.onTextChange("b"); view = app.render(); app.runTimers(); const parse = app.parses[0];
  stores.useDocumentStore.getState().saved("AE.cpp", view.draft); app.unmount();
  assert.equal(stores.documentTextUsage().reservations, 1);
  assert.throws(() => stores.useDocumentStore.getState().open("other.cpp", "c", 1), /session-limit/);
  parse.resolve({ document_id: parse.documentId, session_id: parse.sessionId, revision: parse.revision, handle: "cancelled-budget-handle" });
  await tick(); assert.equal(stores.documentTextUsage().reservations, 0);
  assert.ok(app.snapshotReleases.includes("cancelled-budget-handle"));
  stores.useDocumentStore.getState().open("other.cpp", "c", 1); assert.ok(app.released.includes("opened"));
});

test("real queued save pins its snapshot after unmount and releases the lease on acknowledged completion", async () => {
  const factory = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
  const stores = factory.createDocumentStore({ sessions: 1 });
  const app = setup({ stores, read: async () => "a" }); app.render(); await tick(); let view = app.render();
  view.onTextChange("b"); view = app.render(); const saving = view.onSave(); await tick(); app.unmount();
  assert.equal(stores.documentTextUsage().reservations, 1);
  assert.throws(() => stores.useDocumentStore.getState().open("other.cpp", "c", 1), /session-limit/);
  app.finish(); await saving; assert.equal(stores.documentTextUsage().reservations, 0);
  stores.useDocumentStore.getState().open("other.cpp", "c", 1); assert.ok(app.released.includes("saved-1"));
});

test("real Save As preparation failure and post-prepare input rejection release their text reservations", async () => {
  for (const failure of ["prepare", "input"]) {
    const factory = load("../../src/stores/documentStore.ts", { "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches });
    const stores = factory.createDocumentStore(); let finish, fail;
    const app = setup({ stores, read: async () => "a", prepare: () => new Promise((resolve, reject) => { finish = resolve; fail = reject; }) });
    app.render(); await tick(); const view = app.render();
    const buffer = app.input.createSourceInputBuffer(() => ({ value: () => "pending", pending: () => true, commit: () => false }));
    try {
      const saving = view.onSaveAs("TEMP/copy.cpp"); void saving.catch(() => {}); await tick();
      assert.equal(stores.documentTextUsage().reservations, 1);
      if (failure === "prepare") fail(new Error("prepare-refused"));
      else { buffer.compositionStart(); finish(); }
      await assert.rejects(saving, failure === "prepare" ? /prepare-refused/ : /input_pending/);
      assert.equal(stores.documentTextUsage().reservations, 0); assert.equal(app.copies.length, 0);
      assert.equal(app.released.includes("target-copy"), failure === "input");
      assert.equal(app.render().draft.text, "a");
    } finally { buffer.dispose(); app.unmount(); }
  }
});

test("real source hook and field editor share one session across route/file/remount and reimport", async () => {
  const app = setup();
  app.render(); await tick();
  let view = app.render();
  const fields = await loadPureTsModule(new URL("../../src/views/mtk/isp6s/ImagePane/paraCheckSource.ts", import.meta.url));
  const original = view.draft.text;
  const edited = fields.replaceParaCheckField(original, original,
    { path: "[0].0", value: "1", line: 1, column_start: 8, column_end: 9 }, "2");
  assert.ok(edited);
  view.onTextChange(edited);
  app.unmount();
  app.render("Tone.cpp"); await tick();
  app.unmount();
  app.render(); await tick(); view = app.render();
  assert.equal(view.draft.text, edited);
  assert.equal(view.undoHistoryRef.current.length, 1);
  view.onUndo(); view = app.render(); assert.equal(view.dirty, false);
  view.onRedo(); app.render("AE.cpp", 2); await tick();
  view = app.render("AE.cpp", 2); assert.equal(view.draft.text, edited);
  app.unmount();
});

test("real save hook preserves newer edits and leaves failed writes dirty", async () => {
  const app = setup(); app.render(); await tick();
  let view = app.render(); view.onTextChange("R"); view = app.render();
  const pending = view.onSave(); await tick(); view.onTextChange("R+1"); await tick(); app.finish(); await pending;
  view = app.render(); assert.equal(view.draft.text, "R+1"); assert.equal(view.draft.savedText, "R"); assert.equal(view.dirty, true);
  const failed = view.onSave(); await tick(); app.fail(); await assert.rejects(failed, /disk-full/);
  assert.equal(app.render().dirty, true);
  app.unmount();
});

test("actual hook edits and saves leading FEFF source without shifting the numeric token", async () => {
  const app = setup({ read: async () => "\uFEFFint x = 1;\r\n" }); app.render(); await tick();
  let view = app.render(); view.onTextChange("\uFEFFint x = 2;\n"); view = app.render();
  assert.equal(view.draft.text, "\uFEFFint x = 2;\n");
  const saved = view.onSave(); await tick();
  assert.equal(app.saves[0].contents, "\uFEFFint x = 2;\r\n");
  app.finish(); await saved;
  view = app.render(); assert.equal(view.dirty, false); assert.equal(view.draft.savedText, "\uFEFFint x = 2;\n");
  app.unmount();
});

test("actual editor binding applies a UTF-8 field transaction and rejects stale projection", async () => {
  const app = setup(); app.render(); await tick(); let view = app.render();
  const original = view.draft.text;
  const field = original.indexOf("1");
  const transaction = { sessionId: view.draft.sessionId, revision: view.draft.version,
    patches: [{ startUtf8: new TextEncoder().encode(original.slice(0, field)).length,
      endUtf8: new TextEncoder().encode(original.slice(0, field + 1)).length, expectedText: "1", text: "42" }] };
  assert.equal(view.onPatch(transaction), true);
  const accepted = app.stores.useDocumentStore.getState().sessions["AE.cpp"];
  assert.equal(accepted.draft.text, original.replace("1", "42")); assert.equal(accepted.past.length, 1);
  assert.equal(view.onPatch(transaction), false);
  assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"], accepted);
  app.render().onUndo(); assert.equal(app.render().draft.text, original); app.unmount();
});

test("dirty parsing uses a versioned memory snapshot, coalesces typing, and releases obsolete results", async () => {
  const app = setup(); app.render(); await tick(); let view = app.render();
  view.onTextChange("draft R1"); view = app.render();
  view.onTextChange("draft R2"); app.render(); app.runTimers();
  assert.equal(app.parses.length, 1); const first = app.parses[0];
  assert.equal(first.contents, "draft R2");
  view = app.render(); view.onTextChange("draft R3"); app.render();
  first.resolve({ document_id: first.documentId, session_id: first.sessionId, revision: first.revision, handle: "memory-old" });
  await tick(); assert.ok(app.snapshotReleases.includes("memory-old"));
  app.runTimers(); const next = app.parses[1];
  next.resolve({ document_id: next.documentId, session_id: next.sessionId, revision: next.revision, handle: "memory-current" });
  await tick(); view = app.render(); assert.equal(view.resolvePath, "memory-current"); assert.equal(view.tempReady, true);
  app.unmount(); assert.ok(app.snapshotReleases.includes("memory-current"));
});

test("parse failure preserves dirty text and a later revision can recover", async () => {
  const app = setup(); app.render(); await tick(); let view = app.render();
  view.onTextChange("incomplete"); app.render(); app.runTimers(); app.parses[0].reject(new Error("parse failed")); await tick();
  view = app.render(); assert.equal(view.draft.text, "incomplete"); assert.equal(view.dirty, true); assert.equal(view.tempReady, false);
  view.onTextChange("valid"); app.render(); app.runTimers(); const next = app.parses[1];
  next.resolve({ document_id: next.documentId, session_id: next.sessionId, revision: next.revision, handle: "recovered" });
  await tick(); assert.equal(app.render().resolvePath, "recovered"); app.unmount();
});

test("Save As uses the checked copy service and leaves source identity, undo and dirty unchanged", async () => {
  const app = setup(); app.render(); await tick();
  let view = app.render(); view.onTextChange("copy draft"); view = app.render();
  const original = app.stores.useDocumentStore.getState().sessions["AE.cpp"];
  await view.onSaveAs("C:/copy.cpp");
  assert.deepEqual(app.copies, [{ sourceToken: "opened", targetToken: "target-copy", contents: "copy draft" }]);
  assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"], original);
  assert.ok(view.dirty); assert.ok(app.released.includes("target-copy"));
  app.unmount();
});

test("Save As conflict releases target lease without retargeting or cleaning the source", async () => {
  const app = setup({ copyFailure: "conflict" }); app.render(); await tick();
  let view = app.render(); view.onTextChange("dirty source"); view = app.render();
  const original = app.stores.useDocumentStore.getState().sessions["AE.cpp"];
  await assert.rejects(view.onSaveAs("C:/copy.cpp"), /conflict/);
  assert.deepEqual(app.released, ["target-copy"]);
  assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"], original);
  assert.ok(app.render().dirty); app.unmount();
});

test("canceled opens release their own lease and successful reload releases only the previous baseline", async () => {
  let resolve;
  const app = setup({ read: () => new Promise(done => { resolve = done; }) });
  app.render(); await tick(); app.unmount(); resolve("canceled"); await tick();
  assert.deepEqual(app.released, ["opened"]);
  app.render(); await tick(); resolve("accepted"); await tick();
  assert.equal(app.render().draft.text, "accepted");
  assert.equal(app.released.includes("opened-2"), false);
  app.render("AE.cpp", 2); await tick(); resolve("fresh"); await tick();
  assert.ok(app.released.includes("opened-2"));
  assert.equal(app.released.includes("opened-3"), false);
  app.unmount();
});

test("a rejected session admission releases its file baseline and leaves protected sessions intact", async () => {
  const app = setup(), state = () => app.stores.useDocumentStore.getState();
  for (let i = 0; i < 16; i++) { state().open(`dirty-${i}.cpp`, "a", 1); state().edit(`dirty-${i}.cpp`, "b", 0); }
  app.render("overflow.cpp"); await tick();
  assert.deepEqual(app.released, ["opened"]);
  assert.equal(Object.keys(state().sessions).length, 16);
  assert.equal(state().sessions["overflow.cpp"], undefined);
  assert.equal(app.render("overflow.cpp").error, "capacity"); app.unmount();
});

test("a field callback from an old rendered projection cannot replace newer text", async () => {
  const app = setup(); app.render(); await tick();
  const old = app.render();
  old.onTextChange("accepted");
  old.onTextChange("obsolete full source");
  assert.equal(app.stores.useDocumentStore.getState().sessions["AE.cpp"].draft.text, "accepted");
  assert.equal(app.render().error, "stale_projection");
  app.unmount();
});

test("consecutive saves are serialized and the second uses the acknowledged token", async () => {
  const app = setup(); app.render(); await tick();
  let view = app.render(); view.onTextChange("first"); view = app.render();
  const first = view.onSave();
  view.onTextChange("second"); view = app.render(); const second = view.onSave();
  await tick(); assert.equal(app.saves.length, 1); assert.equal(app.saves[0].token, "opened");
  app.finish(); await first; await tick();
  assert.equal(app.saves.length, 2); assert.equal(app.saves[1].token, "saved-1");
  assert.equal(app.saves[1].contents, "second");
  app.finish(); await second;
  assert.equal(app.render().dirty, false);
  app.unmount();
});

test("session capacity never evicts dirty or mounted documents and releases clean unmounted entries", () => {
  const app = setup(); const store = app.stores.useDocumentStore;
  for (let i = 0; i < 16; i++) store.getState().open(`${i}.cpp`, "a", 1);
  const release = app.stores.retainDocument("0.cpp");
  store.getState().edit("1.cpp", "dirty", 0);
  store.getState().open("new.cpp", "b", 1);
  assert.ok(store.getState().sessions["0.cpp"]);
  assert.equal(store.getState().sessions["1.cpp"].draft.text, "dirty");
  assert.equal(store.getState().sessions["2.cpp"], undefined);
  release();
  for (const [path, session] of Object.entries(store.getState().sessions))
    store.getState().edit(path, "all dirty", session.draft.version);
  assert.throws(() => store.getState().open("overflow.cpp", "x", 1), /session-limit/);
  assert.equal(Object.keys(store.getState().sessions).length, 16);
});

test("field patch uses decoded UTF-8 columns with Chinese and surrogate pairs and refuses mismatches", async () => {
  const fields = await loadPureTsModule(new URL("../../src/views/mtk/isp6s/ImagePane/paraCheckSource.ts", import.meta.url));
  const text = "/* 中文😀 */ int x = 1;\n";
  const start = text.indexOf("1");
  const column = new TextEncoder().encode(text.slice(0, start)).length;
  const field = { value: "1", line: 1, column_start: column, column_end: column + 1 };
  assert.equal(fields.replaceParaCheckField(text, text, field, "2"), text.replace("1", "2"));
  assert.equal(fields.replaceParaCheckField(text, text.replace("1", "name"), field, "2"), null);
});

test("two real hook consumers reject an older disk read after the newer reader edits and saves clean", async () => {
  let completeOld;
  const older = setup({ read: () => new Promise(resolve => { completeOld = resolve; }) });
  const newer = setup({ stores: older.stores, read: async () => "int x = 2;\n" });
  older.render("shared.cpp", 900); // Consumer-local revisions are deliberately incomparable.
  await tick(); older.unmount(); // Last-reader departure revokes the old shared ticket, not its in-flight lease.
  newer.render("shared.cpp", 1); await tick();
  let view = newer.render("shared.cpp", 1);
  view.onTextChange("int x = 3;\n"); view = newer.render("shared.cpp", 1);
  const save = view.onSave(); await tick(); newer.finish(); await save;
  const before = older.stores.useDocumentStore.getState().sessions["shared.cpp"];
  assert.equal(before.draft.savedText, "int x = 3;\n");
  assert.equal(domain.sourceDraftDirty(before.draft), false);
  completeOld("int x = 1;\n"); await tick();
  assert.equal(older.stores.useDocumentStore.getState().sessions["shared.cpp"], before);
  assert.equal(before.past.length, 1);
  older.unmount(); newer.unmount();
});

test("a read cannot replace a session advanced through edit and undo even when it is clean again", async () => {
  const app = setup(); app.render("A.cpp"); await tick();
  let complete;
  const reader = setup({ stores: app.stores, read: () => new Promise(resolve => { complete = resolve; }) });
  reader.render("A.cpp", 500); await tick();
  let view = app.render("A.cpp"); view.onTextChange("changed");
  view = app.render("A.cpp"); view.onUndo();
  const before = app.stores.useDocumentStore.getState().sessions["A.cpp"];
  assert.equal(domain.sourceDraftDirty(before.draft), false);
  complete("obsolete disk"); await tick();
  assert.equal(app.stores.useDocumentStore.getState().sessions["A.cpp"], before);
  assert.equal(before.future.length, 1);
  app.unmount(); reader.unmount();
});

test("save and Save As flush real registered input before capturing their text snapshot", async () => {
  const app = setup(); app.render(); await tick();
  let view = app.render(), local = "int x = 22;\n";
  const buffer = app.input.createSourceInputBuffer(() => ({
    value: () => local, pending: () => local !== app.render().draft.text,
    commit: () => view.onTextChange(local),
  }));
  try {
    buffer.changed(); const saving = view.onSave(); await tick();
    assert.equal(app.saves[0].contents, "int x = 22;\r\n"); app.finish(); await saving;
    view = app.render(); assert.equal(view.dirty, false);
    local = "int x = 333;\n"; buffer.changed(); await view.onSaveAs("TEMP/copy.cpp");
    assert.equal(app.copies[0].contents, "int x = 333;\r\n");
    assert.equal(app.render().dirty, true); assert.equal(app.render().undoHistoryRef.current.length, 2);
  } finally { buffer.dispose(); app.unmount(); }
});

test("history and writes refuse unaccepted composition; stale source failure retains local input", async () => {
  const app = setup(); app.render(); await tick();
  let view = app.render(); const original = view.draft.text;
  let local = "int x = 2;\n";
  const staleView = view;
  const buffer = app.input.createSourceInputBuffer(() => ({ value: () => local,
    pending: () => local !== app.render().draft.text, commit: () => staleView.onTextChange(local) }));
  try {
    buffer.compositionStart(); buffer.changed();
    view.onUndo(); view.onRedo(); view.onRestore();
    assert.equal(app.render().draft.text, original);
    await assert.rejects(view.onSave(), /input_pending/);
    await assert.rejects(view.onSaveAs("TEMP/copy.cpp"), /input_pending/);
    assert.equal(app.saves.length, 0); assert.equal(app.copies.length, 0);
    buffer.compositionEnd(); view.onTextChange("peer edit"); view = app.render();
    await assert.rejects(view.onSave(), /input_pending/);
    assert.equal(local, "int x = 2;\n"); assert.equal(app.render().draft.text, "peer edit");
    assert.equal(app.render().dirty, true); assert.equal(app.render().undoHistoryRef.current.length, 1);
  } finally { buffer.dispose(); app.unmount(); }
});

test("late disk reads cannot populate a view after changing files", async () => {
  const app = setup(); app.render("A.cpp"); app.render("B.cpp"); await tick();
  assert.equal(app.stores.useDocumentStore.getState().sessions["A.cpp"], undefined);
  assert.equal(app.render("B.cpp").draft.filePath, "B.cpp");
  app.unmount();
});
