import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

// Same scoped hook/JSX scheduling seam as the existing source-control fixtures.
// Real production store, hook, ImagePane JSX, patch/history and input buffer run;
// platform effects and child chart rendering are stubs, not a DOM/profiler.
const base = new URL("../../", import.meta.url);
const tick = async () => { for (let i = 0; i < 32; i++) await Promise.resolve(); };
function scenario() {
  const loadStore = tsModuleRuntime();
  const stores = loadStore("src/stores/documentStore.ts");
  const realStore = stores.useDocumentStore;
  let owner = null, timerId = 0, lease = 0;
  const timers = new Map(), parses = [], releases = [], readers = [];
  const nextSlot = make => { const i = owner.cursor++; return owner.slots[i] ??= make(); };
  const equal = (a, b) => a?.length === b?.length && b.every((x, i) => Object.is(x, a[i]));
  const react = {
    useState(initial) {
      const instance = owner, s = nextSlot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [s.value, value => { const next = typeof value === "function" ? value(s.value) : value;
        if (!Object.is(next, s.value)) { s.value = next; instance.dirty = true; } }];
    },
    useRef(initial) { return nextSlot(() => ({ current: initial })); },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useMemo(fn, deps) { const s = nextSlot(() => ({})); if (!equal(s.deps, deps)) { s.value = fn(); s.deps = deps; } return s.value; },
    useEffect(fn, deps) { const s = nextSlot(() => ({})); if (!equal(s.deps, deps)) { s.deps = deps; s.pending = fn; } },
    useLayoutEffect(fn, deps) { return react.useEffect(fn, deps); },
  };
  function subscribed(selector) {
    const instance = owner, s = nextSlot(() => ({ value: selector(realStore.getState()) }));
    s.selector = selector;
    s.stop ??= realStore.subscribe(state => { const next = s.selector(state); if (!Object.is(next, s.value)) {
      s.value = next; instance.selectorNotifications++; instance.dirty = true;
    } });
    s.value = selector(realStore.getState()); return s.value;
  }
  const ChartMapMode = () => null, ToneChartMapMode = () => null;
  const jsx = (type, props, key) => ({ type, props: props ?? {}, key });
  const load = tsModuleRuntime({
    react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "@/stores/documentStore": { ...stores, useDocumentStore: Object.assign(subscribed, { getState: realStore.getState }) },
    "@/ipc/text": {
      DocumentFileError: class extends Error { constructor(code, message) { super(message || code); this.code = code; } },
      resolveDocumentFile: async path => ({ canonical_path: path === "AE-alias.cpp" ? "AE.cpp" : path }),
      openDocumentFile: async path => ({ canonical_path: path === "AE-alias.cpp" ? "AE.cpp" : path,
        disk_token: `lease-${++lease}`, text: "int value = 1;", encoding: "Utf8", newline: "lf" }),
      releaseDocumentFile: async () => {}, saveDocumentFile: async () => ({ disk_token: `save-${++lease}` }),
    },
    "@/ipc/cppParser": { cppClearCache: async () => {},
      parseSourceSnapshot: (documentId, sessionId, revision, text) => new Promise((resolve, reject) => parses.push({ documentId, sessionId, revision, text, resolve, reject })),
      releaseSourceSnapshot: async handle => { releases.push(handle); },
    },
    "@/stores/isp6sVisualStore": { useIsp6sVisualStore: selector => selector({ visual: { tone_chart_map_tab: "LTM" } }) },
    "@/services/sourceTransitions": { runSourceNavigation: async fn => fn() },
    "@/views/mtk/isp6s/WorkspaceColumns": { WorkspaceHideButton: "hide" },
    "@/components/common/HoverTooltip": { HoverTooltip: "tooltip" },
    "@fluentui/react-components": { Button: "button" },
    "@fluentui/react-icons": { ChartMultiple24Regular: "icon", Code24Regular: "icon", CodeBlock24Regular: "icon" },
    "@tauri-apps/api/window": { getCurrentWindow: () => ({ onDragDropEvent: async () => () => {} }) },
    "../workspaceSession": { rememberSourceScroll() {} },
    "./ChartMapMode": { ChartMapMode }, "./ToneChartMapMode": { ToneChartMapMode }, "./ParamMapMode": { ParamMapMode: "parameter" },
  }, {
    setTimeout: fn => { const id = ++timerId; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id),
    window: { addEventListener() {}, removeEventListener() {}, requestAnimationFrame() {}, cancelAnimationFrame() {} },
  });
  const ImagePane = load("src/views/mtk/isp6s/ImagePane/ImagePane.tsx").ImagePane;
  const input = load("src/features/source/inputBuffers.ts");
  const patches = load("src/features/source/sourcePatches.ts");
  function reader(path = "AE.cpp", toneMode = false) {
    const r = { slots: [], cursor: 0, dirty: true, renderCount: 0, selectorNotifications: 0,
      mounts: 0, unmounts: 0, chart: null, chartInstance: null, bindings: [], calculatorPaths: [] };
    r.props = { mode: "chart_map", filePath: path, toneMode, importRevision: 1, onMode() {}, onCppPathChange() {},
      schema: {}, entries: [], tomlData: {}, onSourceEditorBindingChange: value => r.bindings.push(value),
      onCalculatorSourcePathChange: value => r.calculatorPaths.push(value) };
    r.render = () => {
      r.dirty = false; owner = r; r.cursor = 0; r.tree = ImagePane(r.props); r.renderCount++;
      const charts = [];
      const visit = node => { if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(visit);
        if (node.type === ChartMapMode || node.type === ToneChartMapMode) charts.push(node);
        visit(node.props?.children);
      }; visit(r.tree);
      if (charts.length) {
        if (!r.chart || r.chart.type !== charts[0].type || r.chart.key !== charts[0].key) {
          if (r.chart) r.unmounts++;
          r.mounts++; r.chartInstance = { id: r.mounts };
        }
        r.chart = charts[0];
      } else if (r.chart) { r.unmounts++; r.chart = null; r.chartInstance = null; }
      for (const s of r.slots) if (s.pending) { const effect = s.pending; delete s.pending; s.cleanup?.(); s.cleanup = effect(); }
      owner = null;
    };
    r.unmount = () => { for (const s of r.slots) { s.cleanup?.(); s.stop?.(); } };
    readers.push(r); return r;
  }
  const flush = () => { for (let turn = 0; turn < 30 && readers.some(r => r.dirty); turn++) for (const r of readers) if (r.dirty) r.render();
    assert.equal(readers.some(r => r.dirty), false, "bounded effect scheduling settles"); };
  const settle = async () => { for (let i = 0; i < 4; i++) { await tick(); flush(); } };
  const runTimers = () => { const pending = [...timers.values()]; timers.clear(); pending.forEach(fn => fn()); };
  const resolveParses = async (prefix = "snapshot") => {
    for (const [i, p] of parses.entries()) if (!p.settled) { p.settled = true; p.resolve({ document_id: p.documentId, session_id: p.sessionId, revision: p.revision, handle: `${prefix}-${i}` }); }
    await settle();
  };
  return { reader, flush, settle, runTimers, resolveParses, parses, releases, stores, input, patches,
    dispose() { readers.forEach(r => r.unmount()); } };
}

