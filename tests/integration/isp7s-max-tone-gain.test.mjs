import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import { createRequire } from "node:module";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
const rawThd = tsModuleRuntime({ "@/locales/i18n": { i18n: { t: key => key } } })("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx").ThdTable;
const renderThd = element => rawThd(element.props);

const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
const text = node => {
  if (Array.isArray(node)) return node.map(text).join("");
  if (node === null || node === undefined || typeof node === "boolean") return "";
  return typeof node === "object" ? text(node.props?.children) : String(node);
};
function runtime(imports = {}) {
  let index = 0, dirty = false, disposed = false, lateWrites = 0;
  const slots = [], effects = [];
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { if (disposed) lateWrites++; const next = typeof value === "function" ? value(slots[at]) : value;
        if (!Object.is(next, slots[at])) { slots[at] = next; dirty = true; } }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) slots[at] = { deps, value: fn() }; return slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(fn, deps) { const at = index++, old = effects[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) {
      old?.cleanup?.(); effects[at] = { deps, pending: fn }; } },
  };
  react.useLayoutEffect = react.useEffect;
  return { load: tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? key + ":" + JSON.stringify(params) : key }) },
    "@fluentui/react-components": Object.fromEntries(["Button", "Badge", "Dropdown", "Option"].map(name => [name, name])),
    "@fluentui/react-icons": new Proxy({}, { get: (_, name) => String(name) }),
    "@/services/sourceTransitions": { runSourceNavigation: async action => { action(); return true; } },
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" }, ...imports }),
    render(view, props) {
      for (let i = 0; i < 16; i++) {
        index = 0; dirty = false; const tree = view(props);
        effects.forEach(effect => { if (effect?.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
        if (!dirty) return tree;
      }
      throw Error("gain fixture render loop");
    }, dispose() { disposed = true; effects.forEach(effect => { effect?.cleanup?.(); if (effect) delete effect.cleanup; }); }, get lateWrites() { return lateWrites; } };
}

const readOnlyUi = () => tsModuleRuntime({ "@/locales/i18n": { i18n: { t: key => key } } });
const model = () => tsModuleRuntime()("src/features/mtk/isp7s/ae/maxToneGain.ts");
const fields = (values, path = "[4][306]") => values.map((value, index) => ({ path: `${path}.${index}`, value: String(value), line: 1, column_start: index * 4,
  column_end: index * 4 + String(value).length, index, depth: 1, comment: "", value_type: "number" }));

test("MaxToneGain reads exact source array indexes, preserving zeroes and ignoring only capacity beyond displayed BV rows", () => {
  const api = model();
  assert.equal(api.MAX_TONE_GAIN_PATH, "[4][306]");
  const input = fields([100, 0, 300, 9999]);
  assert.deepEqual(api.maxToneGainValues([...input].reverse()), [100, 0, 300, 9999]);
  assert.deepEqual(api.interpolateMaxToneGain([-100, 0, 100], api.maxToneGainValues(input), 50), { value: 150, rows: [1, 2] });
  assert.deepEqual(api.interpolateMaxToneGain([-100, 0, 100], [100, 0, 300], 0), { value: 0, rows: [1] });
  assert.deepEqual(api.interpolateMaxToneGain([-100, 0, 100], [100, 0, 300], -999), { value: 100, rows: [0] });
  assert.deepEqual(api.interpolateMaxToneGain([-100, 0, 100], [100, 0, 300], 999), { value: 300, rows: [2] });
  assert.equal(api.interpolateMaxToneGain([100, 0, -100], [300, 0, 100], 25).value, 75);
  assert.ok(Math.abs(api.interpolateMaxToneGain([0, 30], [1000, 2000], 10).value - 4000 / 3) < 1e-9);
  assert.deepEqual(api.interpolateMaxToneGain([0], [0], 25), { value: 0, rows: [0] });
});

test("MaxToneGain never replaces absent or malformed values with zero or interpolates ambiguous BV axes", () => {
  const api = model();
  assert.deepEqual(api.maxToneGainValues([]), []);
  for (const values of [[], [100], [100, NaN], [Infinity, 0]]) assert.ok(Number.isNaN(api.interpolateMaxToneGain([0, 100], values, 50).value));
  for (const rows of [[], [0, 0], [0, NaN], [0, Infinity], Array(65).fill(0)]) {
    assert.ok(Number.isNaN(api.interpolateMaxToneGain(rows, [100, 200], 0).value));
  }
  assert.ok(Number.isNaN(api.interpolateMaxToneGain([0, 100], [0, 0], NaN).value));
  assert.throws(() => api.maxToneGainValues(fields([100, "MACRO"])), /invalid/);
  const wrongPath = fields([100, 200]); wrongPath[0].path = "[4][305].0";
  assert.throws(() => api.maxToneGainValues(wrongPath), /invalid/);
  const duplicate = fields([100, 200]); duplicate[1].path = "[4][306].0";
  assert.throws(() => api.maxToneGainValues(duplicate), /invalid/);
  assert.throws(() => api.maxToneGainValues(fields(Array(65).fill(0))), /invalid/);
});

test("Middle/Face 306 and Dark 305 gain arrays keep distinct exact source paths and valid zeros", () => {
  const api = model();
  assert.equal(api.DARK_TONE_MAX_GAIN_PATH, "[4][305]");
  const dark = fields([800, 0, 1600], api.DARK_TONE_MAX_GAIN_PATH);
  assert.deepEqual(api.maxToneGainValues([...dark].reverse(), api.DARK_TONE_MAX_GAIN_PATH), [800, 0, 1600]);
  assert.deepEqual(api.maxToneGainValues([], api.DARK_TONE_MAX_GAIN_PATH), []);
  assert.throws(() => api.maxToneGainValues(dark), /invalid/);
  assert.throws(() => api.maxToneGainValues(fields([1, 2]), api.DARK_TONE_MAX_GAIN_PATH), /invalid/);
  assert.throws(() => api.maxToneGainValues(fields(["MACRO"], api.DARK_TONE_MAX_GAIN_PATH), api.DARK_TONE_MAX_GAIN_PATH), /invalid/);
});

test("gainPath switches on the same source isolate previous columns and late reads", async () => {
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise(resolve => gates.push({ path, query, resolve })) } });
  const hook = r.load("src/views/mtk/isp7s/ImagePane/useMaxToneGain.ts").useMaxToneGain;
  const middle = { enabled: true, filePath: "fixture.h", resolvePath: "snapshot:fixture", sourceRevision: 1, pending: false, gainPath: "[4][306]" };
  const dark = { ...middle, gainPath: "[4][305]" };
  try {
    r.render(hook, middle); gates[0].resolve(fields([100, 200])); await tick();
    assert.deepEqual(r.render(hook, middle).values, [100, 200]);
    assert.deepEqual(r.render(hook, dark).values, []); assert.equal(gates[1].query, "[4][305]");
    assert.deepEqual(r.render(hook, middle).values, [100, 200]); assert.equal(gates.length, 2);
    r.render(hook, dark); gates[1].resolve(fields([999], "[4][305]")); await tick();
    assert.deepEqual(r.render(hook, dark).values, [], "a cancelled previous path read cannot publish into the latest column");
    gates[2].resolve(fields([700, 0], "[4][305]").reverse()); await tick();
    assert.deepEqual(r.render(hook, dark).values, [700, 0]);
    const invalid = { ...dark, sourceRevision: 2 }; r.render(hook, invalid);
    gates[3].resolve(fields([300, 400])); await tick();
    assert.equal(r.render(hook, invalid).error, true); assert.deepEqual(r.render(hook, invalid).values, []);
  } finally { r.dispose(); }
});

