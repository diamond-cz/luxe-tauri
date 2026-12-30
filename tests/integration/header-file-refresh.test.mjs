import test from "node:test";
import assert from "node:assert/strict";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const path = "D:/project/ae_group_Param_401.h";
const file = (text = "int value = 2;", disk_token = "external", canonical_path = path) => ({ text, disk_token, canonical_path, encoding: "Utf8", newline: "lf" });
function harness() {
  const timers = new Map(), windowListeners = new Map(), documentListeners = new Map(), checks = [], releases = [], notices = [], cacheGates = [];
  let timerId = 0, clearCount = 0, gateCache = false;
  const window = { addEventListener: (name, fn) => windowListeners.set(name, fn), removeEventListener: name => windowListeners.delete(name) };
  const document = { visibilityState: "visible", addEventListener: (name, fn) => documentListeners.set(name, fn), removeEventListener: name => documentListeners.delete(name) };
  const ports = {
    "./client": { call: async (command, args) => {
      if (command === "resolve_document_file") return { status: "ok", value: { canonical_path: args.path } };
      if (command === "open_document_file") return { status: "ok", value: file("int value = 1;", "opened", args.path) };
      if (command === "refresh_document_file") return new Promise(resolve => checks.push({ token: args.diskToken,
        resolve: value => resolve({ status: "ok", value }), reject: () => resolve({ status: "error", code: "io", message: "missing" }) }));
      if (command === "release_document_file") { releases.push(args.diskToken); return; }
      if (command === "cpp_clear_cache") { clearCount++; if (gateCache) return new Promise(resolve => cacheGates.push(resolve)); return; }
      throw Error(`Unexpected command ${command}`);
    } },
    "@/locales/i18n": { i18n: { t: key => key } },
  };
  const load = tsModuleRuntime(ports, { window, document, setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); } });
  const docs = load("src/stores/documentStore.ts"), store = docs.useDocumentStore;
  docs.configureDocumentReleases(token => releases.push(token));
  store.getState().open(path, "int value = 1;", 4, file("int value = 1;", "original"));
  const service = load("src/services/headerFileRefresh.ts");
  const stops = [];
  const retain = (target = path) => { const stop = service.retainHeaderRefresh(target, error => notices.push({ target, error })); stops.push(stop); return stop; };
  return { load, ports, checks, releases, notices, timers, windowListeners, documentListeners, document, store, docs, retain, cacheGates,
    input: load("src/features/source/inputBuffers.ts"), writes: load("src/features/source/documentWrites.ts"),
    get clearCount() { return clearCount; }, set gateCache(value) { gateCache = value; },
    async timer() { const work = [...timers.values()]; timers.clear(); work.forEach(fn => fn()); await tick(); },
    async focus() { windowListeners.get("focus")?.(); await tick(); },
    dispose() { stops.forEach(stop => stop()); } };
}

test("shared canonical header readers use one serial probe, unchanged bytes do not reload, changed bytes refresh all store readers", async () => {
  const h = harness();
  try {
    h.retain(); h.retain(); assert.equal(h.timers.size, 1); assert.equal(h.windowListeners.size, 1);
    const original = h.store.getState().sessions[path];
    await h.timer(); assert.equal(h.checks.length, 1); assert.equal(h.docs.documentTextUsage().reservations, 1);
    await h.focus(); assert.equal(h.checks.length, 1, "focus during an active check cannot start another");
    h.checks[0].resolve(null); await tick(); assert.equal(h.store.getState().sessions[path], original); assert.equal(h.clearCount, 0);
    await h.timer(); h.checks[1].resolve(file()); await tick();
    const changed = h.store.getState().sessions[path];
    assert.equal(changed.draft.text, "int value = 2;"); assert.equal(changed.draft.savedText, changed.draft.text);
    assert.equal(changed.draft.sessionId, original.draft.sessionId); assert.ok(changed.draft.version > original.draft.version);
    assert.ok(changed.draft.loadVersion > original.draft.loadVersion); assert.equal(changed.importRevision, 4);
    assert.deepEqual(changed.past, []); assert.equal(changed.baseline.disk_token, "external");
    assert.deepEqual(h.releases, ["original"]); assert.equal(h.clearCount, 1); assert.equal(h.docs.documentTextUsage().reservations, 0);
    assert.ok(h.notices.every(item => item.error === null));
  } finally { h.dispose(); }
  assert.equal(h.timers.size, 0); assert.equal(h.windowListeners.size, 0); assert.equal(h.documentListeners.size, 0);
});

test("dirty drafts, pending controls, IME and pending saves are never overwritten", async () => {
  const h = harness();
  try {
    h.retain(); const initial = h.store.getState().sessions[path];
    h.store.getState().edit(path, "local", initial.draft.version);
    await h.timer(); assert.equal(h.checks.length, 0);
    h.store.getState().travel(path, "undo");
    let pending = true, composing = false;
    const unregister = h.input.registerSourceInput({ pending: () => pending, composing: () => composing, flush: () => true });
    await h.timer(); assert.equal(h.checks.length, 0);
    pending = false; composing = true; await h.timer(); assert.equal(h.checks.length, 0);
    composing = false; unregister();
    let finish; const save = h.writes.runDocumentOperation(() => new Promise(resolve => { finish = resolve; }));
    await h.timer(); assert.equal(h.checks.length, 0); finish(); await save;
    await h.timer(); assert.equal(h.checks.length, 1);
    const previous = h.store.getState().sessions[path]; h.store.getState().edit(path, "edit during probe", previous.draft.version);
    h.checks[0].resolve(file()); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "edit during probe"); assert.deepEqual(h.releases, ["external"]);
  } finally { h.dispose(); }
});

