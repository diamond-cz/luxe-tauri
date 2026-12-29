import test from "node:test";
import assert from "node:assert/strict";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const pane = "src/views/mtk/isp7s/ImagePane/";
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function fixtures(model, zeroCard = -1) {
  const plans = [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS,
    model.FACE_THD_PATHS, model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS];
  const lines = ["// 公开合成数据，不含客户参数", "static int fixture[] = {"];
  for (const [index, plan] of plans.entries()) {
    const sizes = model.brightToneThdSizePaths(plan);
    for (const [path, values] of [[sizes.bv, [index === zeroCard ? 0 : 2]], [sizes.b2d, [index === zeroCard ? 0 : 3]],
      [plan.bv, index === zeroCard ? [0, 0] : [0, 100, 0]], [plan.b2d, index === zeroCard ? [0, 0, 0] : [0, 50, 100, 0]],
      [plan.values, index === zeroCard ? [0, 0, 0, 0, 0, 0] : [10 + index, 10 + index, 20 + index, 30 + index, 40 + index, 50 + index, 999, 999]]]) {
      lines.push("  /* 中文😀 */ { " + values.join(", ") + " }, // " + path);
    }
  }
  lines.push("};");
  const text = lines.join("\r\n");
  const fields = (current, query) => {
    const all = current.split("\n"), lineIndex = all.findIndex(line => line.trimEnd().endsWith("// " + query));
    if (lineIndex < 0) return [];
    const line = all[lineIndex], code = line.slice(line.indexOf("{") + 1, line.indexOf("}")), base = line.indexOf("{") + 1;
    return [...code.matchAll(/[-+]?\d+(?:\.\d*)?/g)].map((match, index) => {
      const column_start = new TextEncoder().encode(line.slice(0, base + match.index)).length;
      return { path: query + "." + index, value: match[0], line: lineIndex + 1, column_start, column_end: column_start + match[0].length,
        index, depth: 1, comment: "", value_type: "number" };
    });
  };
  return { plans, text, fields };
}
function harness(zeroCard = -1) {
  let owner;
  const mounts = [];
  const react = {
    useState(initial) { const state = owner, at = state.index++; if (!(at in state.slots)) state.slots[at] = typeof initial === "function" ? initial() : initial;
      return [state.slots[at], value => { const next = typeof value === "function" ? value(state.slots[at]) : value;
        if (!Object.is(next, state.slots[at])) { state.slots[at] = next; state.dirty = true; } }]; },
    useRef(initial) { const at = owner.index++; return owner.slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = owner.index++, old = owner.slots[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) owner.slots[at] = { deps, value: fn() }; return owner.slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(fn, deps) { const at = owner.index++, old = owner.effects[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) {
      old?.cleanup?.(); owner.effects[at] = { deps, pending: fn }; } },
  };
  react.useLayoutEffect = react.useEffect;
  const readCalls = [], notices = [];
  let fixture, liveText;
  const load = tsModuleRuntime({ react, "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge", Dropdown: "Dropdown", Option: "Option" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@/locales/i18n": { i18n: { t: key => key } },
    "@tauri-apps/plugin-dialog": { message: async text => { notices.push(text); }, confirm: async () => false },
    "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { readCalls.push([path, query]); return fixture.fields(liveText(), query); } },
  });
  const model = load("src/features/mtk/isp7s/ae/brightToneThd.ts"); fixture = fixtures(model, zeroCard);
  const { useDocumentStore: store } = load("src/stores/documentStore.ts").createDocumentStore();
  const filePath = "TEMP/公开-CAE-😀.h";
  store.getState().open(filePath, fixture.text, 1);
  const draft = () => store.getState().sessions[filePath].draft;
  liveText = () => draft().text;
  const input = load("src/features/source/inputBuffers.ts");
  const jumps = [], writes = []; let rejectSave = false;
  const onPatch = transaction => { try { store.getState().patch(filePath, transaction); return true; } catch { return false; } };
  const onSave = async () => {
    await input.flushSourceInputs(); const snapshot = draft(); writes.push(snapshot);
    if (rejectSave) throw Error("fixture-save-failed");
    store.getState().saved(filePath, snapshot);
  };
  const editor = () => ({ filePath, importRevision: 1, sessionId: draft().sessionId, revision: draft().version,
    text: draft().text, savedText: draft().savedText, getText: liveText, resolveFilePath: "snapshot:current", onPatch,
    onTextChange: () => false, onSave, onSourceJump: (...args) => jumps.push(args) });
  const mount = () => {
    const state = { index: 0, dirty: false, slots: [], effects: [] };
    const api = { render(fn, props) {
      for (let i = 0; i < 16; i++) {
        owner = state; state.index = 0; state.dirty = false; const tree = fn(props);
        state.effects.forEach(effect => { if (effect?.pending) { const pending = effect.pending; delete effect.pending; effect.cleanup = pending(); } });
        if (!state.dirty) return tree;
      }
      throw Error("fixture render did not settle");
    }, dispose() { state.effects.forEach(effect => { effect?.cleanup?.(); if (effect) delete effect.cleanup; }); } };
    mounts.push(api); return api;
  };
  const page = mount(), view = load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = (patch = {}) => ({ filePath, resolvePath: "snapshot:current", sourceRevision: draft().version, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "25", AE_TAG_DRV6_B2D: "25", AE_TAG_DRV6_B2M: "25", AE_TAG_DRV6_M2D: "25" }, imageDataPending: false,
    sourceEditor: editor(), ...patch });
  const section = (tree, title) => nodes(tree, n => n.type === "section" && n.props["aria-label"] === title)[0];
  const table = (tree, title) => { const element = nodes(section(tree, title), n => n.type?.name === "ThdTable")[0]; return element.type(element.props); };
  const cell = (tree, title, kind, index) => nodes(table(tree, title), n => n.type?.name === "EditableNumberTableCell" && n.props.ariaLabel.endsWith(kind + " " + index))[0];
  return { load, fixture, store, draft, model, filePath, editor, props, page, mount, section, table, cell, input, jumps, writes, readCalls, notices,
    render: patch => page.render(view, props(patch)), failSave: value => { rejectSave = value; },
    dispose() { mounts.reverse().forEach(mount => mount.dispose()); assert.equal(input.sourceInputBufferCount(), 0); } };
}
const key = (input, name) => input.onKeyDown({ key: name, nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur: () => input.onBlur() } });