test("single-column reads honor caller enablement and isolate file/capability/revision/pending/unmount state", async () => {
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise((resolve, reject) => gates.push({ path, query, resolve, reject })) } });
  const hook = r.load("src/views/mtk/isp7s/ImagePane/useMaxToneGain.ts").useMaxToneGain;
  const props = { enabled: false, filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, pending: false };
  try {
    assert.equal(r.render(hook, props).loading, false); assert.equal(gates.length, 0);
    const enabled = { ...props, enabled: true };
    assert.equal(r.render(hook, enabled).loading, true); assert.deepEqual(gates.map(g => [g.path, g.query]), [["snapshot:A", "[4][306]"]]);
    gates[0].resolve([...fields([10, 20, 30])].reverse()); await tick();
    assert.deepEqual(r.render(hook, enabled).values, [10, 20, 30]);
    r.render(hook, props); r.render(hook, enabled); assert.equal(gates.length, 1, "the same settled source column is retained across layout toggles");
    const pending = { ...enabled, resolvePath: null, pending: true };
    assert.deepEqual(r.render(hook, pending).values, []); assert.equal(gates.length, 1);
    const b = { ...enabled, filePath: "B.h", resolvePath: "snapshot:B" };
    r.render(hook, b); const c = { ...b, sourceRevision: 2, resolvePath: "snapshot:C" }; r.render(hook, c);
    assert.equal(gates.length, 3); gates[1].resolve(fields([999])); await tick();
    assert.deepEqual(r.render(hook, c).values, []);
    gates[2].resolve(fields([0, 0])); await tick(); assert.deepEqual(r.render(hook, c).values, [0, 0]);
    const error = { ...c, sourceRevision: 3 }; r.render(hook, error); gates[3].reject(Error("fixture read failure")); await tick();
    assert.equal(r.render(hook, error).error, true); assert.deepEqual(r.render(hook, error).values, []);
    const absent = { ...c, sourceRevision: 4 }; r.render(hook, absent); gates[4].resolve([]); await tick();
    assert.deepEqual(r.render(hook, absent).values, []); assert.equal(r.render(hook, absent).error, false);
    const malformed = { ...c, sourceRevision: 5 }; r.render(hook, malformed); gates[5].resolve(fields(["MACRO"])); await tick();
    assert.equal(r.render(hook, malformed).error, true);
    r.render(hook, { ...c, sourceRevision: 6 }); r.dispose(); gates[6].resolve(fields([88])); await tick();
    assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("the selected single BV grid owns MaxToneGain interpolation, leading MaxGain cells and fourth-band result; grid mode stays unchanged", async () => {
  let response = fields([100, 200, 300]); const calls = [];
  const tables = new Map([[304, [-100, 0, 100]], [344, [0, 100]], [349, [0, 200]], [354, [0, 300]]]
    .map(([path, rows]) => [`[4][${path}]`, { bv: rows, b2d: [0], values: rows.map(() => [1000]) }]));
  const r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { calls.push([path, query]); return query === "[4][306]" ? response : fields([700, 800, 900], query); } },
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables.get(paths.values) ?? null, loading: false, error: null }) } });
  const view = r.load("src/views/mtk/isp7s/ImagePane/CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "fixture.h", resolvePath: "snapshot:fixture", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "50", AE_TAG_DRV6_M2D: "" }, imageDataPending: false };
  const parent = tree => nodes(tree, n => n.type === "section" && n.props["aria-label"] === "Face Tuning")[0];
  const toggle = tree => nodes(parent(tree).props.children[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0];
  const output = tree => text(nodes(parent(tree).props.children[3], n => n.props?.className === "isp7s-max-tone-gain-result")[0]);
  try {
    r.render(view, props); await tick(); let tree = r.render(view, props); assert.equal(calls.length, 2);
    toggle(tree).props.onClick(); tree = r.render(view, props); await tick(); tree = r.render(view, props);
    for (const [index, result] of [[0, "250.0"], [1, "150.0"], [2, "125.0"], [3, "116.7"]]) {
      nodes(parent(tree).props.children[0], n => n.type === "Dropdown")[0].props.onOptionSelect({}, { optionValue: String(index) }); tree = r.render(view, props);
      assert.ok(output(tree).includes(result)); assert.equal(calls.length, 2);
      const element = nodes(parent(tree).props.children[2], n => n.type?.type?.name === "ThdTable")[0], rendered = renderThd(element);
      const headers = nodes(rendered, n => n.type === "th" && n.props.scope === "col");
      assert.equal(headers[0].props.children, "MaxGain"); assert.equal(headers[0].props.className, "isp7s-max-tone-gain");
      assert.equal(headers[1].props.className, "isp7s-thd-corner");
      const cells = nodes(rendered, n => n.type === "td" && n.props.className === "isp7s-max-tone-gain");
      assert.deepEqual(cells.map(cell => cell.props.children), index === 0 ? ["100", "200", "300"] : ["100", "200"]);
      assert.ok(cells.slice(0, index === 0 ? 1 : 0).every(cell => !cell.props["data-active"]));
    }
    tree = r.render(view, { ...props, imageDataPending: true }); assert.ok(output(tree).includes("—"));
    tree = r.render(view, props); response = [];
    const absent = { ...props, sourceRevision: 2 }; r.render(view, absent); await tick(); tree = r.render(view, absent);
    assert.ok(output(tree).includes("—")); assert.equal(nodes(parent(tree), n => n.props?.role === "alert").length, 0);
    let element = nodes(parent(tree).props.children[2], n => n.type?.type?.name === "ThdTable")[0];
    assert.ok(nodes(renderThd(element), n => n.type === "td" && n.props.className === "isp7s-max-tone-gain").every(cell => cell.props.children === "—"));
    response = fields(["BAD"]); const invalid = { ...props, sourceRevision: 3 }; r.render(view, invalid); await tick(); tree = r.render(view, invalid);
    assert.ok(output(tree).includes("—")); assert.ok(nodes(parent(tree).props.children[3], n => n.props?.role === "alert")[0].props.children.includes("[4][306]"));
    assert.equal(nodes(parent(tree).props.children[2], n => n.type?.type?.name === "ThdTable").length, 1, "a bad gain column does not remove the existing threshold table");
    toggle(tree).props.onClick(); tree = r.render(view, invalid);
    assert.equal(output(tree), ""); assert.equal(nodes(parent(tree).props.children[2], n => n.type?.type?.name === "ThdTable").length, 4);
    assert.ok(nodes(parent(tree).props.children[2], n => n.type?.type?.name === "ThdTable").every(table => table.props.maxToneGain === undefined));
  } finally { r.dispose(); }
});

