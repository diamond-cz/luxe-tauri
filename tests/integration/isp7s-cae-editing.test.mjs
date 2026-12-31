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
  lines.push("  /* 中文😀 */ { 1000, 3000, 9999 }, // [4][306]", "  /* 中文😀 */ { 700, 0, 8888 }, // [4][305]", "};");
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
function harness(zeroCard = -1, statistics) {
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
  const readCalls = [], notices = [], nativeDialogs = [];
  let fixture, liveText;
  const load = tsModuleRuntime({ react, "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? key + ":" + JSON.stringify(params) : key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge", Dropdown: "Dropdown", Option: "Option" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@/locales/i18n": { i18n: { t: key => key } },
    "@tauri-apps/plugin-dialog": { message: async text => { nativeDialogs.push(text); }, confirm: async () => false },
    "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { readCalls.push([path, query]); return fixture.fields(liveText(), query); } },
    ...(statistics ? { "@/ipc/imageScan": { loadImageTomlFieldsBatchShared: statistics } } : {}),
  });
  const feedback = load("src/stores/sourceFeedbackStore.ts").useSourceFeedbackStore;
  feedback.subscribe((next, previous) => { if (next.notice && next.notice !== previous.notice) notices.push(next.notice.message); });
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
    sourceEditor: editor(), onSourceJump: (...args) => jumps.push(args), ...patch });
  const section = (tree, title) => nodes(tree, n => n.type === "section" && n.props["aria-label"] === title)[0];
  const table = (tree, title) => { const element = nodes(section(tree, title), n => n.type?.type?.name === "ThdTable")[0]; return load(pane + "CaeThdTable.tsx").ThdTable(element.props); };
  const cell = (tree, title, kind, index) => nodes(table(tree, title), n => n.type?.name === "EditableNumberTableCell" && n.props.ariaLabel.endsWith(kind + " " + index))[0];
  return { load, fixture, store, draft, model, filePath, editor, props, page, mount, section, table, cell, input, jumps, writes, readCalls, notices, nativeDialogs, feedback,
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
    "@/hooks/useSourceDraft": { useSourceDraft: () => source }, "@/services/sourceTransitions": {}, "@/locales/i18n": { i18n: { t: key => key } },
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

test("CAE chart controls restore persisted choices and both modes share the same AEDB cohort", async () => {
  let reads = 0;
  const image = (id, bv) => ({ AE_TAG_AEDB_ID: id, AE_TAG_FACE_20_REAL_BV_X1000: bv, AE_TAG_DRV6_B2D: "25" });
  const h = harness(-1, async paths => { reads++; assert.deepEqual(paths, ["first", "other"]); return { first: image("9", "10"), other: image("10", "90") }; });
  try {
    const selected = [];
    let options = { chart_face_heatmap_modes: {}, cae_face_single: true, cae_face_index: 2, cae_vertical: true };
    const context = { selectedParamId: 9, entries: [{ toml_path: "first" }, { toml_path: "other" }], tomlData: image("9", "10"),
      onSelectHeatmapImages: (...args) => selected.push(args), patchOptions(update) { options = { ...options, ...update(options) }; } };
    const render = overrides => h.render({ ...context, options, ...overrides });
    const controls = tree => nodes(h.section(tree, "Bright Tone"), n => ["isp7s.cae.heatmap", "isp7s.cae.scatter"].includes(n.props?.["aria-label"]));
    let tree = render(); await tick(); tree = render();
    assert.ok(h.section(tree, "White FT"));
    assert.equal(h.section(tree, "Face THD"), undefined);
    assert.equal(reads, 0);
    const [heat, scatter] = controls(tree);
    heat.props.onClick(); scatter.props.onClick(); await tick();
    tree = render(); await tick(); tree = render();
    assert.equal(reads, 1);
    assert.deepEqual(controls(tree).map(button => button.props["aria-pressed"]), [true, true]);
    const footer = nodes(h.section(tree, "Bright Tone"), n => n.type === "footer")[0];
    const [status] = nodes(footer, n => n.props?.role === "status");
    const [help] = nodes(footer, n => n.type?.name === "CaeCardHelp");
    assert.equal(status.props.children, 'isp7s.cae.cohort_count:{"id":9,"count":1}');
    assert.equal(help.props.status, status.props.children);
    assert.equal(help.props.hint, "isp7s.cae.edit_hint");
    let hitCells = nodes(h.table(tree, "Bright Tone"), n => n.props?.["data-cae-hit"]);
    assert.deepEqual(hitCells.map(node => node.props["data-cae-hit"]), [1, 1, 1, 1]);
    const countButton = nodes(hitCells[0], n => n.type === "button")[0];
    assert.ok(countButton);
    countButton.props.onClick(); await tick();
    assert.deepEqual(selected[0], [["first"], undefined]);
    const grid = h.table(tree, "Bright Tone");
    const plot = nodes(grid, n => n.type?.name === "CaeScatter")[0];
    assert.equal(nodes(tree, n => n.type?.name === "CaeScatter").length, 0, "scatter is mounted within the table body");
    assert.equal(nodes(grid, n => n.type === "tbody")[0].props.className, "isp7s-cae-scatter-body");
    assert.deepEqual(plot.props.points, [[10, 25, "first"]]);
    const graphic = h.mount().render(plot.type, plot.props);
    const svg = nodes(graphic, n => n.type === "svg")[0];
    // BV 10 / B2D 25 is between the first two knots in both axes.
    svg.props.onClick({ clientX: 412, clientY: 250, stopPropagation() {}, currentTarget: { getBoundingClientRect: () =>
      ({ left: 10, top: 10, width: 1200, height: 800 }) }, ctrlKey: true });
    await tick();
    assert.deepEqual(selected[1], [["first"], { toggle: true, focusPath: "first" }]);
    controls(tree)[0].props.onContextMenu({ preventDefault() {} }); await tick();
    tree = render();
    hitCells = nodes(h.table(tree, "Bright Tone"), n => n.props?.["data-cae-hit"]);
    assert.ok(nodes(hitCells[0], n => n.type?.name === "EditableNumberTableCell").length, "right click restores parameter editing without clearing colors");
    assert.equal(reads, 1);
    tree = render({ selectedParamId: 10 });
    plot.props.onSelectImages(["first"]); await tick();
    assert.equal(selected.length, 2, "old plot cannot select after source ID mismatch");
    assert.equal(nodes(h.table(tree, "Bright Tone"), n => n.type?.name === "CaeScatter").length, 0);
    assert.equal(nodes(h.table(tree, "Bright Tone"), n => n.props?.["data-cae-hit"]).length, 0);
  } finally { h.dispose(); }
});

test("Face Tuning parent controls all four tables in grid mode and only the selected table in single mode", async () => {
  const profiles = ["Face THD", "Yellow FT", "White FT", "Black FT"];
  const h = harness(-1, async () => ({ fixture: { AE_TAG_AEDB_ID: "9", AE_TAG_FACE_20_REAL_BV_X1000: "10", AE_TAG_DRV6_M2D: "25" } }));
  const entries = [{ toml_path: "fixture" }];
  const tomlData = { AE_TAG_AEDB_ID: "9", AE_TAG_FACE_20_REAL_BV_X1000: "10", AE_TAG_DRV6_M2D: "25" };
  let options = { chart_face_heatmap_modes: {}, cae_face_index: 2 };
  const render = () => h.render({ entries, selectedParamId: 9, tomlData, options, patchOptions: update => { options = { ...options, ...update(options) }; } });
  const controls = (tree, section, key) => nodes(h.section(tree, section).props.children[0],
    n => n.props?.["aria-label"] === key);
  try {
    let tree = render(); await tick(); tree = render();
    for (const title of profiles) assert.equal(controls(tree, title, "isp7s.cae.heatmap").length, 0);
    assert.equal(controls(tree, "Face Tuning", "isp7s.cae.heatmap").length, 1);
    controls(tree, "Face Tuning", "isp7s.cae.heatmap")[0].props.onClick();
    controls(tree, "Face Tuning", "isp7s.cae.scatter")[0].props.onClick();
    await tick();
    for (const title of profiles) assert.deepEqual(options.chart_face_heatmap_modes["CAE." + title],
      { enabled: true, show_hit_counts: true, show_scatter: true });
    tree = render(); await tick(); tree = render();
    for (const title of profiles) {
      const table = h.table(tree, title);
      assert.equal(nodes(table, n => n.type?.name === "CaeScatter").length, 1);
      assert.equal(nodes(table, n => n.type === "th" && n.props.children === "MaxGain").length, 0);
    }
    controls(tree, "Face Tuning", "isp7s.cae.heatmap")[0].props.onContextMenu({ preventDefault() {} }); await tick();
    assert.ok(profiles.every(title => !options.chart_face_heatmap_modes["CAE." + title].show_hit_counts));
    controls(tree, "Face Tuning", "isp7s.face_tuning.layout")[0].props.onClick(); await tick();
    tree = render();
    assert.ok(h.section(tree, "White FT"));
    assert.equal(h.section(tree, "Face THD"), undefined);
    const white = h.table(tree, "White FT");
    assert.equal(nodes(white, n => n.type === "th" && n.props.children === "MaxGain").length, 1);
    assert.equal(nodes(white, n => n.type?.name === "CaeScatter").length, 1);
    controls(tree, "Face Tuning", "isp7s.cae.scatter")[0].props.onClick(); await tick();
    assert.equal(nodes(h.table(render(), "White FT"), n => n.type?.name === "CaeScatter").length, 0);
    assert.deepEqual(profiles.map(title => options.chart_face_heatmap_modes["CAE." + title].show_scatter), [true, true, false, true]);
    tree = render();
    controls(tree, "Face Tuning", "isp7s.face_tuning.layout")[0].props.onClick(); await tick();
    tree = render();
    controls(tree, "Face Tuning", "isp7s.cae.scatter")[0].props.onClick(); await tick();
    assert.ok(profiles.every(title => options.chart_face_heatmap_modes["CAE." + title].show_scatter));
    controls(render(), "Face Tuning", "isp7s.cae.scatter")[0].props.onClick(); await tick();
    assert.ok(profiles.every(title => !options.chart_face_heatmap_modes["CAE." + title].show_scatter));
  } finally { h.dispose(); }
});

test("all eight CAE tables expose exact source-backed row, column and value cells; placeholders remain read-only", async () => {
  const h = harness();
  try {
    h.render(); await tick(); const tree = h.render();
    for (const title of ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone", "Face THD", "Yellow FT", "White FT", "Black FT"]) {
      const table = h.table(tree, title);
      const cells = nodes(table, n => n.type?.name === "EditableNumberTableCell");
      assert.equal(cells.length, 2 + 3 + 6 + (["Middle Tone", "Dark Tone"].includes(title) ? 2 : 0));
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
    assert.equal(h.feedback.getState().notice.message, "fixture-save-failed");
    assert.deepEqual(h.nativeDialogs, []);
    assert.equal(h.writes.length, 1); assert.ok(h.draft().text.includes("88")); assert.notEqual(h.draft().text, h.draft().savedText);
    tree = h.render({ sourcePending: true, resolvePath: null });
    element = h.cell(tree, "White FT", "values", 2); control.render(element.type, element.props);
    save = nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0];
    button = icon.render(save.type, save.props); h.failSave(false); button.props.onClick(); await tick();
    assert.equal(h.writes.length, 2); assert.equal(h.draft().text, h.draft().savedText);
    assert.equal(h.feedback.getState().notice, null, "a successful retry dismisses only this save's own feedback");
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

test("Face grid/single selection keeps data owners and hidden-card dirty state without extra gain reads", async () => {
  const h = harness();
  const layoutButton = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  const selector = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Dropdown")[0];
  const visibleTitles = tree => nodes(h.section(tree, "Face Tuning").props.children[2], n => n.type === "section").map(n => n.props["aria-label"]);
  try {
    h.render(); await tick(); let tree = h.render();
    assert.equal(h.readCalls.length, 42);
    assert.equal(layoutButton(tree).props.icon.type, "TableSimple24Regular");
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.type === "footer").length, 1, "only the parent has a status and help footer");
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
    assert.equal(h.readCalls.length, 42, "the single view and idx changes reuse Middle 306 without reloading any fields");
    assert.equal(h.readCalls.filter(call => call[1] === "[4][306]").length, 1);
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

test("single Face view prepends MaxGain to the same grid, interpolates BV only, and preserves canonical editing/jump/save", async () => {
  const h = harness(), control = h.mount();
  const button = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  const gainText = tree => nodes(h.section(tree, "Face Tuning").props.children[3], n => n.props?.className === "isp7s-max-tone-gain-result")[0];
  const text = node => [node?.props?.children].flat(Infinity).map(child => typeof child === "object" ? "" : child).join("");
  try {
    h.render(); await tick(); let tree = h.render();
    assert.equal(h.readCalls.length, 42);
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.props?.className === "isp7s-max-tone-gain").length, 0);
    assert.equal(gainText(tree), undefined);
    button(tree).props.onClick(); await tick(); tree = h.render(); await tick(); tree = h.render();
    assert.equal(h.readCalls.length, 42); assert.deepEqual(h.readCalls.slice(-2).map(call => call[1]), ["[4][306]", "[4][305]"]);
    const panel = h.section(tree, "Face THD"), grid = h.table(tree, "Face THD");
    assert.equal(panel.props["data-edge-bottom"], undefined, "single view keeps the table's own complete bottom line");
    assert.equal(nodes(grid, n => n.type === "table")[0].props["data-max-tone-gain"], "true");
    assert.equal(nodes(grid, n => n.type === "th" && n.props.scope === "col")[0].props.children, "MaxGain");
    assert.equal(nodes(grid, n => n.type === "td" && n.props.className === "isp7s-max-tone-gain").length, 2);
    assert.equal(h.cell(tree, "Face THD", "MaxToneGain", 0).props.value, "1000");
    assert.equal(h.cell(tree, "Face THD", "MaxToneGain", 1).props.value, "3000");
    assert.ok(text(gainText(tree)).includes("1500.0"));
    tree = h.render({ tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "25", AE_TAG_DRV6_M2D: "" } });
    assert.ok(text(gainText(tree)).includes("1500.0"), "M2D is not an input to this column's interpolation");
    tree = h.render({ imageDataPending: true });
    assert.ok(text(gainText(tree)).includes("—"));
    tree = h.render();
    let element = h.cell(tree, "Face THD", "MaxToneGain", 1);
    let input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onFocus(); input.onChange({ target: { value: "5000" } }); control.render(element.type, element.props);
    tree = h.render(); assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, true);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props; key(input, "Enter"); input.onBlur(); await tick();
    assert.equal(h.draft().version, 1); assert.equal(h.store.getState().sessions[h.filePath].past.length, 1);
    tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(h.cell(tree, "Face THD", "MaxToneGain", 1).props.value, "5000");
    assert.ok(text(gainText(tree)).includes("2000.0"), "accepted gain edits project immediately through the parser wait");
    element = h.cell(tree, "Face THD", "MaxToneGain", 1);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onContextMenu({ preventDefault() {} }); await tick();
    const [label, spec, details] = h.jumps.at(-1);
    assert.equal(label, "CAE.Face Tuning.Face THD.MaxToneGain"); assert.deepEqual(spec.paths, ["[4][306].1"]);
    const bytes = new TextEncoder().encode(h.draft().text.split("\n")[details.selection.line - 1]);
    assert.equal(new TextDecoder().decode(bytes.slice(details.selection.columnStart, details.selection.columnEnd)), "5000");
    h.store.getState().travel(h.filePath, "undo"); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.ok(text(gainText(tree)).includes("1500.0"));
    h.store.getState().travel(h.filePath, "redo"); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.ok(text(gainText(tree)).includes("2000.0"));
    button(tree).props.onClick(); await tick(); tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(gainText(tree), undefined); assert.equal(nodes(h.table(tree, "Face THD"), n => n.props?.className === "isp7s-max-tone-gain").length, 0);
    const save = nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0];
    assert.equal(save.props.dirty, true, "hiding the column never hides its accepted dirty state");
    await save.props.onSave(); assert.equal(h.draft().savedText, h.draft().text);
    tree = h.render({ sourcePending: true, resolvePath: null });
    assert.equal(nodes(h.section(tree, "Face Tuning"), n => n.type?.name === "FaceTableSaveButton")[0].props.dirty, false);
  } finally { h.dispose(); }
});

