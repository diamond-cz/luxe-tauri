import assert from "node:assert/strict";
import test from "node:test";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const pane = "src/views/mtk/isp7s/ImagePane/";
const path = "TEMP/公开-NS-😀.cpp";
function harness() {
  let active;
  const react = {
    useState(initial) { const at = active.index++, owner = active;
      if (!(at in owner.slots)) owner.slots[at] = initial;
      return [owner.slots[at], update => { const next = typeof update === "function" ? update(owner.slots[at]) : update;
        if (!Object.is(next, owner.slots[at])) { owner.slots[at] = next; owner.dirty = true; } }]; },
    useRef(initial) { const at = active.index++; return active.slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = active.index++, old = active.slots[at];
      if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) active.slots[at] = { deps, value: fn() };
      return active.slots[at].value; },
    useEffect(fn, deps) { const at = active.index++, old = active.effects[at];
      if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) {
        old?.cleanup?.(); active.effects[at] = { deps, pending: fn };
      } },
  };
  react.useLayoutEffect = react.useEffect;
  const groups = new Map();
  const load = tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, "react-i18next": { useTranslation: () => ({ t: value => value }) },
    "@fluentui/react-icons": new Proxy({}, { get: (_, name) => String(name) }),
    "./FormulaHeader": { FormulaHelpPopover: "Help" }, "./NsProbabilityFormulaDetails": { NsProbabilityFormulaDetails: "Formula" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: async (_, path) => groups.get(path) ?? [] },
  });
  const source = load(pane + "nsProbabilitySource.ts");
  // Test-only collection of the real module exports; the production card no longer re-exports shared UI.
  const view = { ...load(pane + "chart/ProbabilityCurveChart.tsx"), ...load(pane + "chart/ProbabilityTableCells.tsx"),
    ...load(pane + "chart/SourceTableSaveButton.tsx"), ...load(pane + "NsProbabilityCard.tsx") };
  const input = load("src/features/source/inputBuffers.ts");
  const { useDocumentStore: store } = load("src/stores/documentStore.ts").createDocumentStore();
  const text = "/* 中文😀 */ { 0, 0, 100, 1024, 0, 100, 0, 1024 };\r\n// 公开 fixture\r\n";
  const tokens = [...text.split("\n")[0].matchAll(/\d+/g)];
  source.NS_PROBABILITY_SOURCE_PATHS.forEach((path, i) => {
    const match = tokens[i], column_start = new TextEncoder().encode(text.slice(0, match.index)).length;
    groups.set(path, [{ path, value: match[0], line: 1, column_start, column_end: column_start + match[0].length,
      index: i, depth: 0, value_type: "number", comment: "" }]);
  });
  store.getState().open(path, text, 1);
  const mounts = [];
  const mount = () => {
    const state = { slots: [], effects: [], index: 0, dirty: false };
    const api = { render(component, props) {
      for (let i = 0; i < 12; i++) {
        active = state; state.index = 0; state.dirty = false;
        const tree = component(props);
        state.effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
        if (!state.dirty) return tree;
      }
      throw Error("NS view did not settle");
    }, dispose() { state.effects.forEach(effect => { effect.cleanup?.(); delete effect.cleanup; }); } };
    mounts.push(api); return api;
  };
  const session = () => store.getState().sessions[path];
  const draft = () => session().draft;
  const serialize = load("src/features/source/documentSession.ts").serializeSourceText;
  const serialized = () => serialize(draft());
  const origin = () => ({ sessionId: draft().sessionId, revision: draft().version, text: draft().text });
  let commits = 0, jumps = 0;
  const onPatch = transaction => { commits++; try { store.getState().patch(path, transaction); return true; } catch { return false; } };
  const onSourceJump = () => { jumps++; };
  const props = async () => ({ source: await source.loadNsProbabilityCurveSource(path, origin()),
    sourceEditor: { ...origin(), resolveFilePath: path, onPatch }, sourceDraftText: draft().text, sourceSavedText: draft().savedText,
    bvValue: "25", cdfValue: "50", probValue: "128", bvProbValue: "256", cdfProbValue: "512",
    hasUnsavedChanges: () => false, onSourceJump,
  });
  const card = mount(), cell = mount();
  const render = (props, target = { curveId: "bv", fieldId: "x0" }) => {
    const tree = card.render(view.NsProbabilityCard, props);
    const table = nodes(tree, node => node.type === view.NsProbabilityInterpolationTable && node.props.curveId === target.curveId)[0];
    const tableTree = table.type(table.props);
    const value = nodes(tableTree, node => node.type === view.NsProbabilityTableValueCell && node.props.fieldId === target.fieldId)[0];
    const editable = value.type(value.props);
    const inputTree = cell.render(editable.type, editable.props);
    return nodes(inputTree, node => node.type === "input")[0].props;
  };
  return { source, view, input, store, session, draft, serialized, origin, text, props, render, mount, cell,
    get commits() { return commits; }, get jumps() { return jumps; },
    dispose() { mounts.forEach(m => m.dispose()); assert.equal(input.sourceInputBufferCount(), 0); } };
}
function nodes(root, match) {
  const found = [];
  const visit = node => { if (!node || typeof node !== "object") return;
    if (match(node)) found.push(node);
    [node.props?.children].flat(Infinity).forEach(visit);
  };
  visit(root); return found;
}
const key = (input, key) => input.onKeyDown({ key, nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur: () => input.onBlur() } });