test("Middle and Dark prepend compact MaxGain columns, reuse 306 with Face, and keep threshold grids on gain errors", async () => {
  const calls = [], tables = new Map([
    [289, [0, 100]], [320, [0, 100]], [294, [0, 100, 200]], [299, [0, 200]], [304, [-100, 0, 100]],
  ].map(([path, bv]) => [`[4][${path}]`, { bv, b2d: [0, 100], values: bv.map(() => [10, 20]) }]));
  let middleFields = fields([100, 200, 300, 9999]), failDark = false;
  const r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]);
    if (query === "[4][306]") return middleFields;
    assert.equal(query, "[4][305]");
    if (failDark) throw Error("fixture dark read failure");
    return fields([700, 0, 9999], query);
  } }, "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables.get(paths.values) ?? null, loading: false, error: null }) } });
  const view = r.load("src/views/mtk/isp7s/ImagePane/CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "fixture.h", resolvePath: "snapshot:fixture", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "50", AE_TAG_DRV6_B2M: "50", AE_TAG_DRV6_B2D: "50" }, imageDataPending: false };
  const section = (tree, title) => nodes(tree, n => n.type === "section" && n.props["aria-label"] === title)[0];
  const table = (tree, title) => nodes(section(tree, title), n => n.type?.type?.name === "ThdTable")[0];
  const gainCells = element => nodes(renderThd(element), n => n.type === "td" && n.props.className === "isp7s-max-tone-gain");
  try {
    r.render(view, props); await tick(); let tree = r.render(view, props);
    assert.deepEqual(calls.map(call => call[1]), ["[4][306]", "[4][305]"]);
    for (const [title, values] of [["Middle Tone", ["100", "200", "300"]], ["Dark Tone", ["700", "0"]]]) {
      const element = table(tree, title), rendered = renderThd(element);
      assert.equal(element.props.compact, true);
      const headers = nodes(rendered, n => n.type === "th" && n.props.scope === "col");
      assert.equal(headers[0].props.children, "MaxGain"); assert.equal(headers[1].props.className, "isp7s-thd-corner");
      assert.deepEqual(nodes(rendered, n => n.type === "col").slice(0, 2).map(col => col.props.style.width), [60, 48]);
      assert.deepEqual(gainCells(element).map(cell => cell.props.children), values);
      assert.deepEqual(element.props.maxToneGain.activeRows, [0, 1]);
    }
    assert.equal(table(tree, "Bright Tone").props.maxToneGain, undefined);
    assert.equal(table(tree, "Bright Tone Ctrl").props.maxToneGain, undefined);
    assert.equal(table(tree, "Bright Tone").props.compact, false); assert.equal(table(tree, "Bright Tone Ctrl").props.compact, false);
    const summary = text(section(tree, "Middle Tone").props.children[1]);
    nodes(section(tree, "Face Tuning"), n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0].props.onClick();
    tree = r.render(view, props);
    assert.equal(calls.length, 2, "Face single mode reuses the already read Middle 306 column");
    assert.equal(table(tree, "Face THD").props.maxToneGain.values, table(tree, "Middle Tone").props.maxToneGain.values);
    assert.notEqual(table(tree, "Face THD").props.compact, true, "Face single mode retains its existing 76px axis/gain columns");
    tree = r.render(view, { ...props, imageDataPending: true });
    for (const title of ["Middle Tone", "Dark Tone", "Face THD"]) assert.deepEqual(table(tree, title).props.maxToneGain.activeRows, []);
    failDark = true; const failed = { ...props, sourceRevision: 2 }; r.render(view, failed); await tick(); tree = r.render(view, failed);
    assert.equal(nodes(section(tree, "Middle Tone"), n => n.props?.role === "alert").length, 0);
    assert.ok(text(nodes(section(tree, "Dark Tone"), n => n.props?.role === "alert")[0]).includes("[4][305]"));
    assert.ok(gainCells(table(tree, "Dark Tone")).every(cell => cell.props.children === "—"));
    assert.deepEqual(table(tree, "Dark Tone").props.values, [[10, 20], [10, 20]], "gain failure does not erase DT_THD data");
    failDark = false; middleFields = []; const absent = { ...props, sourceRevision: 3 }; r.render(view, absent); await tick(); tree = r.render(view, absent);
    assert.ok(gainCells(table(tree, "Middle Tone")).every(cell => cell.props.children === "—"));
    assert.deepEqual(gainCells(table(tree, "Dark Tone")).map(cell => cell.props.children), ["700", "0"]);
    assert.equal(text(section(tree, "Middle Tone").props.children[1]), summary, "MT_THD never consumes the added gain column");
    assert.equal(nodes(section(tree, "Middle Tone"), n => n.props?.role === "alert").length, 0);
  } finally { r.dispose(); }
});

