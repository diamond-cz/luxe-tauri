import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const pane = "src/views/mtk/isp7s/ImagePane/";
const feature = "src/features/mtk/isp7s/tone/ltmParameters.ts";
const field = (path, value) => ({ path, value });
const tick = () => new Promise(resolve => setImmediate(resolve));
const encoded = text => new TextEncoder().encode(text);
const sameDeps = (a, b) => a?.length === b?.length && b.every((value, i) => Object.is(value, a[i]));

function nodes(node, match, expand = true) {
  if (!node || typeof node !== "object") return [];
  const matches = match(node) ? [node] : [];
  const pure = ["ParameterGrid", "ParameterValue", "Section", "VersionCard", "Value"];
  const children = expand && pure.includes(node.type?.name) ? node.type(node.props) : node.props?.children;
  return [...matches, ...[children].flat(Infinity).flatMap(child => nodes(child, match, expand))];
}

function fixtureFields(text) {
  return text.split("\n").flatMap((line, i) => {
    const path = line.match(/\/\/ (\[3\]\[\d+\])$/)?.[1];
    if (!path) return [];
    const base = line.indexOf("{") + 1;
    return [...line.slice(base, line.indexOf("}")).matchAll(/[-+]?\d+/g)].map((match, index) => {
      const column_start = encoded(line.slice(0, base + match.index)).length;
      return { path: path + "." + index, value: match[0], line: i + 1, column_start,
        column_end: column_start + match[0].length, depth: 2, index, comment: "", value_type: "number" };
    });
  });
}

const text = `{
  /* 中文😀 */ { 1234 }, // [3][2]
  /* 中文😀 */ { 7, 7, 7, 7, 7, 7, 7, 100, 200 }, // [3][3]
  { 9 }, // [3][4]
  { 8 }, // [3][5]
  { 0 }, // [3][6]
  { 0 }, // [3][7]
  { 2, 2, 2, 2, 2, 2, 2, 300, 500 }, // [3][8]
};`;