test("shared save button keeps clean themed icon and surface without enabling save", () => {
  const h = harness();
  try {
    const view = h.mount();
    const clean = view.render(h.view.FaceTableSaveButton, { dirty: false, onSave: async () => {} });
    assert.equal(clean.props.disabled, true);
    assert.equal(clean.props.style.background, "var(--colorNeutralBackground1)");
    assert.equal(clean.props.style.opacity, undefined);
    assert.equal(clean.props["data-clean-save"], "true");
    assert.equal(clean.props.style.color, "var(--colorBrandForeground1)");
    assert.equal(clean.props.style.cursor, "default");
    assert.equal(nodes(clean, node => node.type === "Save24Regular")[0].props.style, undefined);
    const dirty = view.render(h.view.FaceTableSaveButton, { dirty: true, onSave: async () => {} });
    assert.equal(dirty.props.disabled, false);
    assert.equal(dirty.props.style.background, "var(--colorNeutralBackground1)");
    assert.equal(dirty.props["data-clean-save"], undefined);
    assert.equal(nodes(dirty, node => node.type === "Save24Regular")[0].props.style, undefined);
    assert.equal(view.render(h.view.FaceTableSaveButton, { dirty: false, hideWhenClean: true }), null);
  } finally { h.dispose(); }
});

test("NS source patch: Chinese/emoji/CRLF and repeated same-line tokens, one batch/undo, stale whole-batch rejection", async () => {
  const h = harness();
  try {
    const { source } = await h.props();
    const transaction = h.source.nsProbabilityPatch(source, [
      { target: { curveId: "bv", fieldId: "y0" }, value: "7" },
      { target: { curveId: "cdf", fieldId: "y1" }, value: "512" },
    ]);
    assert.ok(transaction);
    const raw = h.source.nsProbabilityPatch({ ...source, origin: { ...source.origin, text: h.text } }, [
      { target: { curveId: "bv", fieldId: "y0" }, value: "7" },
    ]);
    const { applySourcePatches } = tsModuleRuntime()("src/features/source/sourcePatches.ts");
    assert.equal(applySourcePatches(h.text, raw, raw.sessionId, raw.revision), h.text.replace("0, 0, 100", "0, 7, 100"),
      "adapter preserves raw CRLF; DocumentSession still owns its existing LF draft/CRLF serialization contract");
    h.store.getState().patch(path, transaction);
    assert.equal(h.serialized(), h.text.replace("0, 0, 100", "0, 7, 100").replace("0, 1024 };", "0, 512 };"));
    assert.equal(h.session().past.length, 1);
    const accepted = h.draft();
    assert.throws(() => h.store.getState().patch(path, transaction), /stale/);
    assert.equal(h.draft(), accepted, "stale batch cannot partially publish");
    h.store.getState().travel(path, "undo"); assert.equal(h.serialized(), h.text);
    assert.equal(h.session().past.length, 0); assert.equal(h.session().future.length, 1);
    assert.throws(() => h.store.getState().patch(path, transaction), /stale/, "undo does not resurrect a revision");
    const fresh = h.source.nsProbabilityPatch((await h.props()).source, [
      { target: { curveId: "bv", fieldId: "x0" }, value: "9" },
      { target: { curveId: "cdf", fieldId: "x0" }, value: "8" },
    ]);
    fresh.patches[1].expectedText = "wrong";
    const before = h.draft(); assert.throws(() => h.store.getState().patch(path, fresh), /mismatch/);
    assert.equal(h.draft(), before);
  } finally { h.dispose(); }
});