for (const toneMode of [false, true]) test(`actual hook + ImagePane ${toneMode ? "Tone" : "AE"}: accepted edits keep the chart branch mounted while current parsing is unavailable`, async t => {
  const s = scenario(); t.after(() => s.dispose());
  const r = s.reader("AE.cpp", toneMode); s.flush(); await s.settle();
  assert.ok(r.chart); const initialMounts = r.mounts, instance = r.chartInstance;
  const pendingFrames = [];
  for (let value = 2; value <= 4; value++) {
    const binding = r.bindings.at(-1); assert.ok(binding);
    const transaction = s.patches.sourceTextTransaction(binding.text, `int value = ${value};`, binding.sessionId, binding.revision);
    assert.equal(binding.onPatch(transaction), true); s.flush();
    pendingFrames.push({ present: Boolean(r.chart), sourcePending: r.chart?.props.sourcePending,
      sameInstance: r.chartInstance === instance, mounts: r.mounts, unmounts: r.unmounts });
    assert.equal(r.bindings.at(-1).resolveFilePath, null, "never masquerade disk/stale handle as current revision");
    assert.equal(r.chart?.props.onSourceDraftTextChange("old projection write"), false, "old generic projection must not write while parsing");
    assert.equal(r.bindings.at(-1).text, `int value = ${value};`);
    s.runTimers(); await s.resolveParses();
  }
  t.diagnostic(JSON.stringify({ mode: toneMode ? "Tone" : "AE", acceptedEdits: 3, initialMounts,
    finalMounts: r.mounts, unmounts: r.unmounts, selectorNotifications: r.selectorNotifications,
    paneHookRenderCalls: r.renderCount, pendingFrames }));
  assert.ok(pendingFrames.every(frame => frame.present && frame.sameInstance && frame.sourcePending === true), "pending parse must preserve component identity");
  assert.equal(r.mounts, initialMounts); assert.equal(r.unmounts, 0);
});