test("Middle and Dark show independent BV-only MaxGain results in their note bands without changing THD or Face selection", async () => {
  const tables = new Map([[289, [0, 30]], [320, [0, 30]], [294, [0, 30, 100]], [299, [0, 100]], [304, [0, 100]], [344, [0, 200]]]
    .map(([path, bv]) => [`[4][${path}]`, { bv, b2d: [0, 100], values: bv.map(() => [10, 20]) }]));
  const calls = [], r = runtime({
    "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { calls.push([path, query]); return fields(query === "[4][306]" ? [1000, 2000, 4000, 9999] : [200, 800, 9999], query); } },
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables.get(paths.values) ?? null, loading: false, error: null }) },
  });
  const view = r.load("src/views/mtk/isp7s/ImagePane/CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "fixture.h", resolvePath: "snapshot:fixture", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "10", AE_TAG_DRV6_B2M: "50", AE_TAG_DRV6_B2D: "50", AE_TAG_DRV6_M2D: "50" }, imageDataPending: false };
  const section = (tree, title) => nodes(tree, n => n.type === "section" && n.props["aria-label"] === title)[0];
  const result = (tree, title) => nodes(section(tree, title), n => n.props?.className === "isp7s-max-tone-gain-result");
  const expect = (tree, middle, dark) => {
    for (const [title, value] of [["Middle Tone", middle], ["Dark Tone", dark]]) {
      assert.equal(result(tree, title).length, 1);
      assert.equal(text(result(tree, title)[0]), `isp7s.cae.max_gain_result:${JSON.stringify({ value })}`);
      const note = nodes(section(tree, title), n => n.props?.role === "note")[0];
      assert.equal(nodes(note, n => n.props?.className === "isp7s-max-tone-gain-result").length, 1);
      assert.ok(text(note).includes("isp7s.hs_thd.read_only"), "the original instruction stays below the result");
    }
  };
  try {
    let tree = r.render(view, props); expect(tree, "—", "—"); await tick(); tree = r.render(view, props);
    expect(tree, "1333.3", "260.0");
    for (const title of ["Bright Tone", "Bright Tone Ctrl", "Face Tuning"]) assert.equal(result(tree, title).length, 0);
    const summaries = ["Middle Tone", "Dark Tone"].map(title => text(section(tree, title).props.children[1]));
    assert.match(summaries[0], /MT_THD:—\|15\.0/); assert.match(summaries[1], /DT_THD:—\|15\.0/);
    tree = r.render(view, { ...props, tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "10" } });
    expect(tree, "1333.3", "260.0");
    for (const [bv, middle, dark] of [["0", "1000.0", "200.0"], ["30", "2000.0", "380.0"], ["-999", "1000.0", "200.0"], ["9999", "4000.0", "800.0"]]) {
      tree = r.render(view, { ...props, tomlData: { ...props.tomlData, AE_TAG_FACE_20_REAL_BV_X1000: bv } }); expect(tree, middle, dark);
    }
    tree = r.render(view, { ...props, imageDataPending: true }); expect(tree, "—", "—");
    tree = r.render(view, { ...props, tomlData: { ...props.tomlData, AE_TAG_FACE_20_REAL_BV_X1000: "BAD" } }); expect(tree, "—", "—");
    tree = r.render(view, props);
    nodes(section(tree, "Face Tuning"), n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.layout")[0].props.onClick();
    tree = r.render(view, props); expect(tree, "1333.3", "260.0");
    assert.equal(text(result(tree, "Face Tuning")[0]), "MaxToneGain: 1100.0");
    nodes(section(tree, "Face Tuning"), n => n.type === "Dropdown")[0].props.onOptionSelect({}, { optionValue: "1" });
    tree = r.render(view, props); expect(tree, "1333.3", "260.0");
    assert.equal(text(result(tree, "Face Tuning")[0]), "MaxToneGain: 1050.0");
    assert.deepEqual(["Middle Tone", "Dark Tone"].map(title => text(section(tree, title).props.children[1])), summaries);
    assert.deepEqual(calls.map(call => call[1]), ["[4][306]", "[4][305]"], "rendering the already-calculated result adds no reads");
  } finally { r.dispose(); }
});