test("actual ImagePane passes the existing source session, patch and save owners into CAE", () => {
  const onPatch = () => true, onSave = async () => {}, getText = () => "fixture";
  const source = { displayPath: "fixture.h", chartPath: "snapshot:fixture", chartRevision: 4, resolvePath: "snapshot:fixture", dirty: true, tempReady: true,
    draft: { sessionId: 11, version: 4, loadVersion: 1, text: "fixture", savedText: "saved" }, getText,
    onPatch, onSave, onTextChange() { return true; }, undoHistoryRef: { current: [] }, redoHistoryRef: { current: [] } };
  const load = tsModuleRuntime({
    react: { useState: initial => [typeof initial === "function" ? initial() : initial, () => {}], useRef: current => ({ current }), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {} },
    "react-i18next": { useTranslation: () => ({ t: key => key }) }, "@fluentui/react-components": { Button: "Button", Select: "Select" },
    "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }), "@tauri-apps/api/window": {},
    "@/hooks/useSourceDraft": { useSourceDraft: () => source }, "@/services/sourceTransitions": {},
    "@/stores/isp7sVisualStore": { useIsp7sVisualStore: selector => selector({ visual: { chart_map_tab: "CAE", tone_chart_map_tab: "MainT" } }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" }, "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "Tabs" }, "./CaeToneThdPage": { CaeToneThdPage: "CAE" }, "./ChartMapMode": {}, "./ToneChartMapMode": {}, "./ParamMapMode": {}, "./ParamIdPage": {},
  });
  const tree = load(pane + "ImagePane.tsx").ImagePane({ mode: "chart_map", filePath: "fixture.h", importRevision: 3, parameterHeaders: [], selectedParamId: 1, schema: { Image: {} }, entries: [], tomlData: {}, onParamIdChange() {} });
  const page = nodes(tree, node => node.type === "CAE")[0], editor = page.props.sourceEditor;
  assert.equal(editor.onPatch, onPatch); assert.equal(editor.onSave, onSave); assert.equal(editor.getText, getText);
  assert.equal(editor.text, "fixture"); assert.equal(editor.savedText, "saved"); assert.equal(editor.sessionId, 11); assert.equal(editor.revision, 4);
  assert.equal(editor.filePath, "fixture.h"); assert.equal(editor.importRevision, 3); assert.equal(editor.resolveFilePath, "snapshot:fixture");
});

test("all eight CAE tables expose exact source-backed row, column and value cells; placeholders remain read-only", async () => {
  const h = harness();
  try {
    h.render(); await tick(); const tree = h.render();
    for (const title of ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone", "Face THD", "Yellow FT", "White FT", "Black FT"]) {
      const table = h.table(tree, title);
      const cells = nodes(table, n => n.type?.name === "EditableNumberTableCell");
      assert.equal(cells.length, 2 + 3 + 6);
      assert.ok(cells.every(cell => cell.props.editable));
      assert.ok(h.cell(tree, title, "bv", 0)); assert.ok(h.cell(tree, title, "b2d", 1)); assert.ok(h.cell(tree, title, "values", 5));
    }
    const { ThdTable } = h.load(pane + "CaeThdTable.tsx");
    const placeholder = ThdTable({ columns: [NaN, NaN], rows: [NaN], values: [[NaN, NaN]], rowLabel: "BV", columnLabel: "M2D", activeRows: [], activeColumns: [], placeholder: true });
    assert.equal(nodes(placeholder, n => n.type?.name === "EditableNumberTableCell").length, 0);
  } finally { h.dispose(); }
});

test("real CAE cell Enter/blur commits one canonical patch, updates interpolation/dirty icons, and preserves exact right-click selection", async () => {
  const h = harness(), mount = h.mount();
  try {
    h.render(); await tick(); let tree = h.render();
    const cell = h.cell(tree, "Bright Tone", "values", 1);
    let input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    input.onFocus(); input.onChange({ target: { value: "1234" } });
    tree = h.render();
    assert.equal(nodes(h.section(tree, "Bright Tone"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, true, "pending typing lights the save button before blur");
    input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    key(input, "Enter"); input.onBlur(); await tick();
    assert.equal(h.store.getState().sessions[h.filePath].past.length, 1);
    assert.equal(h.draft().version, 1);
    tree = h.render({ sourcePending: true, resolvePath: null, sourceRevision: 0 });
    const changed = h.cell(tree, "Bright Tone", "values", 1);
    assert.equal(changed.props.value, "1234");
    assert.equal(h.cell(tree, "Bright Tone", "values", 0).props.value, "10", "a repeated same-line number is not edited by searching its value");
    const save = nodes(h.section(tree, "Bright Tone"), n => n.type?.name === "FaceTableSaveButton")[0];
    assert.equal(save.props.dirty, true);
    assert.equal(nodes(h.section(tree, "Bright Tone Ctrl"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, false);
    assert.equal(cell.props.onCommit("999"), false, "old render transaction cannot be retargeted to a new revision");
    input = nodes(mount.render(changed.type, changed.props), n => n.type === "input")[0].props;
    input.onContextMenu({ preventDefault() {} }); await tick();
    assert.equal(h.jumps.length, 1);
    const [label, spec, details] = h.jumps[0];
    assert.equal(label, "CAE.Bright Tone"); assert.deepEqual(spec.paths, ["[4][289].1"]);
    const line = h.draft().text.split("\n")[details.selection.line - 1], bytes = new TextEncoder().encode(line);
    assert.equal(new TextDecoder().decode(bytes.slice(details.selection.columnStart, details.selection.columnEnd)), "1234");
    assert.equal(details.selection.ordinal, 1);
    h.failSave(true); await assert.rejects(save.props.onSave(), /fixture-save-failed/);
    assert.equal(h.draft().savedText.includes("1234"), false);
    h.failSave(false); await save.props.onSave();
    assert.equal(h.draft().text, h.draft().savedText);
    tree = h.render();
    assert.equal(nodes(h.section(tree, "Bright Tone"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, false);
    assert.equal(h.load("src/features/source/documentSession.ts").serializeSourceText(h.draft()).includes("\r\n"), true);
  } finally { h.dispose(); }
});

test("CAE editing shares undo/redo, rejects IME/invalid input and stale documents, and lights the Face parent save icon", async () => {
  const h = harness(), mount = h.mount();
  try {
    h.render(); await tick(); let tree = h.render();
    let cell = h.cell(tree, "Yellow FT", "b2d", 1), input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    input.onCompositionStart(); input.onChange({ target: { value: "75" } });
    input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    key(input, "Enter"); await assert.rejects(h.input.flushSourceInputs(), error => error.code === "composition");
    assert.equal(h.draft().version, 0);
    input.onCompositionEnd(); key(input, "Enter"); await tick();
    tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(h.cell(tree, "Yellow FT", "b2d", 1).props.value, "75");
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, true);
    h.store.getState().travel(h.filePath, "undo"); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(h.cell(tree, "Yellow FT", "b2d", 1).props.value, "50");
    h.store.getState().travel(h.filePath, "redo"); tree = h.render({ sourcePending: true, resolvePath: null });
    cell = h.cell(tree, "Yellow FT", "b2d", 1);
    input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    input.onChange({ target: { value: "NaN" } });
    input = nodes(mount.render(cell.type, cell.props), n => n.type === "input")[0].props;
    await assert.rejects(h.input.flushSourceInputs()); assert.equal(h.draft().version, 3);
    key(input, "Escape"); await tick(); h.input.assertSourceInputsSettled();
    const oldCommit = cell.props.onCommit;
    h.render({ filePath: "TEMP/other.h", sourceEditor: { ...h.editor(), filePath: "TEMP/other.h", sessionId: 999 } });
    assert.equal(oldCommit("80"), false);
  } finally { h.dispose(); }
});

test("every CAE table commits row/column/value edits into the same undo history and selects the edited token", async () => {
  const h = harness();
  try {
    h.render(); await tick();
    const titles = ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone", "Face THD", "Yellow FT", "White FT", "Black FT"];
    for (const [cardIndex, title] of titles.entries()) for (const [kind, value] of [["bv", "-5"], ["b2d", "-10"], ["values", String(300 + cardIndex)]]) {
      let tree = h.render({ sourcePending: true, resolvePath: null });
      const cell = h.cell(tree, title, kind, 0);
      assert.equal(cell.props.onCommit(value), true);
      tree = h.render({ sourcePending: true, resolvePath: null });
      const current = h.cell(tree, title, kind, 0);
      assert.equal(current.props.value, value);
      current.props.onSourceJump(value);
      const [, spec, details] = h.jumps.at(-1);
      assert.equal(spec.paths[0], h.fixture.plans[cardIndex][kind] + ".0");
      const bytes = new TextEncoder().encode(h.draft().text.split("\n")[details.selection.line - 1]);
      assert.equal(new TextDecoder().decode(bytes.slice(details.selection.columnStart, details.selection.columnEnd)), value);
    }
    assert.equal(h.store.getState().sessions[h.filePath].past.length, 24);
    assert.equal(h.jumps.length, 24);
  } finally { h.dispose(); }
});

test("the real shared CAE save icon flushes pending input, retains dirty/error on failure, and retries the same document", async () => {
  const h = harness(), control = h.mount(), icon = h.mount();
  try {
    h.render(); await tick(); let tree = h.render();
    let element = h.cell(tree, "White FT", "values", 2);
    let input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onChange({ target: { value: "88" } });
    tree = h.render();
    let save = nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0];
    let button = icon.render(save.type, save.props);
    assert.equal(button.props.disabled, false);
    h.failSave(true); button.props.onClick(); await tick();
    button = icon.render(save.type, save.props);
    assert.equal(button.props.title, "fixture-save-failed");
    assert.equal(h.writes.length, 1); assert.ok(h.draft().text.includes("88")); assert.notEqual(h.draft().text, h.draft().savedText);
    tree = h.render({ sourcePending: true, resolvePath: null });
    element = h.cell(tree, "White FT", "values", 2); control.render(element.type, element.props);
    save = nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0];
    button = icon.render(save.type, save.props); h.failSave(false); button.props.onClick(); await tick();
    assert.equal(h.writes.length, 2); assert.equal(h.draft().text, h.draft().savedText);
    tree = h.render(); save = nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0];
    button = icon.render(save.type, save.props); assert.equal(button.props.disabled, true);
  } finally { h.dispose(); }
});

test("an explicit zero table remains editable while being configured and does not invent a duplicate-axis interpolation", async () => {
  const h = harness(1);
  try {
    h.render(); await tick(); let tree = h.render();
    let cell = h.cell(tree, "Bright Tone Ctrl", "values", 1);
    assert.equal(cell.props.value, "0"); assert.equal(cell.props.onCommit("9"), true);
    tree = h.render({ sourcePending: true, resolvePath: null });
    cell = h.cell(tree, "Bright Tone Ctrl", "values", 1); assert.equal(cell.props.value, "9");
    const text = JSON.stringify(h.section(tree, "Bright Tone Ctrl"));
    assert.ok(text.includes("—"), "partially configured duplicate axes have no computed result");
    h.render(); await tick(); tree = h.render();
    cell = h.cell(tree, "Bright Tone Ctrl", "values", 1); assert.equal(cell.props.value, "9", "a model validation failure after reparse does not erase accepted source edits or the editable grid");
    assert.equal(cell.props.onCommit("0"), true); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(h.cell(tree, "Bright Tone Ctrl", "values", 1).props.value, "0");
  } finally { h.dispose(); }
});

test("Face grid/single selection keeps all data owners and hidden-card dirty state without additional queries", async () => {
  const h = harness();
  const layoutButton = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  const selector = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Dropdown")[0];
  const visibleTitles = tree => nodes(h.section(tree, "Face Tuning").props.children[2], n => n.type === "section").map(n => n.props["aria-label"]);
  try {
    h.render(); await tick(); let tree = h.render();
    assert.equal(h.readCalls.length, 40);
    assert.equal(layoutButton(tree).props.icon.type, "TableSimple24Regular");
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.props?.role === "note").length, 1, "only the parent retains a note band");
    layoutButton(tree).props.onClick(); await tick(); tree = h.render();
    assert.deepEqual(visibleTitles(tree), ["Face THD"]); assert.equal(selector(tree).props.value, "idx0");
    assert.equal(layoutButton(tree).props.icon.type, "Square24Regular");
    for (const index of [1, 2, 3]) {
      selector(tree).props.onOptionSelect({}, { optionValue: String(index) }); await tick(); tree = h.render();
      assert.deepEqual(visibleTitles(tree), [["Face THD", "Yellow FT", "White FT", "Black FT"][index]]);
      assert.equal(selector(tree).props.value, "idx" + index);
    }
    selector(tree).props.onOptionSelect({}, { optionValue: "9" }); await tick(); tree = h.render();
    assert.deepEqual(visibleTitles(tree), ["Black FT"]);
    assert.equal(h.readCalls.length, 40, "view and idx changes do not reload any field or create another table owner");
    const cell = h.cell(tree, "Black FT", "values", 0); assert.equal(cell.props.onCommit("345"), true);
    tree = h.render({ sourcePending: true, resolvePath: null });
    selector(tree).props.onOptionSelect({}, { optionValue: "0" }); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.deepEqual(visibleTitles(tree), ["Face THD"]);
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, true, "the parent still saves modifications in a hidden subtable");
    layoutButton(tree).props.onClick(); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.deepEqual(visibleTitles(tree), ["Face THD", "Yellow FT", "White FT", "Black FT"]);
    assert.equal(h.cell(tree, "Black FT", "values", 0).props.value, "345");
    layoutButton(tree).props.onClick(); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(selector(tree).props.value, "idx0", "entering single view defaults to Face THD");
  } finally { h.dispose(); }
});