test("save epochs and late input changes invalidate probes even if the text looks clean again", async () => {
  for (const kind of ["input", "save", "cache-gap"]) {
    const h = harness();
    try {
      h.retain(); await h.timer();
      if (kind === "input") h.input.sourceInputChanged();
      if (kind === "save") await h.writes.runDocumentOperation(async () => {});
      if (kind === "cache-gap") h.gateCache = true;
      h.checks[0].resolve(file()); await tick();
      if (kind === "cache-gap") { h.input.sourceInputChanged(); h.cacheGates[0](); await tick(); }
      assert.equal(h.store.getState().sessions[path].draft.text, "int value = 1;");
      assert.deepEqual(h.releases, ["external"]); assert.equal(h.docs.documentTextUsage().reservations, 0);
    } finally { h.dispose(); }
  }
});

test("last unmount and same-path remount reject a prior reader generation and release its unused baseline", async () => {
  const h = harness();
  try {
    const stop = h.retain(); await h.timer(); stop(); h.retain();
    h.checks[0].resolve(file("old result", "old")); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "int value = 1;"); assert.deepEqual(h.releases, ["old"]);
    await h.timer(); h.checks[1].resolve(file("new result", "new")); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "new result");
  } finally { h.dispose(); }
});

test("hidden pages pause disk work, focus/visibility resume automatically, missing files retry without blanking the draft", async () => {
  const h = harness();
  try {
    h.retain(); h.document.visibilityState = "hidden"; await h.timer(); assert.equal(h.checks.length, 0);
    h.document.visibilityState = "visible"; await h.focus(); assert.equal(h.checks.length, 1);
    h.checks[0].reject(); await tick(); assert.ok(h.notices.at(-1).error); assert.equal(h.store.getState().sessions[path].draft.text, "int value = 1;");
    await h.timer(); h.checks[1].resolve(file("recreated", "recreated")); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "recreated"); assert.equal(h.notices.at(-1).error, null);
  } finally { h.dispose(); }
});

test("wrong canonical targets and capacity failures cannot retarget a session or leak the returned lease", async () => {
  const h = harness();
  try {
    h.retain(); await h.timer(); h.checks[0].resolve(file("wrong", "wrong-token", "D:/other.h")); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "int value = 1;"); assert.deepEqual(h.releases, ["wrong-token"]);
    await h.timer(); h.checks[1].resolve(file("x".repeat(16 * 1024 * 1024 + 1), "oversize")); await tick();
    assert.equal(h.store.getState().sessions[path].draft.text, "int value = 1;"); assert.equal(h.releases.at(-1), "oversize");
  } finally { h.dispose(); }
});

test("real source hook and independent AE bcompare reader update together without tab navigation", async () => {
  const h = harness(), slots = [], effects = [];
  let index = 0;
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { slots[at] = typeof value === "function" ? value(slots[at]) : value; }]; },
    useRef(value) { const at = index++; return slots[at] ??= { current: value }; },
    useCallback: fn => fn, useMemo: fn => fn(),
    useEffect(setup, deps) { const at = index++, old = effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) effects[at] = { deps, pending: setup, cleanup: old?.cleanup }; },
  };
  h.ports.react = react;
  h.ports["@/stores/documentStore"] = { ...h.docs, useDocumentStore: Object.assign(selector => selector(h.store.getState()), { getState: h.store.getState }) };
  h.ports["./ParaCheckMode"] = { ParaCheckMode: "Comparison" };
  const useSourceDraft = h.load("src/hooks/useSourceDraft.ts").useSourceDraft;
  const compare = h.load("src/views/mtk/isp7s/ImagePane/AeParameterCompare.tsx").AeParameterCompare;
  const render = () => {
    index = 0;
    const source = useSourceDraft(path, 4);
    const tree = compare({ filePath: path, importRevision: 4, schema: { Image: {} }, tomlData: {}, onSourceJump() {} });
    for (const effect of effects) if (effect?.pending) { effect.cleanup?.(); const setup = effect.pending; delete effect.pending; effect.cleanup = setup(); }
    return { source, editor: tree.props.children[1].props.children.props.sourceEditor };
  };
  try {
    render(); await tick(); let view = render();
    assert.equal(view.source.draft.text, "int value = 1;"); assert.equal(view.editor.text, view.source.draft.text);
    const version = view.source.chartRevision;
    await h.timer(); h.checks[0].resolve(file("int value = 7;", "fresh")); await tick(); view = render();
    assert.equal(view.source.draft.text, "int value = 7;"); assert.equal(view.editor.text, "int value = 7;");
    assert.equal(view.editor.sessionId, view.source.draft.sessionId); assert.equal(view.editor.revision, view.source.chartRevision);
    assert.ok(view.source.chartRevision > version); assert.equal(view.source.dirty, false);
  } finally { effects.forEach(effect => effect?.cleanup?.()); h.dispose(); }
  assert.equal(h.docs.documentTextUsage().reservations, 0); assert.equal(h.timers.size, 0);
});

test("only mounted headers are monitored, multiple files are checked serially and no completed text cache remains", async () => {
  const h = harness(), second = "D:/project/tone_grouptnc_Param_401.h";
  try {
    h.retain("D:/other.cpp"); assert.equal(h.timers.size, 0);
    h.store.getState().open(second, "tnc", 1, file("tnc", "tnc-token", second));
    h.retain(); h.retain(second); await h.timer(); assert.equal(h.checks.length, 1);
    h.checks[0].resolve(null); await tick(); assert.equal(h.checks.length, 2); assert.equal(h.checks[1].token, "tnc-token");
    h.checks[1].resolve(null); await tick(); assert.equal(h.docs.documentTextUsage().reservations, 0);
  } finally { h.dispose(); }
});