test("Middle/Dark gain results reject stale source reads and show dashes for pending, invalid, absent or ambiguous inputs", async () => {
  const tables = new Map([[294, [0, 100]], [299, [0, 100]]].map(([path, bv]) => [`[4][${path}]`, { bv, b2d: [0], values: [[10], [20]] }]));
  const gates = [], r = runtime({
    "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise((resolve, reject) => gates.push({ path, query, resolve, reject })) },
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables.get(paths.values) ?? null, loading: false, error: null }) },
  });
  const view = r.load("src/views/mtk/isp7s/ImagePane/CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "50" }, imageDataPending: false };
  const section = (tree, title) => nodes(tree, n => n.type === "section" && n.props["aria-label"] === title)[0];
  const expect = (tree, middle, dark) => {
    for (const [title, value] of [["Middle Tone", middle], ["Dark Tone", dark]]) {
      const result = nodes(section(tree, title), n => n.props?.className === "isp7s-max-tone-gain-result");
      assert.equal(result.length, 1); assert.equal(text(result[0]), `isp7s.cae.max_gain_result:${JSON.stringify({ value })}`);
    }
  };
  try {
    let tree = r.render(view, props); expect(tree, "—", "—");
    gates[0].resolve(fields([0, 0])); await tick(); tree = r.render(view, props); expect(tree, "0.0", "—");
    gates[1].resolve(fields([100, 300], "[4][305]")); await tick(); tree = r.render(view, props); expect(tree, "0.0", "200.0");
    tree = r.render(view, { ...props, sourcePending: true, resolvePath: null }); expect(tree, "—", "—"); assert.equal(gates.length, 2);
    const b = { ...props, filePath: "B.h", resolvePath: "snapshot:B" }, c = { ...props, filePath: "C.h", resolvePath: "snapshot:C" };
    r.render(view, b); tree = r.render(view, c); expect(tree, "—", "—");
    gates[2].resolve(fields([999, 999])); gates[3].resolve(fields([999, 999], "[4][305]")); await tick(); expect(r.render(view, c), "—", "—");
    gates[4].resolve(fields([1000])); gates[5].resolve(fields(["MACRO"], "[4][305]")); await tick(); tree = r.render(view, c); expect(tree, "—", "—");
    assert.ok(text(nodes(section(tree, "Dark Tone"), n => n.props?.role === "alert")[0]).includes("[4][305]"));
    for (const title of ["Middle Tone", "Dark Tone"]) assert.equal(nodes(section(tree, title), n => n.type?.type?.name === "ThdTable").length, 1);
    const next = { ...c, sourceRevision: 2 }; r.render(view, next);
    gates[6].reject(Error("middle gain read failed")); gates[7].resolve([]); await tick(); tree = r.render(view, next); expect(tree, "—", "—");
    assert.ok(text(nodes(section(tree, "Middle Tone"), n => n.props?.role === "alert")[0]).includes("[4][306]"));
    assert.equal(nodes(section(tree, "Dark Tone"), n => n.props?.role === "alert").length, 0);
    const latest = { ...c, sourceRevision: 3 }; r.render(view, latest);
    gates[8].resolve(fields([10, 30])); gates[9].resolve(fields([100, 300], "[4][305]")); await tick();
    tree = r.render(view, { ...latest, sourceLoadError: "fixture source load failed" }); expect(tree, "—", "—");
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0);
    tree = r.render(view, latest); expect(tree, "20.0", "200.0");
    tables.get("[4][294]").bv = [0, 0]; tree = r.render(view, latest); expect(tree, "—", "200.0");
    r.render(view, { ...latest, sourceRevision: 4 }); r.dispose(); gates.slice(10).forEach(gate => gate.resolve(fields([99, 99], gate.query))); await tick();
    assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("Middle/Dark MaxGain result labels interpolate the formatted value in all five locale resources", async () => {
  const { createInstance } = createRequire(import.meta.url)("i18next");
  const key = "isp7s.cae.max_gain_result";
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(readFileSync(new URL(`../../src-tauri/resources/translations/${locale}.json`, import.meta.url), "utf8"));
    assert.equal(strings[key], "MaxGain: {{value}}");
    const i18n = createInstance(); await i18n.init({ lng: locale, fallbackLng: false, resources: { [locale]: { translation: strings } } });
    for (const value of ["1333.3", "0.0", "—"]) assert.equal(i18n.t(key, { value }), `MaxGain: ${value}`);
  }
});