test("real store selectors notify canonical peers, not another document; stale revision patch/history/save remain correct", async t => {
  const s = scenario(); t.after(() => s.dispose());
  const a = s.reader(), peer = s.reader("AE-alias.cpp"), other = s.reader("other.cpp");
  s.flush(); await s.settle();
  const beforeOther = { renders: other.renderCount, notices: other.selectorNotifications, chart: other.chartInstance };
  const beforePeer = peer.selectorNotifications, stale = a.bindings.at(-1);
  const text = "int value = 2;";
  assert.equal(stale.onPatch(s.patches.sourceTextTransaction(stale.text, text, stale.sessionId, stale.revision)), true); s.flush();
  assert.equal(peer.bindings.at(-1).text, text); assert.ok(peer.selectorNotifications > beforePeer);
  assert.deepEqual({ renders: other.renderCount, notices: other.selectorNotifications, chart: other.chartInstance }, beforeOther);
  assert.equal(stale.onPatch(s.patches.sourceTextTransaction(stale.text, "stale", stale.sessionId, stale.revision)), false);
  const state = () => s.stores.useDocumentStore.getState();
  state().travel("AE.cpp", "undo"); s.flush(); assert.equal(a.bindings.at(-1).text, "int value = 1;");
  state().travel("AE.cpp", "redo"); s.flush(); assert.equal(a.bindings.at(-1).text, text);
  const saved = state().sessions["AE.cpp"].draft;
  a.bindings.at(-1).onTextChange("int value = 3;"); s.flush();
  state().saved("AE.cpp", saved); s.flush();
  assert.equal(state().sessions["AE.cpp"].draft.text, "int value = 3;");
  assert.equal(state().sessions["AE.cpp"].draft.savedText, text);
  s.runTimers(); await s.resolveParses();
  assert.deepEqual({ renders: other.renderCount, notices: other.selectorNotifications, chart: other.chartInstance }, beforeOther);
  assert.equal(a.unmounts, 0); assert.equal(peer.unmounts, 0);
});

test("parse failure preserves mounted read-only presentation without issuing a disk/stale-handle fallback", async t => {
  const s = scenario(); t.after(() => s.dispose()); const a = s.reader(); s.flush(); await s.settle();
  const instance = a.chartInstance;
  a.bindings.at(-1).onTextChange("int value = 2;"); s.flush(); s.runTimers();
  assert.equal(s.parses.length, 1); s.parses[0].settled = true; s.parses[0].reject(new Error("synthetic parse failed")); await s.settle();
  assert.equal(a.chartInstance, instance); assert.equal(a.unmounts, 0); assert.equal(a.chart.props.sourcePending, true);
  assert.equal(a.bindings.at(-1).resolveFilePath, null); assert.equal(a.chart.props.filePath, "");
  assert.equal(a.chart.props.onSourceDraftTextChange("must reject"), false);
  assert.equal(a.bindings.at(-1).text, "int value = 2;");
});

test("a truly replaced document session resets chart identity instead of showing another document's retained state", async t => {
  const s = scenario(); t.after(() => s.dispose()); const a = s.reader(); s.flush(); await s.settle();
  const before = a.chartInstance, initialSession = a.chart.key;
  s.stores.useDocumentStore.getState().open("AE.cpp", "replacement document", 2); s.flush();
  assert.notEqual(a.chart.key, initialSession); assert.notEqual(a.chartInstance, before);
  assert.equal(a.bindings.at(-1).text, "replacement document");
});

test("real input buffer Enter/blur idempotence and IME do not remove mounted chart or bypass strict ACK", async t => {
  const s = scenario(); t.after(() => s.dispose()); const a = s.reader(); s.flush(); await s.settle();
  let local = "int value = 2;", commits = 0;
  const buffer = s.input.createSourceInputBuffer(() => ({ value: () => local,
    pending: () => local !== a.bindings.at(-1).text, commit: () => { commits++; return a.bindings.at(-1).onTextChange(local); } }));
  t.after(() => buffer.dispose());
  buffer.compositionStart(); buffer.changed(); assert.equal(await buffer.flush(), false); assert.equal(commits, 0);
  buffer.compositionEnd(); assert.equal(await buffer.flush(), true); assert.equal(await buffer.flush(), true); s.flush();
  assert.equal(commits, 1); assert.ok(a.chart); assert.equal(a.unmounts, 0);
  s.runTimers(); await s.resolveParses();
  local = "int value = 3;"; buffer.changed(); assert.equal(await buffer.flush(), true); s.flush();
  assert.equal(commits, 2); assert.equal(a.unmounts, 0);
});