test("Face layout and idx changes use the real input barrier: invalid/IME cannot hide an edit and valid pending input is committed first", async () => {
  const h = harness(), control = h.mount();
  const layoutButton = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  const selector = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Dropdown")[0];
  try {
    h.render(); await tick(); let tree = h.render();
    let element = h.cell(tree, "Face THD", "values", 0);
    let input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onChange({ target: { value: "invalid" } });
    control.render(element.type, element.props); tree = h.render();
    layoutButton(tree).props.onClick(); await tick(); tree = h.render();
    assert.equal(selector(tree), undefined); assert.equal(layoutButton(tree).props.icon.type, "TableSimple24Regular");
    assert.ok(h.notices.length > 0);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    key(input, "Escape");
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onCompositionStart(); input.onChange({ target: { value: "88" } });
    control.render(element.type, element.props); layoutButton(tree).props.onClick(); await tick(); tree = h.render();
    assert.equal(selector(tree), undefined); assert.equal(h.draft().version, 0);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onCompositionEnd(); layoutButton(tree).props.onClick(); await tick();
    tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(selector(tree).props.value, "idx0"); assert.equal(h.draft().version, 1);
    element = h.cell(tree, "Face THD", "values", 0);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    assert.equal(input.value, "88");
    input.onChange({ target: { value: "not-a-number" } }); control.render(element.type, element.props);
    selector(tree).props.onOptionSelect({}, { optionValue: "2" }); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(selector(tree).props.value, "idx0", "invalid input cannot be discarded by selecting another idx");
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    key(input, "Escape"); await tick();
    selector(tree).props.onOptionSelect({}, { optionValue: "2" }); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(selector(tree).props.value, "idx2");
  } finally { h.dispose(); }
});