test("MaxGain precedes BV in colgroup, header and every row without shifting M2D or gain source indexes", () => {
  const view = readOnlyUi()("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx").ThdTable;
  const props = { columns: [1000, 2000], rows: [-100, 100], values: [[1, 2], [3, 4]], rowLabel: "BV", columnLabel: "M2D", activeRows: [], activeColumns: [] };
  const tree = view({ ...props, maxToneGain: { values: [1536, 3072], activeRows: [1] } });
  const cols = nodes(tree, n => n.type === "col");
  assert.deepEqual(cols.slice(0, 2).map(n => n.props.style.width), [76, 76], "MaxGain and the BV/M2D corner share one declared width");
  const headers = nodes(tree, n => n.type === "th" && n.props.scope === "col");
  assert.equal(headers[0].props.children, "MaxGain"); assert.equal(headers[1].props.className, "isp7s-thd-corner");
  assert.deepEqual(headers.slice(2).map(n => n.props.children), ["1000", "2000"]);
  const body = nodes(tree, n => n.type === "tbody")[0];
  const rows = nodes(body, n => n.type === "tr");
  rows.forEach((row, index) => {
    const cells = [row.props.children].flat(Infinity).filter(Boolean);
    assert.equal(cells[0].type, "td"); assert.equal(cells[0].props.className, "isp7s-max-tone-gain");
    assert.equal(cells[0].props.children, ["1536", "3072"][index]);
    assert.equal(cells[0].props["data-active"], index === 1 || undefined);
    assert.equal(cells[1].type, "th"); assert.equal(cells[1].props.scope, "row");
    assert.equal(cells[1].props.children, ["-100", "100"][index]);
    assert.deepEqual(cells.slice(2).map(n => n.props.children), props.values[index].map(String));
  });
  const ordinary = view(props);
  assert.equal(nodes(ordinary, n => n.type === "col")[0].props.style.width, 76);
  assert.equal(nodes(ordinary, n => n.type === "th" && n.props.scope === "col")[0].props.className, "isp7s-thd-corner");
  assert.equal(nodes(ordinary, n => n.props?.className === "isp7s-max-tone-gain").length, 0);
});