test("Middle and Dark compact leading gains share canonical input, dirty/save and undo history without mixing 306 and 305", async () => {
  const h = harness(), control = h.mount();
  const save = (tree, title) => nodes(h.section(tree, title), n => n.type?.name === "FaceTableSaveButton")[0];
  const summary = (tree, title) => JSON.stringify(h.section(tree, title).props.children[1]);
  const gain = (tree, title, index = 1) => h.cell(tree, title, "MaxToneGain", index);
  const pending = { sourcePending: true, resolvePath: null };
  const layout = tree => nodes(h.section(tree, "Face Tuning"), n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  try {
    h.render(); await tick(); let tree = h.render();
    assert.equal(h.readCalls.length, 42);
    for (const [title, values, path] of [["Middle Tone", ["1000", "3000"], "[4][306]"], ["Dark Tone", ["700", "0"], "[4][305]"]]) {
      const grid = h.table(tree, title);
      const headers = nodes(grid, n => n.type === "th" && n.props.scope === "col");
      assert.equal(headers[0].props.children, "MaxGain"); assert.equal(headers[1].props.className, "isp7s-thd-corner");
      assert.deepEqual(nodes(grid, n => n.type === "col").slice(0, 2).map(col => col.props.style.width), [60, 48]);
      assert.deepEqual([gain(tree, title, 0).props.value, gain(tree, title, 1).props.value], values);
      nodes(h.section(tree, title), n => n.type === "Button" && n.props.icon?.type === "Code24Regular")[0].props.onClick();
      assert.equal(h.jumps.at(-1)[1].paths.at(-1), path);
    }
    const middleSummary = summary(tree, "Middle Tone"), darkSummary = summary(tree, "Dark Tone");
    let element = gain(tree, "Middle Tone");
    let input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onFocus(); input.onChange({ target: { value: "5000" } }); control.render(element.type, element.props); tree = h.render();
    assert.equal(save(tree, "Middle Tone").props.dirty, true);
    assert.equal(save(tree, "Dark Tone").props.dirty, false);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    key(input, "Enter"); input.onBlur(); await tick(); tree = h.render(pending);
    assert.equal(h.draft().version, 1); assert.equal(h.store.getState().sessions[h.filePath].past.length, 1);
    assert.equal(gain(tree, "Middle Tone").props.value, "5000"); assert.equal(gain(tree, "Dark Tone").props.value, "0");
    assert.equal(save(tree, "Face Tuning").props.dirty, true, "the shared 306 field remains one document edit, including while Face hides it");
    assert.equal(summary(tree, "Middle Tone"), middleSummary); assert.equal(summary(tree, "Dark Tone"), darkSummary);
    element = gain(tree, "Middle Tone"); input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onContextMenu({ preventDefault() {} }); await tick();
    const [label, spec, details] = h.jumps.at(-1);
    assert.equal(label, "CAE.Middle Tone.MaxToneGain"); assert.deepEqual(spec.paths, ["[4][306].1"]);
    let bytes = new TextEncoder().encode(h.draft().text.split("\n")[details.selection.line - 1]);
    assert.equal(new TextDecoder().decode(bytes.slice(details.selection.columnStart, details.selection.columnEnd)), "5000");
    layout(tree).props.onClick(); await tick(); tree = h.render(pending);
    assert.equal(gain(tree, "Face THD").props.value, "5000");
    assert.equal(gain(tree, "Face THD").props.onCommit("6000"), true); tree = h.render(pending);
    assert.equal(gain(tree, "Middle Tone").props.value, "6000", "Face and Middle project the exact same canonical 306 token");
    h.store.getState().travel(h.filePath, "undo"); tree = h.render(pending);
    assert.equal(gain(tree, "Face THD").props.value, "5000"); assert.equal(gain(tree, "Middle Tone").props.value, "5000");
    h.store.getState().travel(h.filePath, "redo"); tree = h.render(pending);
    assert.equal(gain(tree, "Middle Tone").props.value, "6000");
    element = gain(tree, "Dark Tone"); input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onChange({ target: { value: "900" } }); control.render(element.type, element.props); tree = h.render(pending);
    assert.equal(save(tree, "Dark Tone").props.dirty, true);
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    key(input, "Enter"); input.onBlur(); await tick(); tree = h.render(pending);
    assert.equal(gain(tree, "Dark Tone").props.value, "900"); assert.equal(gain(tree, "Middle Tone").props.value, "6000");
    element = gain(tree, "Dark Tone"); input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onContextMenu({ preventDefault() {} }); await tick();
    const [darkLabel, darkSpec, darkDetails] = h.jumps.at(-1);
    assert.equal(darkLabel, "CAE.Dark Tone.MaxToneGain"); assert.deepEqual(darkSpec.paths, ["[4][305].1"]);
    bytes = new TextEncoder().encode(h.draft().text.split("\n")[darkDetails.selection.line - 1]);
    assert.equal(new TextDecoder().decode(bytes.slice(darkDetails.selection.columnStart, darkDetails.selection.columnEnd)), "900");
    assert.equal(summary(tree, "Middle Tone"), middleSummary); assert.equal(summary(tree, "Dark Tone"), darkSummary);
    await save(tree, "Dark Tone").props.onSave(); assert.equal(h.draft().text, h.draft().savedText);
    tree = h.render(pending);
    for (const title of ["Middle Tone", "Dark Tone", "Face Tuning"]) assert.equal(save(tree, title).props.dirty, false);
    assert.equal(h.writes.length, 1); assert.match(h.writes[0].text, /6000/); assert.match(h.writes[0].text, /900/);
    assert.equal(h.readCalls.length, 42, "pending projections and view changes never read stale source capabilities");
  } finally { h.dispose(); }
});

test("Middle/Dark displayed gain results follow accepted gain/BV edits, undo/redo, image pending and source identity", async () => {
  const h = harness(), control = h.mount(), pending = { sourcePending: true, resolvePath: null };
  const result = (tree, title) => nodes(h.section(tree, title), n => n.props?.className === "isp7s-max-tone-gain-result")[0]?.props.children;
  const expect = (tree, middle, dark) => {
    assert.equal(result(tree, "Middle Tone"), `isp7s.cae.max_gain_result:${JSON.stringify({ value: middle })}`);
    assert.equal(result(tree, "Dark Tone"), `isp7s.cae.max_gain_result:${JSON.stringify({ value: dark })}`);
  };
  try {
    h.render(); await tick(); let tree = h.render(); expect(tree, "1500.0", "525.0");
    const element = h.cell(tree, "Middle Tone", "MaxToneGain", 1);
    let input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    input.onFocus(); input.onChange({ target: { value: "5000" } }); control.render(element.type, element.props);
    tree = h.render(); expect(tree, "1500.0", "525.0");
    input = nodes(control.render(element.type, element.props), n => n.type === "input")[0].props;
    key(input, "Enter"); input.onBlur(); await tick(); tree = h.render(pending); expect(tree, "2000.0", "525.0");
    assert.equal(h.draft().version, 1); assert.equal(h.store.getState().sessions[h.filePath].past.length, 1);
    assert.equal(h.cell(tree, "Middle Tone", "bv", 1).props.onCommit("200"), true);
    tree = h.render(pending); expect(tree, "1500.0", "525.0");
    h.store.getState().travel(h.filePath, "undo"); tree = h.render(pending); expect(tree, "2000.0", "525.0");
    h.store.getState().travel(h.filePath, "redo"); tree = h.render(pending); expect(tree, "1500.0", "525.0");
    assert.equal(h.cell(tree, "Dark Tone", "MaxToneGain", 1).props.onCommit("900"), true);
    tree = h.render(pending); expect(tree, "1500.0", "750.0");
    tree = h.render({ ...pending, imageDataPending: true }); expect(tree, "—", "—");
    tree = h.render(pending); expect(tree, "1500.0", "750.0");
    assert.equal(h.readCalls.length, 42, "rendered results use the canonical projection without querying during parser pending");
    tree = h.render({ ...pending, filePath: "TEMP/new.h", sourceEditor: { ...h.editor(), filePath: "TEMP/new.h", sessionId: 999 } });
    expect(tree, "—", "—");
  } finally { h.dispose(); }
});

test("switching gainPath rejects old editing and jump callbacks even within the same source session", async () => {
  const h = harness(), mount = h.mount();
  const hook = h.load(pane + "useMaxToneGain.ts").useMaxToneGain;
  const props = { enabled: true, filePath: h.filePath, resolvePath: "snapshot:current", sourceRevision: h.draft().version,
    pending: false, sourceEditor: h.editor(), gainPath: "[4][306]" };
  try {
    mount.render(hook, props); await tick(); const old = mount.render(hook, props).editing;
    const next = { ...props, gainPath: "[4][305]" };
    assert.deepEqual(mount.render(hook, next).values, []);
    assert.equal(old.commit(0, "99"), false); old.jump(0, "old-gain"); assert.equal(h.jumps.length, 0);
    await tick(); const dark = mount.render(hook, next);
    assert.deepEqual(dark.values, [700, 0, 8888]); assert.equal(dark.editing.commit(1, "800"), true);
    assert.equal(h.fixture.fields(h.draft().text, "[4][306]")[1].value, "3000");
    assert.equal(h.fixture.fields(h.draft().text, "[4][305]")[1].value, "800");
  } finally { h.dispose(); }
});

test("MaxToneGain follows the selected idx's BV rows without reloading or changing FT_THD", async () => {
  const h = harness();
  const button = tree => nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  try {
    h.render(); await tick(); let tree = h.render(); button(tree).props.onClick(); await tick(); tree = h.render(); await tick(); tree = h.render();
    const initialThd = nodes(h.section(tree, "Face Tuning").props.children[1], n => n.type === "strong").at(-1).props.children;
    let selector = nodes(h.section(tree, "Face Tuning").props.children[0], n => n.type === "Dropdown")[0];
    selector.props.onOptionSelect({}, { optionValue: "2" }); await tick(); tree = h.render();
    assert.ok(h.cell(tree, "White FT", "MaxToneGain", 0));
    assert.equal(h.readCalls.length, 42);
    assert.equal(nodes(h.section(tree, "Face Tuning").props.children[1], n => n.type === "strong").at(-1).props.children, initialThd, "the parent THD result continues to use idx0");
    const old = h.cell(tree, "White FT", "MaxToneGain", 0).props.onCommit;
    h.render({ filePath: "TEMP/new.h", sourceEditor: { ...h.editor(), filePath: "TEMP/new.h", sessionId: 999 } });
    assert.equal(old("8"), false);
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
    assert.deepEqual(h.nativeDialogs, [], "input refusal uses non-modal feedback, not a native dialog");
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