function realChartEffect(globals) {
  const url = new URL("src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", base), text = readFileSync(url, "utf8");
  const source = ts.createSourceFile(url.pathname, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback;
  const visit = node => { if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect"
    && node.arguments[0]?.getText(source).includes("const spec = schema.card_source?.[sourceKey]")) callback = node.arguments[0]; ts.forEachChild(node, visit); };
  visit(source); assert.ok(callback);
  const setters = [...new Set(callback.getText(source).match(/\bset[A-Z]\w+/g))];
  const values = { ...Object.fromEntries(setters.map(name => [name, (...args) => globals.writes.push({ name, args })])), ...globals };
  const code = ts.transpileModule(`return (${callback.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(values), code)(...Object.values(values));
}
test("actual ChartMap source effect preserves displayed fields and makes no source IPC while same-document parse is pending", () => {
  const writes = [], effect = realChartEffect({ writes, sourcePending: true, filePath: "", schema: { card_source: {} }, sourceKey: "NS" });
  effect(); assert.deepEqual(writes, [], "do not clear dozens of card states while current parse is pending");
});

test("actual ChartMap effect cancels an obsolete loader, then publishes a fresh handle without pending state resets", async () => {
  const calls = [], writes = []; let finishOld;
  const globals = { writes, sourcePending: false, filePath: "snapshot-old", schema: { card_source: { Touch: {} } },
    sourceKey: "Touch", tab: "Touch", isFaceTab: false, sourceIdentity: "same-session", sourceRevision: 1,
    loadTouchTargetSource: path => { calls.push(path); return path === "snapshot-old" ? new Promise(resolve => { finishOld = resolve; }) : Promise.resolve({ value: 3 }); },
    cppResolveCardSource: async () => ({ ranges: [] }), dedupeFields: x => x, buildSections: () => [],
  };
  const old = realChartEffect(globals)(); assert.deepEqual(calls, ["snapshot-old"]); old();
  const beforePending = writes.length;
  realChartEffect({ ...globals, sourcePending: true, filePath: "" })(); assert.equal(writes.length, beforePending);
  finishOld({ value: 2 }); await tick();
  assert.equal(writes.some(w => w.name === "setTouchTargetSource"), false, "obsolete async cannot publish");
  realChartEffect({ ...globals, filePath: "snapshot-fresh", sourceRevision: 2 })(); await tick();
  assert.deepEqual(calls, ["snapshot-old", "snapshot-fresh"]);
  assert.deepEqual(writes.find(w => w.name === "setTouchTargetSource").args, [{ identity: "same-session", source: { value: 3 } }]);
});

test("same source session has stable chart data identity across pending and ready; a new document session does not", () => {
  const url = new URL("src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", base), text = readFileSync(url, "utf8");
  const source = ts.createSourceFile(url.pathname, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let value;
  const visit = n => { if (ts.isVariableDeclaration(n) && n.name.getText(source) === "sourceIdentity") value = n.initializer; ts.forEachChild(n, visit); }; visit(source);
  const evaluate = input => { const keys = { useMemo: fn => fn(), sourceBasePath: "AE.cpp", tab: "MainT", isFaceTab: false, ...input };
    const code = ts.transpileModule(`return (${value.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    return new Function(...Object.keys(keys), code)(...Object.values(keys)); };
  const ready = evaluate({ filePath: "snapshot-r1", sourceRevision: 1, sourceEditor: { sessionId: 7 } });
  assert.equal(evaluate({ filePath: "", sourceRevision: 0, sourceEditor: { sessionId: 7 } }), ready);
  assert.equal(evaluate({ filePath: "snapshot-r2", sourceRevision: 2, sourceEditor: { sessionId: 7 } }), ready);
  assert.notEqual(evaluate({ filePath: "snapshot-r2", sourceRevision: 2, sourceEditor: { sessionId: 8 } }), ready);
});

test("actual Tone parse effect does not restore imported data or query an invalid handle during pending", () => {
  const url = new URL("src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx", base), text = readFileSync(url, "utf8");
  const source = ts.createSourceFile(url.pathname, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let callback;
  const visit = n => { if (ts.isCallExpression(n) && n.expression.getText(source) === "useEffect"
    && n.arguments[0]?.getText(source).includes("parseCppFile(filePath).then")) callback = n.arguments[0]; ts.forEachChild(n, visit); }; visit(source);
  let calls = 0; const globals = { sourcePending: true, filePath: "", parsed: { fields: [] },
    setResult: () => calls++, setError: () => calls++, parseCppFile: () => { calls++; return Promise.resolve({}); } };
  const code = ts.transpileModule(`return (${callback.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function(...Object.keys(globals), code)(...Object.values(globals))(); assert.equal(calls, 0);
});