function harness() {
  let cursor, slots;
  const calls = [], jumps = [], writes = [], patches = [], unmount = [];
  function mount() {
    const mine = [];
    const dispose = () => mine.forEach(slot => slot.cleanup?.());
    unmount.push(dispose);
    return { render(fn, props) {
      cursor = 0; slots = mine;
      const tree = fn(props);
      for (const slot of mine) if (slot.setup) {
        slot.cleanup?.(); slot.cleanup = slot.setup(); delete slot.setup;
      }
      return tree;
    }, dispose };
  }
  const slot = initial => slots[cursor++] ??= initial();
  const react = {
    useMemo(fn, deps) { const s = slot(() => ({})); if (!sameDeps(s.deps, deps)) { s.deps = deps; s.value = fn(); } return s.value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useState(initial) { const s = slot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [s.value, value => { s.value = typeof value === "function" ? value(s.value) : value; }]; },
    useRef(current) { return slot(() => ({ current })); },
    useEffect(fn, deps) { const s = slot(() => ({})); if (!sameDeps(s.deps, deps)) { s.deps = deps; s.setup = fn; } },
  };
  const load = tsModuleRuntime({ react, "react-i18next": { useTranslation: () => ({ t: (key, args) => args ? `${key}:${args.value}` : key }) },
    "@/locales/i18n": { i18n: { t: key => key } }, "@tauri-apps/plugin-dialog": {},
    "@fluentui/react-icons": { Save24Regular: "SaveIcon" },
    "./client": { call: (command, args) => new Promise((resolve, reject) => calls.push({ command, args, resolve, reject })) },
  });
  const { ToneLtmChartMap } = load(pane + "ToneLtmChartMap.tsx");
  const inputRuntime = load("src/features/source/inputBuffers.ts");
  const { useDocumentStore: store } = load("src/stores/documentStore.ts").createDocumentStore();
  const a = "D:/tone_groupltm_Param_1.h", b = "D:/tone_groupltm_Param_2.h";
  store.getState().open(a, text, 1);
  store.getState().open(b, text.replace("1234", "9876"), 1);
  const draft = (path = a) => store.getState().sessions[path].draft;
  const bindings = path => ({ filePath: path, importRevision: 1, sessionId: draft(path).sessionId, revision: draft(path).version,
    resolveFilePath: path, text: draft(path).text, savedText: draft(path).savedText, getText: () => draft(path).text,
    onPatch: patch => { try { store.getState().patch(path, patch); patches.push(patch); return true; } catch { return false; } },
    onSave: async () => {
      await inputRuntime.flushSourceInputs();
      writes.push(draft(path).text);
      store.getState().saved(path, draft(path));
    }, onSourceJump: (...args) => jumps.push(args), onTextChange: () => false,
  });
  const page = mount();
  return { a, b, calls, jumps, writes, patches, draft, store, inputRuntime, mount, bindings,
    render(overrides = {}, path = a) { return page.render(ToneLtmChartMap, { filePath: path, sourceEditor: bindings(path), sourceFailed: false,
      tomlData: { SW_LTM_block_ct_result_0_4: "1235", sw_ltm_lv: "79" }, imageDataPending: false, ...overrides }); },
    async parsed(path = a) { calls.at(-1).resolve(fixtureFields(draft(path).text)); await tick(); },
    dispose() { unmount.reverse().forEach(fn => fn()); assert.equal(inputRuntime.sourceInputBufferCount(), 0); },
  };
}

const named = (tree, type) => nodes(tree, node => node.type?.name === type);
const cell = (tree, label) => named(tree, "EditableNumberTableCell").find(node => node.props.ariaLabel === label);
const clickSave = (tree, mount) => mount.render(named(tree, "FaceTableSaveButton")[0].type, named(tree, "FaceTableSaveButton")[0].props).props.onClick();
const hasText = (tree, fragment) => nodes(tree, node => [node.props?.children].flat(Infinity)
  .filter(child => typeof child === "string" || typeof child === "number").join("").includes(fragment)).length > 0;
const typeValue = (mount, cell, value) => {
  const input = nodes(mount.render(cell.type, cell.props), node => node.type === "input")[0].props;
  input.onFocus(); input.onChange({ target: { value } });
  return input;
};

const { projectLtmParameters, readLtmExif, interpolateLtmLv, ltmVersionMismatch, isLtmEditValue } = tsModuleRuntime()(feature);
test("LTM keeps exact field identity, numeric indices, gaps and zeros", () => {
  const fields = [field("[3][2].0", "1234"), field("[3][3].13", "1113"), field("[3][3].1", "1101"),
    field("[3][4].10", "4610"), field("[3][4].2", "4402"), field("[3][5].0", "502"), field("[3][6].0", "0"),
    field("[3][7].0", "0"), field("[3][8].7", "1707"), field("[3][8][0].0", "ignored"), field("[3][80].0", "ignored")];
  const rows = projectLtmParameters(fields);
  assert.equal(rows.param_version[0], fields[0]);
  assert.equal(rows.lct_multiplier.length, 14);
  assert.deepEqual(rows.lct_multiplier.slice(0, 3), [null, fields[2], null]);
  assert.equal(rows.lct_multiplier[13], fields[1]);
  assert.equal(rows.contrast_strength_lct[10], fields[3]);
  assert.equal(rows.contrast_strength_lct[2], fields[4]);
  assert.equal(rows.contrast_strength_y[0], fields[5]);
  assert.equal(rows.use_predicted_ct[0], fields[6]);
  assert.equal(rows.predicted_wb_gain[0], fields[7]);
  assert.equal(rows.predicted_wb_gain_lv[7], fields[8]);
  assert.equal(rows.predicted_wb_gain_lv[0], null);
  assert.equal(projectLtmParameters([field("[3][0].0", "7"), field("[3][7].1", "1"), field("[3][2].0", " ")]), null);
  assert.ok(isLtmEditValue("-4"));
  assert.ok(["08", "3.4", "a", "9007199254740992"].every(value => !isLtmEditValue(value)));
});

test("the EXIF and LV model handles fractional, exact, clamped and missing nodes without inventing zeros", () => {
  const data = { sw_ltm_block_ct_result_0_4: "01234", SW_LTM_lv: "79" };
  assert.deepEqual(readLtmExif(data, false), { version: "01234", rawLv: 79, lv: 7.9 });
  assert.deepEqual(readLtmExif(data, true), { version: null, rawLv: null, lv: null });
  assert.deepEqual(readLtmExif({ SW_LTM_lv: "79x" }, false), { version: null, rawLv: null, lv: null });
  assert.equal(ltmVersionMismatch("01234", "1234"), false);
  assert.equal(ltmVersionMismatch("1235", "1234"), true);
  assert.equal(ltmVersionMismatch(null, "1234"), false);
  const row = Array.from({ length: 14 }, (_, index) => ({ value: String(index * 100) }));
  assert.deepEqual(interpolateLtmLv(row, 7.9), { lower: 7, upper: 8, value: 790 });
  assert.deepEqual(interpolateLtmLv(row, 7), { lower: 7, upper: 7, value: 700 });
  assert.deepEqual(interpolateLtmLv(row, -1), { lower: 0, upper: 0, value: 0 });
  assert.deepEqual(interpolateLtmLv(row, 13.9), { lower: 13, upper: 13, value: 1300 });
  row[8] = null;
  assert.deepEqual(interpolateLtmLv(row, 7.9), { lower: 7, upper: 8, value: null });
});

test("LTM shows EXIF beside the version and two independent interpolation results without rereading on image selection", async () => {
  const h = harness();
  try {
    assert.ok(hasText(h.render({ filePath: "", sourceEditor: null }), "tone_ltm.select_header"));
    assert.equal(h.calls.length, 0);
    h.render(); await h.parsed();
    const tree = h.render();
    assert.deepEqual(h.calls.map(({ command, args }) => [command, args]), [["cpp_get_fields_at_path", { path: h.a, query: "[3]" }]]);
    for (const label of ["EXIF.param_version", "1235", "tone_ltm.version_mismatch", "SW_LTM_lv", "7.9",
      "tone_ltm.interpolation:190", "tone_ltm.interpolation:480", "LV13"]) assert.ok(hasText(tree, label), label);
    assert.equal(cell(tree, "param_version").props.value, "1234");
    assert.equal(cell(tree, "predicted_wb_gain").props.value, "0");
    assert.deepEqual(nodes(tree, n => n.props?.["data-ltm-active"]).map(n => n.props["data-ltm-field"]),
      ["[3][3].7", "[3][3].8", "[3][8].7", "[3][8].8"]);
    const pending = h.render({ imageDataPending: true });
    assert.equal(hasText(pending, "1235"), false);
    assert.equal(hasText(pending, "tone_ltm.version_mismatch"), false);
    assert.equal(nodes(pending, n => n.props?.["data-ltm-active"]).length, 0);
    assert.equal(h.calls.length, 1);
  } finally { h.dispose(); }
});

test("LTM headers lead with titles and one responsive grid keeps each LV label attached to its input", async () => {
  const h = harness();
  try {
    h.render(); await h.parsed(); const tree = h.render();
    const section = title => nodes(tree, node => node.type === "section" && node.props["aria-label"] === title)[0];
    for (const [title, label] of [["High_Light_Recovery_Strength", "lct_multiplier"], ["Raw_Clip_Protection_LV", "predicted_wb_gain_lv"]]) {
      const [header, rows] = section(title).props.children;
      assert.equal(header.props.children[0].props.children, title);
      assert.ok(hasText(header.props.children[1], "SW_LTM_lv"));
      assert.ok(hasText(header.props.children[1], "tone_ltm.interpolation"));
      const grids = nodes(rows, node => node.props.className === "isp7s-ltm-values");
      assert.equal(grids.length, 1);
      const values = grids[0].props.children;
      assert.equal(values.length, 14);
      assert.ok(hasText(values[7], "LV7"));
      assert.equal(cell(values[7], `${label}[7]`).props.value, label === "lct_multiplier" ? "100" : "300");
    }
    const [rawHeader, rawBody] = section("Raw_Clip_Protection").props.children;
    assert.equal(rawHeader.props.children[0].props.children, "Raw_Clip_Protection");
    assert.ok(hasText(rawHeader, "tone_ltm.wb_gain_hint"));
    assert.equal(hasText(rawBody, "tone_ltm.wb_gain_hint"), false);
  } finally { h.dispose(); }

  const css = postcss.parse(readFileSync(new URL("../../src/views/mtk/isp7s/isp7s.css", import.meta.url), "utf8"));
  const grids = [];
  css.walkRules(".isp7s-ltm-values", rule => {
    grids.push({ query: rule.parent.params, columns: rule.nodes.find(decl => decl.prop === "grid-template-columns").value });
  });
  assert.deepEqual(grids.map(grid => grid.columns.match(/repeat\((auto-fit|\d+),/)[1]), ["auto-fit", "7", "14"]);
  assert.ok(grids.slice(1).every(grid => grid.query.startsWith("isp7s-ltm (min-width:")));
});

test("typing into LTM and clicking Save flushes the shared input buffer and writes the canonical draft", async () => {
  const h = harness(), inputMount = h.mount(), saveMount = h.mount();
  try {
    h.render(); await h.parsed();
    const version = cell(h.render(), "param_version");
    assert.equal(named(h.render(), "FaceTableSaveButton")[0].props.dirty, false);
    typeValue(inputMount, version, "1235");
    let tree = h.render();
    assert.equal(named(tree, "FaceTableSaveButton")[0].props.dirty, true);
    clickSave(tree, saveMount); await tick();
    tree = h.render();
    assert.equal(h.patches.length, 1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0], text.replace("1234", "1235"));
    assert.equal(cell(tree, "param_version").props.value, "1235");
    assert.equal(hasText(tree, "tone_ltm.version_mismatch"), false);
    assert.equal(named(tree, "FaceTableSaveButton")[0].props.dirty, false);
    assert.equal(version.props.onCommit("1111"), false, "stale render cannot overwrite accepted edits");
    assert.equal(h.calls.length, 1, "accepted decimal-only changes and Save keep the current projection");
  } finally { h.dispose(); }
});

test("right-click waits for pending edits then selects the exact repeated token at its new UTF-8 column", async () => {
  const h = harness(), inputMount = h.mount();
  try {
    h.render(); await h.parsed(); const tree = h.render();
    const contextMenu = nodes(tree, n => n.props?.["data-ltm-field"] === "[3][3].1")[0].props.onContextMenu;
    const first = cell(tree, "lct_multiplier[0]");
    typeValue(inputMount, first, "invalid");
    let prevented = 0;
    contextMenu({ preventDefault() { prevented++; } });
    await tick();
    assert.equal(h.jumps.length, 0);
    assert.equal(h.patches.length, 0);
    typeValue(inputMount, first, "7000");
    contextMenu({ preventDefault() { prevented++; } });
    await tick();
    assert.equal(prevented, 2);
    assert.equal(h.patches.length, 1);
    const [[label, spec, details]] = h.jumps;
    assert.equal(label, "LTM.lct_multiplier[1]");
    assert.deepEqual(spec.paths, ["[3][3].1"]);
    const { line, ordinal, columnStart, columnEnd } = details.selection;
    const actualLine = h.draft().text.split("\n")[line - 1];
    assert.equal(ordinal, 1);
    assert.equal(columnStart, encoded(actualLine.slice(0, actualLine.indexOf(", 7") + 2)).length);
    assert.equal(new TextDecoder().decode(encoded(actualLine).slice(columnStart, columnEnd)), "7");
    const update = cell(h.render(), "lct_multiplier[7]");
    const input = typeValue(h.mount(), update, "300");
    input.onBlur(); await tick();
    const changed = h.render();
    assert.ok(hasText(changed, "tone_ltm.interpolation:210"));
    assert.ok(hasText(changed, "tone_ltm.interpolation:480"), "the other table remains independent");
    assert.equal(h.calls.length, 1);
  } finally { h.dispose(); }
});

test("right-click cannot publish a queued source selection after the visible LTM document changes", async () => {
  const h = harness();
  let unregister;
  try {
    h.render(); await h.parsed();
    const version = nodes(h.render(), n => n.props?.["data-ltm-field"] === "[3][2].0")[0];
    let acknowledge, pending = true;
    unregister = h.inputRuntime.registerSourceInput({ pending: () => pending, composing: () => false,
      flush: () => new Promise(resolve => { acknowledge = () => { pending = false; resolve(true); }; }) });
    version.props.onContextMenu({ preventDefault() {} });
    assert.equal(typeof acknowledge, "function");
    h.render({}, h.b);
    acknowledge(); await tick();
    assert.equal(h.jumps.length, 0);
  } finally { unregister?.(); h.dispose(); }
});

test("LTM rejects old file reads and stale edits; structural revisions wait for the current parser handle", async () => {
  const h = harness();
  try {
    h.render(); h.render({}, h.b); await h.parsed(h.b);
    h.calls[0].resolve(fixtureFields(text)); await tick();
    const tree = h.render({}, h.b), version = cell(tree, "param_version");
    assert.equal(version.props.value, "9876");
    assert.equal(h.calls.length, 2);
    const changed = h.bindings(h.b), newText = changed.text.replace("中文", "structural update");
    const sourceEditor = { ...changed, text: newText, revision: changed.revision + 1, resolveFilePath: "draft-handle" };
    assert.equal(cell(h.render({ sourceEditor }, h.b), "param_version"), undefined);
    assert.equal(version.props.onCommit("1000"), false);
    assert.equal(h.calls[2].args.path, "draft-handle");
    h.calls[2].reject(Error("private detail")); await tick();
    assert.ok(hasText(h.render({ sourceEditor }, h.b), "tone_ltm.read_failed"));
    assert.equal(hasText(h.render({ sourceEditor }, h.b), "private detail"), false);
  } finally { h.dispose(); }
});