test("NS source patch: unknown projection, malformed byte boundaries, token mismatch and overlapping changes fail closed", async () => {
  const h = harness();
  try {
    const { source } = await h.props(), target = { curveId: "bv", fieldId: "x0" };
    const change = [{ target, value: "2" }];
    assert.equal(h.source.nsProbabilityPatch({ ...source, origin: undefined }, change), null);
    const field = source.bv.fields.x0;
    for (const invalid of [{ ...field, column_start: 4, column_end: 5 }, { ...field, value: "999" }, { ...field, column_end: 999 }, { ...field, line: 99 }])
      assert.equal(h.source.nsProbabilityPatch({ ...source, bv: { ...source.bv, fields: { ...source.bv.fields, x0: invalid } } }, change), null);
    assert.equal(h.source.nsProbabilityPatch(source, [...change, ...change]), null);
    assert.equal(h.source.nsProbabilityPatch(source, [{ target, value: "1e" }]), null);
  } finally { h.dispose(); }
});

test("NS actual View/controller/input: IME barrier, Enter-blur strict ACK once, Escape and stale frozen projection", async () => {
  const h = harness();
  try {
    let props = await h.props(), input = h.render(props);
    assert.equal(input.readOnly, false);
    input.onCompositionStart(); input.onChange({ target: { value: "12" } }); input = h.render(props); key(input, "Enter");
    await assert.rejects(h.input.flushSourceInputs(), error => error.code === "composition"); assert.equal(h.commits, 0);
    input.onCompositionEnd(); key(input, "Enter"); input.onBlur(); await tick();
    assert.equal(h.commits, 1); assert.equal(h.session().past.length, 1); assert.match(h.draft().text, /12, 0, 100/);
    // Reparse with byte ranges shifted by the accepted edit, like the existing snapshot owner.
    props = { ...props, source: null }; h.render(props);
  } finally { h.dispose(); }
  const stale = harness();
  try {
    let props = await stale.props(), input = stale.render(props);
    input.onChange({ target: { value: "77" } }); stale.render(props);
    stale.store.getState().edit(path, stale.draft().text + "// peer\n", stale.draft().version);
    props = await stale.props(); input = stale.render(props);
    assert.equal(input.value, "77");
    await assert.rejects(stale.input.flushSourceInputs(), error => error.code === "invalid_input");
    assert.equal(stale.commits, 1); assert.ok(stale.draft().text.endsWith("// peer\n"));
    assert.equal(stale.render(props).value, "77"); key(stale.render(props), "Escape"); await tick();
    assert.equal(stale.render(props).value, "0"); stale.input.assertSourceInputsSettled();
  } finally { stale.dispose(); }
});