test("Face view requests are fenced when the document changes or the page unmounts before input flush finishes", async () => {
  for (const cancel of ["document", "document-roundtrip", "import", "unmount"]) {
    const h = harness(); let release;
    try {
      h.render(); await tick(); const tree = h.render();
      const button = nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
      let pending = true;
      const remove = h.input.registerSourceInput({ pending: () => pending, composing: () => false, flush: () => new Promise(resolve => { release = () => { pending = false; resolve(true); }; }) });
      button.props.onClick();
      if (cancel === "document" || cancel === "document-roundtrip") {
        h.render({ filePath: "TEMP/other.h", sourceEditor: { ...h.editor(), filePath: "TEMP/other.h", sessionId: 999 } });
        if (cancel === "document-roundtrip") h.render();
      } else if (cancel === "import") h.render({ sourceEditor: { ...h.editor(), importRevision: 2 } });
      else h.page.dispose();
      release(); await tick(); remove();
      if (cancel !== "unmount") {
        const current = h.render();
        assert.equal(nodes(h.section(current, "Face Tuning").props.children[0], n => n.type === "Dropdown").length, 0);
      }
    } finally { h.dispose(); }
  }
});

test("a maximum-budget 64x64 grid locates the last repeated token without prefix scans or losing UTF-8 columns", () => {
  const h = harness();
  try {
    const plan = h.fixture.plans[0], axis = Array.from({ length: 64 }, (_, index) => index);
    const text = [[plan.bv, axis], [plan.b2d, axis], [plan.values, Array(4096).fill(1)]]
      .map(([path, values]) => "/* 公开😀 */ {" + values.join(",") + "}, // " + path).join("\r\n");
    const bv = h.fixture.fields(text, plan.bv), b2d = h.fixture.fields(text, plan.b2d), values = h.fixture.fields(text, plan.values);
    const editor = { ...h.editor(), text, savedText: text, getText: () => text };
    const source = { paths: plan, origin: editor, fields: { bv, b2d, values, sizes: [] }, table: h.model.buildBrightToneThdTable(bv, b2d, values, plan) };
    const api = h.load(pane + "caeThdEditing.ts"), projection = api.projectCaeThdSource(source, editor);
    assert.equal(projection.cell({ kind: "values", index: 4095 }).value, "1"); assert.equal(projection.dirty, false);
    const patch = api.caeThdPatch(source, editor, { kind: "values", index: 4095 }, "9");
    const changed = h.load("src/features/source/sourcePatches.ts").applySourcePatches(text, patch, editor.sessionId, editor.revision);
    assert.ok(changed.endsWith(",9}, // " + plan.values));
    assert.equal(h.fixture.fields(changed, plan.values).filter(field => field.value === "9").length, 1);
  } finally { h.dispose(); }
});