test("compact leading MaxGain and BV columns preserve every B2M/B2D matrix and gain source index", () => {
  const view = readOnlyUi()("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx").ThdTable;
  for (const columnLabel of ["B2M", "B2D"]) {
    const commits = [], jumps = [], props = { columns: [1000, 2000], rows: [-100, 100], values: [[1, 2], [3, 4]], rowLabel: "BV", columnLabel,
      compact: true, activeRows: [1], activeColumns: [0], maxToneGain: { values: [0, 3072, 9999], activeRows: [1], editing: {
        cell: index => ({ value: String([0, 3072][index]), field: { path: `gain.${index}` } }),
        commit: (index, value) => { commits.push([index, value]); return true; }, jump: (index, label) => jumps.push([index, label]),
      } } };
    const tree = view(props), cols = nodes(tree, n => n.type === "col"), headers = nodes(tree, n => n.type === "th" && n.props.scope === "col");
    assert.equal(cols.length, 4); assert.deepEqual(cols.slice(0, 2).map(col => col.props.style.width), [60, 48]);
    const layout = nodes(tree, n => n.type === "table")[0].props;
    assert.equal(layout["data-compact"], true);
    assert.equal(layout.style["--isp7s-thd-extra-width"], "60px");
    assert.equal(layout.style["--isp7s-thd-axis-width"], "48px");
    assert.equal(layout.style["--isp7s-thd-column-min-width"], "44px");
    assert.equal(headers[0].props.children, "MaxGain"); assert.equal(headers[1].props.className, "isp7s-thd-corner");
    assert.deepEqual(headers.slice(2).map(n => n.props.children), ["1000", "2000"]);
    nodes(nodes(tree, n => n.type === "tbody")[0], n => n.type === "tr").forEach((row, index) => {
      const cells = [row.props.children].flat(Infinity).filter(Boolean);
      assert.equal(cells[0].props.className, "isp7s-max-tone-gain"); assert.equal(cells[0].props["data-active"], index === 1 || undefined);
      assert.equal(cells[1].props.scope, "row"); assert.equal(cells[1].props.children, ["-100", "100"][index]);
      assert.deepEqual(cells.slice(2).map(n => n.props.children), props.values[index].map(String));
      const input = cells[0].props.children;
      assert.equal(input.props.value, String([0, 3072][index]));
      assert.equal(input.props.onCommit("99"), true); input.props.onSourceJump();
    });
    assert.deepEqual(commits, [[0, "99"], [1, "99"]]); assert.deepEqual(jumps.map(jump => jump[0]), [0, 1]);
  }
});