test("NS actual cell action receipt rejects old callbacks and unmount; unknown origins remain read-only", async () => {
  for (const invalidate of ["unmount", "callback", "revision", "new-input", "escape"]) {
    const h = harness();
    try {
      const props = await h.props(); const input = h.render(props);
      input.onContextMenu({ preventDefault() {} });
      if (invalidate === "unmount") h.cell.dispose();
      else if (invalidate === "callback") h.render({ ...props, onSourceJump() { throw Error("late new jump"); } });
      else if (invalidate === "new-input") input.onChange({ target: { value: "3" } });
      else if (invalidate === "escape") key(input, "Escape");
      else h.render({ ...props, sourceEditor: { ...props.sourceEditor, revision: props.sourceEditor.revision + 1 } });
      await tick(); assert.equal(h.jumps, 0); assert.equal(h.commits, 0);
    } finally { h.dispose(); }
  }
  const h = harness();
  try {
    const props = await h.props(); const input = h.render(props);
    input.onContextMenu({ preventDefault() {} }); await tick(); assert.equal(h.jumps, 1);
    const unknown = h.render({ ...props, source: { ...props.source, origin: undefined } });
    assert.equal(unknown.readOnly, true);
  } finally { h.dispose(); }
});

test("NS View header keeps guarded save callback and expand/source-jump event wiring", async () => {
  const h = harness();
  try {
    let saves = 0, expanded;
    const props = { ...await h.props(), hasUnsavedChanges: () => true,
      onSaveSourceDraft: async () => { saves++; }, onExpandedChange: value => { expanded = value; } };
    const card = h.mount(), tree = card.render(h.view.NsProbabilityCard, props);
    const save = nodes(tree, node => node.type === h.view.FaceTableSaveButton)[0];
    const button = h.mount().render(save.type, save.props);
    assert.equal(button.props["data-source-input-barrier"], true);
    button.props.onClick(); await tick(); assert.equal(saves, 1);
    assert.equal(h.session().past.length, 0, "header cannot create a parallel field-save transaction");
    const expand = nodes(tree, node => node.props?.["aria-label"] === "Collapse NS Probability")[0];
    expand.props.onClick(); assert.equal(expanded, false);
    const source = nodes(tree, node => node.props?.["aria-label"] === "Jump to NS Probability source")[0];
    source.props.onClick(); assert.equal(h.jumps, 1);
  } finally { h.dispose(); }
});

test("NS chart View keeps screen-only clipping and SVG layout separate from numerical probability", async () => {
  const h = harness();
  try {
    const { source } = await h.props();
    const curve = { ...source.bv, y0: -100, y1: 2048 };
    const chart = h.mount().render(h.view.NsProbabilityCurveChart, { title: "BV Prob", xAxisLabel: "BV", currentLabel: "BV",
      currentValue: 0, curveId: "bv", curve, editable: false, editorRowLabels: ["bv", "prob"], sourceFields: [], showEditor: false });
    const svg = nodes(chart, node => node.type === "svg")[0];
    assert.equal(svg.props.viewBox, "0 0 430 200");
    assert.equal(svg.props["aria-label"], "BV Prob chart");
    const circles = nodes(svg, node => node.type === "circle");
    assert.equal(circles[0].props.cy, 160, "negative endpoint is clipped at the screen axis only");
    assert.equal(curve.y0, -100);
    assert.ok(nodes(svg, node => node.type === "text").some(node => node.props.children === "-100.0" || node.props.children?.some?.(child => child?.props?.children === "-100.0")));
  } finally { h.dispose(); }
});

test("NS actual controller rejects non-boolean ACK without discarding pending input; display-only rounding stays unchanged", async () => {
  const h = harness();
  try {
    const props = await h.props(); props.sourceEditor.onPatch = () => undefined;
    let input = h.render(props); input.onChange({ target: { value: "2" } }); input = h.render(props);
    key(input, "Enter"); input.onBlur(); await tick();
    await assert.rejects(h.input.flushSourceInputs()); assert.equal(h.render(props).value, "2"); assert.equal(h.serialized(), h.text);
    const fields = tsModuleRuntime()(pane + "chartSourceFields.ts");
    assert.deepEqual([fields.formatOneDecimalNumber(1.25), fields.formatOneDecimalNumber(-0.01), fields.formatOneDecimalNumber(NaN)], ["1.3", "-0.0", "-"]);
  } finally { h.dispose(); }
});
