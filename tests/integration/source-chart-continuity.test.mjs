import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
import { loadUiCallback, loadUiDeclarations } from "../helpers/load-ui-declarations.mjs";
import { chartBindingRuntime } from "../helpers/chart-binding-runtime.mjs";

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
  const timers = new Map(), parses = [], fieldParses = [], releases = [], readers = [];
  const visual = { tone_chart_map_tab: "LTM", chart_face_heatmap_modes: {} };
  const nextSlot = make => { const i = owner.cursor++; return owner.slots[i] ??= make(); };
  const equal = (a, b) => a?.length === b?.length && b.every((x, i) => Object.is(x, a[i]));
  const react = {
    useState(initial) {
      const instance = owner, s = nextSlot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [s.value, value => { const next = typeof value === "function" ? value(s.value) : value;
        if (!Object.is(next, s.value)) { s.value = next; instance.dirty = true; } }];
    },
    useRef(initial) { return nextSlot(() => ({ current: initial })); },
    useId() { return react.useRef(`fixture-${timerId++}`).current; },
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
      parseCppFile: path => new Promise((resolve, reject) => fieldParses.push({ path, resolve, reject })),
      parseSourceSnapshot: (documentId, sessionId, revision, text) => new Promise((resolve, reject) => parses.push({ documentId, sessionId, revision, text, resolve, reject })),
      releaseSourceSnapshot: async handle => { releases.push(handle); },
    },
    "@/stores/isp6sVisualStore": { useIsp6sVisualStore: selector => selector({ visual, patch() {} }) },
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
      r.dirty = false; owner = r; r.cursor = 0;
      r.tree = (r.Component ?? ImagePane)(r.getProps?.() ?? r.props); r.renderCount++;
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
  return { reader, flush, settle, runTimers, resolveParses, parses, fieldParses, releases, stores, input, patches, visual, load,
    child(Component, getProps) { const child = reader(); child.Component = Component; child.getProps = getProps; return child; },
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
    sourceEditor: null, captureSourceProjection: tsModuleRuntime()("src/views/mtk/isp6s/ImagePane/sourceProjection.ts").captureSourceProjection,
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

// Full production field loader + captured real MainT callback + original
// line/ordinal replacement helper reproduce the independently reported P2.
function aeProjectionHarness(s, pane) {
  const relative = "../../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx";
  const file = new URL("src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", base);
  const text = readFileSync(file, "utf8"), schema = { card_source: { MainT: {} } };
  const fields = s.load("src/views/mtk/isp6s/ImagePane/chartSourceFields.ts");
  const projection = s.load("src/views/mtk/isp6s/ImagePane/sourceProjection.ts");
  const helpers = loadUiDeclarations(relative, ["replaceThresholdCellInSourceText", "updateThresholdRowsCell"], { SOURCE_NUMBER_RE: fields.SOURCE_NUMBER_RE });
  const oldRow = { label: "Base", path: "[0][0].0", values: ["1"], fields: [{ path: "[0][0].0", line: 1, index: 0, value: "1" }] };
  let rows = null, publishedProjection = null;
  const pending = [], reads = [], writes = [], sourceWriteStateRef = { current: null };
  function guarded() {
    sourceWriteStateRef.current = { published: publishedProjection, source: pane.chart.props.sourceEditor,
      readPath: pane.chart.props.filePath, pending: pane.chart.props.sourcePending, scope: "same-session", context: schema };
    // Before the fix there is no publication gate at all: the actual pane prop
    // is passed directly to every generic card. Do not simulate a safer oracle.
    if (!/const onSourceDraftTextChange\s*=/.test(text)) return pane.chart.props.onSourceDraftTextChange;
    return loadUiCallback(relative, "onSourceDraftTextChange", { useMemo: fn => fn(), publishedProjection, writableProjection: publishedProjection,
      sourceWriteStateRef, bindPublishedProjectionWrite: projection.bindPublishedProjectionWrite,
      onCurrentSourceDraftTextChange: pane.chart.props.onSourceDraftTextChange }, "ChartMapMode");
  }
  function effect() {
    const globals = { writes, sourcePending: pane.chart.props.sourcePending, filePath: pane.chart.props.filePath,
      schema, sourceKey: "MainT", tab: "MainT", isFaceTab: false, sourceIdentity: "same-session",
      sourceRevision: pane.chart.props.sourceRevision, sourceEditor: pane.chart.props.sourceEditor,
      captureSourceProjection: projection.captureSourceProjection,
      loadMainTargetThreshold: path => { reads.push(path); return path === "AE.cpp" ? Promise.resolve([oldRow]) : new Promise((resolve, reject) => pending.push({ path, resolve, reject })); },
      loadMainTargetMidCurve: async () => null, loadMainTargetB2dCurve: async () => null,
      loadMainTargetB2dCorrCurve: async () => null, loadMtwvWeightTable: async () => null,
      cppResolveCardSource: async () => ({ ranges: [] }), MAIN_TARGET_THRESHOLD_PATHS: [], MTWV_WEIGHT_TABLE_PATH: "weight",
      dedupeFields: x => x, buildSections: () => [],
    };
    const callback = realChartEffect(globals);
    // Setter recorders execute the actual production publication sequence.
    const originalPush = writes.push.bind(writes);
    writes.push = (...entries) => { for (const e of entries) {
      if (e.name === "setMainTargetThreshold") rows = e.args[0];
      if (e.name === "setPublishedProjection") publishedProjection = e.args[0];
    } return originalPush(...entries); };
    return callback();
  }
  function editCallback() {
    const propsCallback = guarded();
    return loadUiCallback(relative, "updateThresholdCell", { editableRows: rows,
      isSourceNumberText: fields.isSourceNumberText, sourceDraftTextRef: { current: pane.chart.props.sourceDraftText },
      onSourceDraftTextChange: propsCallback, setEditableRows: fn => { rows = fn(rows); }, ...helpers }, "MainTargetThresholdCard");
  }
  return { oldRow, pending, reads, effect, editCallback, guarded, get rows() { return rows; } };
}

test("AE: handle-ready before actual field publication cannot ACK a stale line/ordinal write after canonical peer insertion", async t => {
  const s = scenario(); t.after(() => s.dispose()); const pane = s.reader(), peer = s.reader("AE-alias.cpp");
  s.flush(); await s.settle(); const h = aeProjectionHarness(s, pane);
  let cleanup = h.effect(); await tick(); const oldCallback = h.editCallback();
  const before = "int other = 9;\nint value = 1;";
  assert.equal(peer.bindings.at(-1).onTextChange(before), true); s.flush(); h.guarded();
  assert.equal(oldCallback("Base", 0, "77"), false); assert.equal(pane.chart.props.onSourceDraftTextChange("pending must reject"), false);
  cleanup(); h.effect(); s.runTimers(); await s.resolveParses("fresh");
  assert.equal(pane.chart.props.sourcePending, false); cleanup = h.effect(); await tick();
  assert.equal(h.pending.length, 1); assert.equal(h.rows[0].fields[0].line, 1);
  const ack = h.editCallback()("Base", 0, "77"); s.flush();
  t.diagnostic(JSON.stringify({ mode: "AE-stale-projection", ack, before, actual: pane.bindings.at(-1).text,
    freshProjectionUnresolved: true, mounts: pane.mounts, unmounts: pane.unmounts }));
  assert.equal(ack, false, "a fresh parse handle does not authorize retained old fields");
  assert.equal(pane.bindings.at(-1).text, before);
  const queuedOldCallback = h.editCallback();
  let unacceptedInput = "77";
  const retainedInput = s.input.createSourceInputBuffer(() => ({ value: () => unacceptedInput,
    pending: () => true, commit: () => queuedOldCallback("Base", 0, unacceptedInput) }));
  retainedInput.changed(); assert.equal(await retainedInput.flush(), false); assert.equal(unacceptedInput, "77");
  h.pending[0].resolve([{ ...h.oldRow, fields: [{ ...h.oldRow.fields[0], line: 2 }] }]); await tick();
  h.guarded(); assert.equal(queuedOldCallback("Base", 0, "77"), false, "publication never upgrades an older captured callback");
  assert.equal(await retainedInput.flush(), false); assert.equal(unacceptedInput, "77"); retainedInput.dispose();
  const pastBefore = s.stores.useDocumentStore.getState().sessions["AE.cpp"].past.length;
  assert.equal(h.editCallback()("Base", 0, "77"), true); s.flush();
  assert.equal(pane.bindings.at(-1).text, "int other = 9;\nint value = 77;");
  assert.equal(s.stores.useDocumentStore.getState().sessions["AE.cpp"].past.length, pastBefore + 1);
  t.diagnostic(JSON.stringify({ mode: "AE-current-published-projection", ack: true, actual: pane.bindings.at(-1).text, undoDelta: 1 }));
  s.stores.useDocumentStore.getState().travel("AE.cpp", "undo"); s.flush(); assert.equal(pane.bindings.at(-1).text, before);
  s.stores.useDocumentStore.getState().travel("AE.cpp", "redo"); s.flush(); assert.equal(pane.bindings.at(-1).text, "int other = 9;\nint value = 77;");
  assert.equal(pane.mounts, 1); assert.equal(pane.unmounts, 0); cleanup();
});

test("Tone: retained fields cannot write a peer's newly inserted numeric line while the fresh result loader is unresolved", async t => {
  const s = scenario(); t.after(() => s.dispose()); s.visual.tone_chart_map_tab = "LCE";
  const pane = s.reader("AE.cpp", true), peer = s.reader("AE-alias.cpp"); s.flush(); await s.settle();
  const oldField = { path: "[0][0][0][0][0].0", line: 1, index: 0, column_start: 13, column_end: 14, value: "1", comment: "" };
  const oldResult = { fields: [oldField], tree: { path: "[root]", children: [], values: [], line_start: 1, section_comment: "" } };
  const Tone = s.load("src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx").ToneChartMapMode;
  const child = s.child(Tone, () => ({ ...pane.chart.props, parsed: oldResult })); s.flush();
  assert.equal(s.fieldParses.length, 1); s.fieldParses[0].resolve(oldResult); await s.settle();
  const card = () => { let found; const visit = n => { if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(visit); if (n.type?.name === "ToneLceTargetCard") found = n; visit(n.props?.children); }; visit(child.tree); assert.ok(found); return found; };
  const oldCommit = card().props.onCommit;
  const before = "int other = 9;\nint value = 1;";
  assert.equal(peer.bindings.at(-1).onTextChange(before), true); s.flush(); child.dirty = true; s.flush();
  assert.equal(card().props.onCommit(oldField, "77"), false);
  s.runTimers(); await s.resolveParses("fresh-tone"); child.dirty = true; s.flush();
  assert.equal(s.fieldParses.length, 2);
  const staleReadyCommit = card().props.onCommit;
  const ack = staleReadyCommit(oldField, "77"); s.flush();
  t.diagnostic(JSON.stringify({ mode: "Tone-stale-projection", ack, before, actual: pane.bindings.at(-1).text, loaderStillPending: true }));
  assert.equal(ack, false); assert.equal(pane.bindings.at(-1).text, before); assert.equal(oldCommit(oldField, "77"), false);
  assert.equal(card().props.onCommit(oldField, "9"), false, "an apparent no-op against the wrong retained line is not a valid ACK");
  const nextField = { ...oldField, line: 2 };
  s.fieldParses[1].resolve({ ...oldResult, fields: [nextField] }); await s.settle();
  assert.equal(staleReadyCommit(oldField, "77"), false);
  const pastBefore = s.stores.useDocumentStore.getState().sessions["AE.cpp"].past.length;
  assert.equal(card().props.onCommit(nextField, "77"), true); s.flush();
  assert.equal(pane.bindings.at(-1).text, "int other = 9;\nint value = 77;");
  assert.equal(s.stores.useDocumentStore.getState().sessions["AE.cpp"].past.length, pastBefore + 1);
  t.diagnostic(JSON.stringify({ mode: "Tone-current-published-projection", ack: true, actual: pane.bindings.at(-1).text, undoDelta: 1 }));
  assert.equal(pane.mounts, 1); assert.equal(pane.unmounts, 0);
});

for (const mismatch of ["pending", "session", "revision", "text", "read-handle", "scope", "context", "publication-generation", "no-origin"]) {
  test(`published projection capability refuses ${mismatch} without invoking the actual commit`, () => {
    const { captureSourceProjection, bindPublishedProjectionWrite } = tsModuleRuntime()("src/views/mtk/isp6s/ImagePane/sourceProjection.ts");
    const context = {}, source = { sessionId: 4, revision: 7, text: "same text", resolveFilePath: "handle" };
    const published = captureSourceProjection(source, "handle", "NS", context);
    const live = { published, source, readPath: "handle", scope: "NS", context, pending: false }; let commits = 0;
    const commit = bindPublishedProjectionWrite(published, () => live, () => { commits++; return true; });
    if (mismatch === "pending") live.pending = true;
    if (mismatch === "session") live.source = { ...source, sessionId: 5 };
    if (mismatch === "revision") live.source = { ...source, revision: 8 };
    if (mismatch === "text") live.source = { ...source, text: "inserted text" };
    if (mismatch === "read-handle") live.readPath = "fresh-handle";
    if (mismatch === "scope") live.scope = "MainT";
    if (mismatch === "context") live.context = {};
    if (mismatch === "publication-generation") live.published = captureSourceProjection(source, "handle", "NS", context);
    if (mismatch === "no-origin") live.published = null;
    assert.equal(commit("not allowed"), false); assert.equal(commits, 0);
  });
}

test("a captured current projection accepts only strict ACK and cannot borrow a newer generation even for identical source text", () => {
  const { captureSourceProjection, bindPublishedProjectionWrite } = tsModuleRuntime()("src/views/mtk/isp6s/ImagePane/sourceProjection.ts");
  const context = {}, source = { sessionId: 1, revision: 0, text: "a", resolveFilePath: "read" };
  const published = captureSourceProjection(source, "read", "Tone", context), live = { published, source, readPath: "read", scope: "Tone", context, pending: false };
  assert.equal(bindPublishedProjectionWrite(published, () => live, () => undefined)("b"), false);
  assert.equal(bindPublishedProjectionWrite(published, () => live, () => true)("b"), true);
  assert.equal(captureSourceProjection(source, "wrong-read", "Tone", context), null);
  const old = bindPublishedProjectionWrite(published, () => live, () => true);
  live.published = captureSourceProjection(source, "read", "Tone", context);
  assert.equal(old("b"), false);
});

test("AE loader rejection revokes old projection writes instead of restoring a previous credential", async t => {
  const s = scenario(); t.after(() => s.dispose()); const pane = s.reader(), peer = s.reader("AE-alias.cpp"); s.flush(); await s.settle();
  const h = aeProjectionHarness(s, pane); let cleanup = h.effect(); await tick();
  peer.bindings.at(-1).onTextChange("int other = 9;\nint value = 1;"); s.flush(); cleanup(); h.effect();
  s.runTimers(); await s.resolveParses("rejected"); cleanup = h.effect(); await tick();
  h.pending[0].reject(new Error("field loader rejected")); await tick();
  const before = pane.bindings.at(-1).text;
  assert.equal(h.guarded()("old rows must not write"), false); assert.equal(pane.bindings.at(-1).text, before);
  assert.equal(pane.mounts, 1); assert.equal(pane.unmounts, 0); cleanup();
});

test("a canceled field generation completing late cannot grant its rows or callback the newest peer revision", async t => {
  const s = scenario(); t.after(() => s.dispose()); const pane = s.reader(), peer = s.reader("AE-alias.cpp"); s.flush(); await s.settle();
  const h = aeProjectionHarness(s, pane); let cleanup = h.effect(); await tick();
  peer.bindings.at(-1).onTextChange("int other = 9;\nint value = 1;"); s.flush(); cleanup(); h.effect();
  s.runTimers(); await s.resolveParses("first"); cleanup = h.effect(); await tick(); const firstCallback = h.guarded();
  const latest = "int first = 8;\nint other = 9;\nint value = 1;";
  peer.bindings.at(-1).onTextChange(latest); s.flush(); cleanup(); h.effect();
  s.runTimers(); await s.resolveParses("second"); cleanup = h.effect(); await tick();
  assert.equal(h.pending.length, 2);
  h.pending[0].resolve([{ ...h.oldRow, fields: [{ ...h.oldRow.fields[0], line: 2 }] }]); await tick();
  assert.equal(h.guarded()("late generation"), false); assert.equal(firstCallback("late callback"), false);
  assert.equal(pane.bindings.at(-1).text, latest);
  h.pending[1].resolve([{ ...h.oldRow, fields: [{ ...h.oldRow.fields[0], line: 3 }] }]); await tick();
  assert.equal(h.editCallback()("Base", 0, "77"), true); s.flush();
  assert.equal(pane.bindings.at(-1).text, "int first = 8;\nint other = 9;\nint value = 77;");
  assert.equal(pane.mounts, 1); assert.equal(pane.unmounts, 0); cleanup();
});

test("AE actual callback factory does not grant the newly published token during the retained cards' adoption render", () => {
  const projection = tsModuleRuntime()("src/views/mtk/isp6s/ImagePane/sourceProjection.ts");
  const context = {}, source = { sessionId: 4, revision: 2, text: "int value = 1;", resolveFilePath: "read" };
  const old = projection.captureSourceProjection(source, "read", "MainT", context);
  const published = projection.captureSourceProjection(source, "read", "MainT", context);
  const sourceWriteStateRef = { current: { published, source, readPath: "read", scope: "MainT", context, pending: false } };
  let commits = 0;
  const callback = writableProjection => loadUiCallback("../../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", "onSourceDraftTextChange", {
    useMemo: fn => fn(), writableProjection, sourceWriteStateRef,
    bindPublishedProjectionWrite: projection.bindPublishedProjectionWrite,
    onCurrentSourceDraftTextChange: () => { commits++; return true; },
  }, "ChartMapMode");
  assert.equal(callback(old)("changed"), false); assert.equal(commits, 0);
  assert.equal(callback(published)("changed"), true); assert.equal(commits, 1);
});

test("all actual generic AE card routes use the guarded published callback rather than the raw handle-ready callback", () => {
  const text = readFileSync(new URL("src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", base), "utf8");
  const ast = ts.createSourceFile("ChartMapMode.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "ChartMapMode"); let routes = 0;
  const visit = n => { if (ts.isJsxAttribute(n) && n.name.getText(ast) === "onSourceDraftTextChange") {
    assert.equal(n.initializer.expression.getText(ast), "onSourceDraftTextChange"); routes++;
  } ts.forEachChild(n, visit); }; visit(owner); assert.equal(routes, 11);
});

test("late real Base binding read cannot reintroduce old line1 fields after a canonical peer's line2 projection and valid value77 edit", async t => {
  const s = scenario(); t.after(() => s.dispose()); const pane = s.reader(), peer = s.reader("AE-alias.cpp"); s.flush(); await s.settle();
  const top = aeProjectionHarness(s, pane); let stop = top.effect(); await tick();
  const card = chartBindingRuntime("bv"); t.after(() => card.unmount());
  const props = () => ({ rows: top.rows, sourceDraftText: pane.chart.props.sourceDraftText,
    onSourceDraftTextChange: top.guarded(), filePath: pane.chart.props.filePath, midCurve: null, b2dCurve: null, b2dCorrCurve: null });
  card.render(props()); card.output.open(); card.render(); const oldApply = card.output.apply;
  const oldBinding = oldApply([{ id: "Base", path: top.oldRow.path }]); assert.equal(card.pending.length, 1);
  card.output.close(); card.render();
  const inserted = "int other = 9;\nint value = 1;";
  peer.bindings.at(-1).onTextChange(inserted); s.flush(); card.render(props()); stop(); top.effect();
  s.runTimers(); await s.resolveParses("new-fields"); stop = top.effect(); await tick();
  top.pending[0].resolve([{ ...top.oldRow, fields: [{ ...top.oldRow.fields[0], line: 2 }] }]); await tick();
  card.render(props()); assert.equal(card.output.update("Base", 0, "77"), true); s.flush();
  card.render(props()); stop(); top.effect(); s.runTimers(); await s.resolveParses("after77"); stop = top.effect(); await tick();
  top.pending[1].resolve([{ ...top.oldRow, values: ["77"], fields: [{ ...top.oldRow.fields[0], line: 2, value: "77" }] }]); await tick();
  card.render(props()); assert.equal(card.output.rows[0].fields[0].line, 2);
  card.pending[0].resolve([top.oldRow]); await oldBinding; card.render(props());
  const before = pane.bindings.at(-1).text, localLine = card.output.rows[0].fields[0].line;
  const ack = card.output.update("Base", 0, "88"); s.flush();
  t.diagnostic(JSON.stringify({ mode: "late-child-binding", before, localLineAfterOldResult: localLine, ack,
    actual: pane.bindings.at(-1).text, intended: "int other = 9;\nint value = 88;", mounts: pane.mounts, unmounts: pane.unmounts }));
  assert.equal(localLine, 2, "a late binding response cannot overwrite newly adopted fields");
  assert.equal(ack, true); assert.equal(pane.bindings.at(-1).text, "int other = 9;\nint value = 88;");
  assert.equal(pane.mounts, 1); assert.equal(pane.unmounts, 0); stop();
});