test("compact width budgets shrink the actual table minimum without clipping overflow or changing other CAE tables", () => {
  const view = readOnlyUi()("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx").ThdTable;
  const rules = new Map();
  postcss.parse(readFileSync(new URL("../../src/views/mtk/isp7s/isp7s.css", import.meta.url), "utf8")).walkRules(rule => {
    rules.set(rule.selector, Object.fromEntries(rule.nodes.filter(node => node.type === "decl").map(node => [node.prop, node.value])));
  });
  assert.equal(rules.get(".isp7s-thd-table")["min-width"], "calc(var(--isp7s-thd-axis-width, 76px) + var(--isp7s-thd-columns) * var(--isp7s-thd-column-min-width, 48px) + var(--isp7s-thd-extra-width, 0px))");
  assert.equal(rules.get(".isp7s-thd-table").width, "100%"); assert.equal(rules.get(".isp7s-thd-table")["table-layout"], "fixed");
  assert.equal(rules.get(".isp7s-thd-table-scroll")["overflow-x"], "auto");
  assert.equal(rules.get(".isp7s-thd-table")["font-size"], "12px", "fit comes from removing spare width, not shrinking text");
  const layout = (columns, compact, gain = true) => {
    const tree = view({ compact, columns: Array.from({ length: columns }, (_, index) => index * 1000), rows: [-8000, 10000],
      values: [Array(columns).fill(1000), Array(columns).fill(2000)], rowLabel: "BV", columnLabel: "B2D", activeRows: [], activeColumns: [],
      maxToneGain: gain ? { values: [0, 3072], activeRows: [] } : undefined });
    const table = nodes(tree, node => node.type === "table")[0], style = table.props.style;
    assert.equal(nodes(tree, node => node.type === "col")[gain ? 1 : 0].props.style.width, Number.parseFloat(style["--isp7s-thd-axis-width"]));
    if (gain) assert.equal(nodes(tree, node => node.type === "col")[0].props.style.width, Number.parseFloat(style["--isp7s-thd-extra-width"]));
    return Number.parseFloat(style["--isp7s-thd-axis-width"]) + style["--isp7s-thd-columns"] * Number.parseFloat(style["--isp7s-thd-column-min-width"]) + Number.parseFloat(style["--isp7s-thd-extra-width"]);
  };
  for (const columns of [2, 5, 8, 64]) {
    assert.equal(layout(columns, true), 108 + columns * 44);
    assert.equal(layout(columns, false), 152 + columns * 48, "Face single keeps the previous minimum");
    assert.equal(layout(columns, false, false), 76 + columns * 48, "ordinary Tone/Face grids remain unchanged");
  }
  assert.equal(layout(8, true), 460); assert.equal(layout(8, false), 536);
  for (const available of [460, 480, 500, 535]) assert.ok(layout(8, true) <= available && available < layout(8, false));
  assert.ok(layout(8, true) > 440, "genuinely narrow cards still scroll rather than clipping the final data column");
});

test("single-mode bottom border, MaxGain corner-style header and green values share semantic theme tokens", () => {
  const { webDarkTheme, webLightTheme } = createRequire(import.meta.url)("@fluentui/react-components");
  const rules = new Map();
  postcss.parse(readFileSync(new URL("../../src/views/mtk/isp7s/isp7s.css", import.meta.url), "utf8")).walkRules(rule => {
    rules.set(rule.selector, Object.fromEntries(rule.nodes.filter(node => node.type === "decl").map(node => [node.prop, node.value])));
  });
  assert.equal(rules.get(".isp7s-thd-table")["border-bottom"], "1px solid var(--normal-sheet-line)");
  assert.equal(rules.get('.isp7s-face-tuning-tables[data-single="true"]:has(.isp7s-thd-table)')["border-bottom"], "0");
  for (const prop of ["background", "color", "font-weight"]) assert.equal(rules.get(".isp7s-thd-table .isp7s-max-tone-gain")[prop], rules.get(".isp7s-thd-table th")[prop]);
  assert.equal(rules.get(".isp7s-thd-table th.isp7s-max-tone-gain").background, rules.get(".isp7s-thd-table .isp7s-thd-corner").background);
  assert.equal(rules.get(".isp7s-thd-table th.isp7s-max-tone-gain").background, "var(--isp7s-thd-corner-background)");
  assert.equal(rules.get(".isp7s-thd-table")["--isp7s-thd-corner-background"], "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))");
  assert.notEqual(webLightTheme.colorBrandBackground2, webDarkTheme.colorBrandBackground2);
  assert.notEqual(webLightTheme.colorNeutralBackground2, webDarkTheme.colorNeutralBackground2, "the shared corner expression resolves from the active theme, not a fixed screenshot color");
  assert.notEqual(rules.get(".isp7s-thd-table th.isp7s-max-tone-gain").background, rules.get(".isp7s-thd-table .isp7s-max-tone-gain").background, "only the name cell changes from green to the corner background");
  assert.ok(rules.has('.isp7s-thd-table td[data-active="true"]:not(.isp7s-max-tone-gain)'), "gain rows retain the header-green background like BV even when active");
  assert.ok(rules.get(".isp7s-thd-table")["min-width"].includes("--isp7s-thd-extra-width"));
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(readFileSync(new URL(`../../src-tauri/resources/translations/${locale}.json`, import.meta.url), "utf8"));
    assert.ok(strings["isp7s.face_tuning.max_tone_gain_failed"].includes("{{path}}"));
  }
});