test("CAE source projections fail closed on structural or size edits and rebase UTF-8 columns only for numeric changes", async () => {
  const h = harness();
  try {
    const editor = h.editor(), plan = h.fixture.plans[0];
    const source = (await h.load(pane + "useBrightToneThdTable.ts").loadCaeThdSource("snapshot:current", plan, editor)).source;
    const api = h.load(pane + "caeThdEditing.ts");
    assert.ok(api.projectCaeThdSource(source, editor));
    assert.equal(api.projectCaeThdSource(source, { ...editor, text: editor.text.replace("/* 中文😀 */", "/* changed */") }), null);
    assert.equal(api.projectCaeThdSource(source, { ...editor, text: editor.text.replace("{ 2 }", "{ 1 }") }), null);
    assert.equal(api.caeThdPatch(source, { ...editor, getText: () => editor.text + "peer" }, { kind: "values", index: 1 }, "9"), null);
    assert.equal(api.caeThdPatch(source, editor, { kind: "values", index: 1 }, "Infinity"), null);
    assert.equal(api.caeThdPatch(source, editor, { kind: "values", index: -1 }, "9"), null);
    const changed = { ...editor, text: editor.text.replace("{ 10, 10, 20", "{ 999999, 10, 20") };
    const projection = api.projectCaeThdSource(source, changed);
    assert.ok(projection); assert.equal(projection.table.values[0][0], 999999); assert.equal(projection.table.values[0][1], 10);
  } finally { h.dispose(); }
});
