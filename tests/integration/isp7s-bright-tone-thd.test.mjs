import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createStore } from "zustand/vanilla";
import postcss from "postcss";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const pane = "src/views/mtk/isp7s/ImagePane/";
const domain = "src/features/mtk/isp7s/ae/brightToneThd.ts";
const tick = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fields = (path, values) => values.map((value, index) => ({ path: `${path}.${index}`, value: String(value), line: index + 1,
  column_start: 0, column_end: String(value).length, depth: 1, index, value_type: "number", comment: "" }));
function fixture() { return { bv: fields("[4][287]", [-1000, 0, 2000]), b2d: fields("[4][288]", [100, 300]), values: fields("[4][289]", [100, 200, 400, 300, 400, 600]) }; }
function controlFixture() { return { bv: fields("[4][318]", [-1000, 2000]), b2d: fields("[4][319]", [100, 300, 500]), values: fields("[4][320]", [10, 20, 30, 40, 50, 60]) }; }
function middleFixture() { return { bv: fields("[4][292]", [-1000, 2000]), b2d: fields("[4][293]", [100, 500]), values: fields("[4][294]", [1000, 1400, 1300, 1700]) }; }
function darkFixture() { return { bv: fields("[4][297]", [-1000, 0, 2000]), b2d: fields("[4][298]", [100, 300]), values: fields("[4][299]", [50, 60, 80, 100, 160, 200]) }; }
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function visibleText(node) {
  if (Array.isArray(node)) return node.map(visibleText).join("");
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  return visibleText(node.props?.children);
}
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
  return { load: tsModuleRuntime({ react, ...imports }), render(view, props) {
    for (let i = 0; i < 12; i++) {
      index = 0; dirty = false; const result = view(props);
      effects.forEach(effect => { if (effect?.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
      if (!dirty) return result;
    }
    throw Error("render did not settle");
  }, dispose() { effects.forEach(effect => effect?.cleanup?.()); disposed = true; }, get lateWrites() { return lateWrites; } };
}

test("Bright Tone loads exact arrays in BV-row / B2D-column source order without transposition", async () => {
  const groups = fixture(), calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { calls.push([path, query]); return Object.values(groups).find(entries => entries[0].path.startsWith(query + ".")); } } });
  const table = await load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable("snapshot:current");
  assert.deepEqual(calls, [["snapshot:current", "[4][287]"], ["snapshot:current", "[4][288]"], ["snapshot:current", "[4][289]"]]);
  assert.deepEqual(table.bv, [-1000, 0, 2000]); assert.deepEqual(table.b2d, [100, 300]);
  assert.deepEqual(table.values, [[100, 200], [400, 300], [400, 600]]);
  const model = load(domain);
  // Parser order is not trusted: stable array indices, not response order, own cells.
  assert.deepEqual(model.buildBrightToneThdTable([...groups.bv].reverse(), groups.b2d, [...groups.values].reverse()), table);
});

test("Bright Tone Ctrl requests only 318/319/320 and fills its own row-major table", async () => {
  const groups = controlFixture(), calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return Object.values(groups).find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain);
  assert.equal(model.BRIGHT_TONE_CTRL_THD_RECORDED_KEY, "AE_TAG_MTV6_MAINT_THD");
  const table = await load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable("snapshot:ctrl", model.BRIGHT_TONE_CTRL_THD_PATHS);
  assert.deepEqual(calls, [["snapshot:ctrl", "[4][318]"], ["snapshot:ctrl", "[4][319]"], ["snapshot:ctrl", "[4][320]"]]);
  assert.deepEqual(table, { bv: [-1000, 2000], b2d: [100, 300, 500], values: [[10, 20, 30], [40, 50, 60]] });
  assert.equal(model.interpolateBrightToneThd(table, 1000, 200).value, 35);
  assert.throws(() => model.buildBrightToneThdTable(groups.bv, groups.b2d, groups.values), /invalid_table/, "control fields cannot be accepted with the Bright Tone plan");
  assert.throws(() => model.buildBrightToneThdTable(groups.bv, groups.b2d, groups.values.slice(0, -1), model.BRIGHT_TONE_CTRL_THD_PATHS), /invalid_table/);
});

test("Middle and Dark Tone load only their own three paths with original row-major order", async () => {
  const calls = [], groups = [...Object.values(middleFixture()), ...Object.values(darkFixture())];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return groups.find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain), loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  const middle = await loader("snapshot:current", model.MIDDLE_TONE_THD_PATHS);
  const dark = await loader("snapshot:current", model.DARK_TONE_THD_PATHS);
  assert.deepEqual(calls, ["[4][292]", "[4][293]", "[4][294]", "[4][297]", "[4][298]", "[4][299]"].map(path => ["snapshot:current", path]));
  assert.deepEqual(middle, { bv: [-1000, 2000], b2d: [100, 500], values: [[1000, 1400], [1300, 1700]] });
  assert.deepEqual(dark, { bv: [-1000, 0, 2000], b2d: [100, 300], values: [[50, 60], [80, 100], [160, 200]] });
  assert.equal(model.interpolateBrightToneThd(middle, 1000, 400).value, 1500);
  assert.equal(model.interpolateBrightToneThd(dark, 1000, 200).value, 135);
  assert.equal(model.MIDDLE_TONE_THD_EXIF_KEYS.axis, "AE_TAG_DRV6_B2M");
  assert.equal(model.MIDDLE_TONE_THD_EXIF_KEYS.recorded, "AE_TAG_HSV6_MT_THD");
  assert.equal(model.DARK_TONE_THD_RECORDED_KEY, "AE_TAG_HSV6_DT_THD");
  assert.throws(() => model.buildBrightToneThdTable(middleFixture().bv, middleFixture().b2d, middleFixture().values, model.DARK_TONE_THD_PATHS), /invalid_table/);
  assert.throws(() => model.buildBrightToneThdTable(darkFixture().bv, darkFixture().b2d, darkFixture().values.slice(0, -1), model.DARK_TONE_THD_PATHS), /invalid_table/);
});

test("table validation never drops unknown/missing entries or guesses a matrix shape", () => {
  const { buildBrightToneThdTable: build } = tsModuleRuntime()(domain);
  const g = fixture(), invalid = /invalid_table/;
  assert.throws(() => build([], g.b2d, g.values), invalid);
  assert.throws(() => build(g.bv, g.b2d, g.values.slice(1)), invalid);
  assert.throws(() => build(g.bv, g.b2d, [...g.values, { ...g.values[0] }]), invalid);
  assert.throws(() => build(g.bv, g.b2d, g.values.map((f, i) => i === 1 ? { ...f, value: "SYMBOL" } : f)), invalid);
  assert.throws(() => build(g.bv.map(f => ({ ...f, path: f.path.replace("287", "286") })), g.b2d, g.values), invalid);
  assert.throws(() => build(g.bv, g.b2d, g.values.map((f, i) => i === 1 ? { ...f, path: "[4][289][0].1" } : f)), invalid);
  assert.throws(() => build(fields("[4][287]", [1, 1, 3]), g.b2d, g.values), invalid);
  assert.throws(() => build(fields("[4][287]", Array.from({ length: 65 }, (_, i) => i)), g.b2d, g.values), invalid);
  assert.throws(() => build(g.bv, g.b2d, fields("[4][289]", Array.from({ length: 4097 }, () => 0))), invalid);
});

test("bilinear interpolation clamps boundaries, follows original axis indexes and keeps full precision", () => {
  const model = tsModuleRuntime()(domain), g = fixture();
  const table = model.buildBrightToneThdTable(g.bv, g.b2d, g.values);
  assert.deepEqual(model.interpolateBrightToneThd(table, 1000, 200), { value: 425, rows: [1, 2], columns: [0, 1] });
  assert.equal(model.interpolateBrightToneThd(table, -10000, -1000).value, 100);
  assert.equal(model.interpolateBrightToneThd(table, 9000, 900).value, 600);
  assert.equal(model.interpolateBrightToneThd(table, 0, 100).value, 400);
  assert.equal(model.interpolateBrightToneThd({ bv: [3, 0], b2d: [2, 0], values: [[30, 10], [20, 0]] }, 1, 1).value, 40 / 3);
  assert.equal(model.formatBrightToneResult(40 / 3), "13.3");
  assert.equal(model.formatBrightToneResult(0), "0.0");
  assert.equal(model.formatBrightToneResult(NaN), "—");
  assert.equal(model.interpolateBrightToneThd({ bv: [0], b2d: [0], values: [[0]] }, 99, -99).value, 0);
});

test("row-major loading maps every source element to its actual BV/B2D coordinate", () => {
  const model = tsModuleRuntime()(domain), g = fixture();
  const table = model.buildBrightToneThdTable(g.bv, g.b2d, g.values);
  for (let bvIndex = 0; bvIndex < table.bv.length; bvIndex++) {
    for (let b2dIndex = 0; b2dIndex < table.b2d.length; b2dIndex++) {
      const stored = Number(g.values[bvIndex * table.b2d.length + b2dIndex].value);
      assert.equal(table.values[bvIndex][b2dIndex], stored);
      assert.equal(model.interpolateBrightToneThd(table, table.bv[bvIndex], table.b2d[b2dIndex]).value, stored);
    }
  }
  // Independent analytic fixture: value = BV/10 + B2D. This checks off-grid
  // results for the actual row-major storage, including asymmetric coordinates.
  const analytic = model.buildBrightToneThdTable(g.bv, g.b2d,
    fields("[4][289]", [0, 200, 100, 300, 300, 500]));
  for (const [bv, b2d] of [[-750, 160], [-200, 250], [1550, 175], [750, 215]]) {
    assert.ok(Math.abs(model.interpolateBrightToneThd(analytic, bv, b2d).value - (bv / 10 + b2d)) < 1e-10);
  }
});

test("square LUT rows keep consecutive source entries rather than taking a matrix column", () => {
  const model = tsModuleRuntime()(domain);
  // Synthetic asymmetric values: a square table alone cannot reveal an axis
  // error unless exact source order is asserted.
  const flat = Array.from({ length: 64 }, (_, index) => 1000 + index * 7);
  const table = model.buildBrightToneThdTable(
    fields("[4][287]", [-7000, -5000, -2000, 1000, 3000, 5000, 7000, 10000]),
    fields("[4][288]", [1000, 3000, 3900, 4500, 5300, 6000, 7000, 10000]),
    fields("[4][289]", flat));
  assert.deepEqual(table.values[0], flat.slice(0, 8));
  assert.deepEqual(table.values[1], flat.slice(8, 16));
  assert.deepEqual(table.values[7], flat.slice(56, 64));
  assert.deepEqual(table.values.flat(), flat);
  assert.equal(model.interpolateBrightToneThd(table, 1000, 5300).value, flat[3 * 8 + 4]);
});

test("table owns one theme-aware bottom border without duplicate last-row lines", () => {
  const rules = new Map();
  postcss.parse(read("src/views/mtk/isp7s/isp7s.css")).walkRules(rule => {
    const values = {};
    rule.walkDecls(declaration => { values[declaration.prop] = declaration.value; });
    rules.set(rule.selector, values);
  });
  const table = rules.get(".isp7s-thd-table");
  assert.equal(table["border-bottom"], "1px solid var(--normal-sheet-line)");
  assert.equal(table["border-bottom"], table["border-top"]);
  assert.equal(rules.get(".isp7s-thd-table tbody tr:last-child > *")["border-bottom"], "0");
});

test("missing EXIF/corners cannot turn into a valid interpolated value", () => {
  const model = tsModuleRuntime()(domain), g = fixture();
  const table = model.buildBrightToneThdTable(g.bv, g.b2d, g.values);
  assert.ok(Number.isNaN(model.interpolateBrightToneThd(table, NaN, 200).value));
  assert.ok(Number.isNaN(model.interpolateBrightToneThd(table, 1000, Infinity).value));
  const incomplete = { ...table, values: table.values.map(row => [...row]) }; incomplete.values[2][1] = NaN;
  assert.ok(Number.isNaN(model.interpolateBrightToneThd(incomplete, 1000, 200).value));
  for (const text of [undefined, "", " ", "123abc", "0x10", "NaN", "Infinity", "x"]) assert.ok(Number.isNaN(model.brightToneNumber(text)), text);
  const data = { AE_TAG_FACE_20_REAL_BV_X1000: "1000", "AE_TAG_DRV6_B2D": "200", AE_TAG_HSV6_BT_THD: "399", AE_TAG_REALBVX1000: "999999" };
  assert.deepEqual(model.brightToneReadouts(data, false), { bv: 1000, b2d: 200, recorded: 399 });
  assert.ok(Object.values(model.brightToneReadouts(data, true)).every(Number.isNaN), "previous image snapshot is not current while pending");
  assert.ok(Number.isNaN(model.brightToneReadouts({ AE_TAG_REALBVX1000: "1000" }, false).bv), "do not borrow an alternate BV tag");
});

test("real loader hook isolates header switches, pending parser revisions, old failures and unmount", async () => {
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise((resolve, reject) => gates.push({ path, query, resolve, reject })) } });
  const hook = r.load(pane + "useBrightToneThdTable.ts").useBrightToneThdTable;
  const a = { filePath: "D:/ae/ae_group_Param_1.h", resolvePath: "snapshot:A", sourceRevision: 1, pending: false };
  const b = { filePath: "D:/ae/ae_group_Param_2.h", resolvePath: "snapshot:B", sourceRevision: 1, pending: false };
  const resolve = start => { const g = fixture(); for (const gate of gates.slice(start, start + 3)) gate.resolve(Object.values(g).find(entries => entries[0].path.startsWith(gate.query + "."))); };
  try {
    assert.equal(r.render(hook, a).loading, true); assert.equal(gates.length, 3);
    assert.equal(r.render(hook, b).table, null); assert.equal(gates.length, 6);
    gates[0].reject(Error("obsolete")); gates[1].resolve([]); gates[2].resolve([]); await tick();
    assert.equal(r.render(hook, b).error, null);
    resolve(3); await tick(); assert.equal(r.render(hook, b).table.values[2][1], 600);
    assert.equal(r.render(hook, { ...b, resolvePath: null, pending: true }).table, null);
    assert.equal(gates.length, 6, "do not read disk or expired parser handle while dirty parse is pending");
    const c = { ...b, resolvePath: "snapshot:C", sourceRevision: 2 };
    r.render(hook, c); assert.equal(gates.length, 9);
    r.dispose(); resolve(6); await tick(); assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("same source with a different path plan immediately rejects old tables and late plan results", async () => {
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise((resolve, reject) => gates.push({ path, query, resolve, reject })) } });
  const model = r.load(domain), hook = r.load(pane + "useBrightToneThdTable.ts").useBrightToneThdTable;
  const props = { filePath: "selected.h", resolvePath: "snapshot:shared", sourceRevision: 1, pending: false };
  const settle = (start, groups) => gates.slice(start, start + 3).forEach(gate => gate.resolve(Object.values(groups).find(entries => entries[0].path.startsWith(gate.query + "."))));
  try {
    r.render(hook, props); settle(0, fixture()); await tick();
    assert.equal(r.render(hook, props).table.values[0][0], 100);
    const ctrl = { ...props, paths: model.BRIGHT_TONE_CTRL_THD_PATHS };
    assert.equal(r.render(hook, ctrl).table, null);
    assert.deepEqual(gates.slice(3, 6).map(gate => gate.query), ["[4][318]", "[4][319]", "[4][320]"]);
    r.render(hook, props); // abandon ctrl before its three reads finish
    settle(3, controlFixture()); await tick();
    assert.equal(r.render(hook, props).table.values[0][0], 100);
    settle(6, fixture()); await tick();
    assert.equal(r.render(hook, props).error, null);
    r.render(hook, ctrl); settle(9, controlFixture()); await tick();
    assert.equal(r.render(hook, ctrl).table.values[0][0], 10);
    r.render(hook, { ...ctrl, paths: { ...model.BRIGHT_TONE_CTRL_THD_PATHS } });
    assert.equal(gates.length, 12, "equal path strings do not trigger repeated reads");
    assert.equal(r.render(hook, { ...ctrl, pending: true, resolvePath: null }).table, null);
    assert.equal(gates.length, 12);
  } finally { r.dispose(); }
});

test("invalid current table reports failure instead of showing another header's data", async () => {
  let valid = true;
  const r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (_, query) => valid ? Object.values(fixture()).find(entries => entries[0].path.startsWith(query + ".")) : [] } });
  const hook = r.load(pane + "useBrightToneThdTable.ts").useBrightToneThdTable;
  const props = { filePath: "A.h", resolvePath: "A", sourceRevision: 1, pending: false };
  try {
    r.render(hook, props); await tick(); assert.ok(r.render(hook, props).table);
    valid = false; const next = { ...props, filePath: "B.h", resolvePath: "B" };
    assert.equal(r.render(hook, next).table, null); await tick();
    assert.equal(r.render(hook, next).table, null); assert.equal(r.render(hook, next).error, "isp7s.hs_thd.invalid_table");
  } finally { r.dispose(); }
});

test("actual four CAE cards use their own tables and EXIF threshold keys, with B2M only for Middle Tone", () => {
  const jumps = [], g = fixture();
  const model = tsModuleRuntime()(domain);
  const table = model.buildBrightToneThdTable(g.bv, g.b2d, g.values);
  const c = controlFixture();
  const control = model.buildBrightToneThdTable(c.bv, c.b2d, c.values, model.BRIGHT_TONE_CTRL_THD_PATHS);
  const m = middleFixture(), d = darkFixture();
  const middle = model.buildBrightToneThdTable(m.bv, m.b2d, m.values, model.MIDDLE_TONE_THD_PATHS);
  const dark = model.buildBrightToneThdTable(d.bv, d.b2d, d.values, model.DARK_TONE_THD_PATHS);
  const tables = { "[4][289]": table, "[4][320]": control, "[4][294]": middle, "[4][299]": dark };
  const r = runtime({
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables[paths.values], loading: false, error: null }) },
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "selected.h", resolvePath: "snapshot:real", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", "AE_TAG_DRV6_B2D": "200", AE_TAG_DRV6_B2M: "400", AE_TAG_HSV6_BT_THD: "399", "AE_TAG_MTV6_MAINT_THD": "321", AE_TAG_HSV6_MT_THD: "701", "AE_TAG_HSV6_DT_THD": "601" }, imageDataPending: false,
    onSourceJump: (...args) => jumps.push(args) };
  try {
    let tree = r.render(view, props);
    const sections = nodes(tree, n => n.type === "section");
    assert.deepEqual(sections.map(n => n.props["aria-label"]), ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone"]);
    assert.ok(JSON.stringify(sections[0]).includes("425.0"));
    const summaries = sections.map(section => nodes(section, n => n.props?.className === "isp7s-thd-summary")[0]);
    assert.match(visibleText(summaries[0]), /BV 1000 \/ B2D 200/);
    assert.match(visibleText(summaries[1]), /BV 1000 \/ B2D 200/);
    assert.match(visibleText(summaries[2]), /BV 1000 \/ B2M 400/);
    assert.match(visibleText(summaries[3]), /BV 1000 \/ B2D 200/);
    assert.ok(!JSON.stringify(sections[1]).includes("399"));
    assert.ok(JSON.stringify(sections[1]).includes("321"));
    assert.ok(JSON.stringify(sections[1]).includes("35.0"));
    assert.ok(!JSON.stringify(sections[1]).includes("701"));
    assert.ok(JSON.stringify(sections[2]).includes("MT_THD"));
    assert.ok(JSON.stringify(sections[2]).includes("701"));
    assert.ok(JSON.stringify(sections[2]).includes("1500.0"));
    assert.ok(JSON.stringify(sections[3]).includes("DT_THD"));
    assert.ok(JSON.stringify(sections[3]).includes("601"));
    assert.ok(JSON.stringify(sections[3]).includes("135.0"));
    const grids = nodes(tree, n => n.type?.name === "ThdTable");
    assert.deepEqual(grids[0].props.columns, [100, 300]); assert.deepEqual(grids[0].props.rows, [-1000, 0, 2000]);
    assert.equal(grids[0].props.columnLabel, "B2D"); assert.equal(grids[0].props.rowLabel, "BV");
    assert.deepEqual(grids[0].props.values, [[100, 200], [400, 300], [400, 600]]);
    assert.deepEqual(grids[0].props.activeRows, [1, 2]); assert.deepEqual(grids[0].props.activeColumns, [0, 1]);
    assert.deepEqual(grids[1].props.columns, [100, 300, 500]);
    assert.deepEqual(grids[1].props.rows, [-1000, 2000]);
    assert.deepEqual(grids[1].props.values, [[10, 20, 30], [40, 50, 60]]);
    assert.equal(grids[1].props.rowLabel, "BV"); assert.equal(grids[1].props.columnLabel, "B2D");
    assert.deepEqual(grids[1].props.activeRows, [0, 1]); assert.deepEqual(grids[1].props.activeColumns, [0, 1]);
    assert.deepEqual(grids[2].props.columns, [100, 500]); assert.deepEqual(grids[2].props.rows, [-1000, 2000]);
    assert.deepEqual(grids[2].props.values, [[1000, 1400], [1300, 1700]]);
    assert.equal(grids[2].props.rowLabel, "BV"); assert.equal(grids[2].props.columnLabel, "B2M");
    assert.deepEqual(grids[3].props.columns, [100, 300]); assert.deepEqual(grids[3].props.rows, [-1000, 0, 2000]);
    assert.deepEqual(grids[3].props.values, [[50, 60], [80, 100], [160, 200]]);
    assert.equal(grids[3].props.rowLabel, "BV"); assert.equal(grids[3].props.columnLabel, "B2D");
    const gridTree = grids[0].type(grids[0].props);
    assert.deepEqual(nodes(gridTree, n => n.type === "th" && n.props.scope === "col").slice(1).map(n => n.props.children), ["100", "300"]);
    assert.deepEqual(nodes(gridTree, n => n.type === "th" && n.props.scope === "row").map(n => n.props.children), ["-1000", "0", "2000"]);
    assert.deepEqual(nodes(gridTree, n => n.type === "td").map(n => n.props.children), ["100", "200", "400", "300", "400", "600"]);
    const source = nodes(sections[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.source")[0];
    source.props.onClick(); assert.deepEqual(jumps[0][1].paths, ["[4][287]", "[4][288]", "[4][289]"]);
    const ctrlSource = nodes(sections[1], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.ctrl_source")[0];
    assert.equal(ctrlSource.props.disabled, false); ctrlSource.props.onClick();
    assert.equal(jumps[1][0], "CAE.Bright Tone Ctrl");
    assert.deepEqual(jumps[1][1].paths, ["[4][318]", "[4][319]", "[4][320]"]);
    const middleSource = nodes(sections[2], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.middle_source")[0];
    middleSource.props.onClick(); assert.equal(jumps[2][0], "CAE.Middle Tone");
    assert.deepEqual(jumps[2][1].paths, ["[4][292]", "[4][293]", "[4][294]"]);
    const darkSource = nodes(sections[3], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.dark_source")[0];
    darkSource.props.onClick(); assert.equal(jumps[3][0], "CAE.Dark Tone");
    assert.deepEqual(jumps[3][1].paths, ["[4][297]", "[4][298]", "[4][299]"]);
    nodes(sections[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.layout")[0].props.onClick();
    tree = r.render(view, props); assert.equal(nodes(tree, n => n.props?.className === "isp7s-thd-cards")[0].props["data-vertical"], "true");
    tree = r.render(view, { ...props, tomlData: { ...props.tomlData, [model.BRIGHT_TONE_CTRL_THD_RECORDED_KEY]: "" } });
    assert.deepEqual(nodes(tree, n => n.props?.className === "isp7s-thd-recorded").map(n => n.props.children), ["399", "—", "701", "601"], "control does not borrow another recorded threshold tag");
    tree = r.render(view, { ...props, tomlData: { ...props.tomlData, AE_TAG_DRV6_B2M: "", AE_TAG_HSV6_MT_THD: "", [model.DARK_TONE_THD_RECORDED_KEY]: "" } });
    let changedSummaries = nodes(tree, n => n.props?.className === "isp7s-thd-summary");
    assert.match(visibleText(changedSummaries[2]), /BV 1000 \/ B2M —MT_THD:—\|—/);
    assert.match(visibleText(changedSummaries[3]), /BV 1000 \/ B2D 200DT_THD:—\|135\.0/);
    assert.match(visibleText(changedSummaries[0]), /BT_THD:399\|425\.0/);
    tree = r.render(view, { ...props, tomlData: { ...props.tomlData, AE_TAG_DRV6_B2M: "bad", "AE_TAG_DRV6_B2D": "" } });
    changedSummaries = nodes(tree, n => n.props?.className === "isp7s-thd-summary");
    assert.match(visibleText(changedSummaries[2]), /B2M —MT_THD:701\|—/);
    assert.match(visibleText(changedSummaries[3]), /B2D —DT_THD:601\|—/);
    tree = r.render(view, { ...props, imageDataPending: true });
    const pendingSummaries = nodes(tree, n => n.props?.className === "isp7s-thd-summary");
    assert.ok(!JSON.stringify(pendingSummaries[0]).includes("425.0"));
    assert.ok(!JSON.stringify(pendingSummaries[1]).includes("35.0"));
    assert.ok(!JSON.stringify(pendingSummaries[2]).includes("1500.0"));
    assert.ok(!JSON.stringify(pendingSummaries[3]).includes("135.0"));
    assert.ok(pendingSummaries.every(summary => !JSON.stringify(summary).includes("1000")), "pending EXIF hides the prior image coordinates on all four cards");
    tree = r.render(view, { ...props, sourceLoadError: "failed to open current header" });
    assert.equal(nodes(tree, n => n.props?.role === "alert")[0].props.children, "isp7s.hs_thd.read_failed");
    assert.equal(nodes(tree, n => n.type?.name === "ThdTable").length, 0, "a document load error cannot leave any threshold table visible");
  } finally { r.dispose(); }
});

test("four CAE tables independently settle, reject old source generations and stop all reads while parsing", async () => {
  const gates = [], r = runtime({
    "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? `${key}:${JSON.stringify(params)}` : key }) },
    "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise(resolve => gates.push({ path, query, resolve })) },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", "AE_TAG_DRV6_B2D": "200", AE_TAG_DRV6_B2M: "400" }, imageDataPending: false };
  const settle = (start, groups) => gates.slice(start, start + 3).forEach(gate => gate.resolve(Object.values(groups).find(entries => entries[0].path.startsWith(gate.query + "."))));
  try {
    r.render(view, props); assert.equal(gates.length, 12);
    assert.deepEqual(gates.map(gate => gate.query), ["[4][287]", "[4][288]", "[4][289]", "[4][318]", "[4][319]", "[4][320]", "[4][292]", "[4][293]", "[4][294]", "[4][297]", "[4][298]", "[4][299]"]);
    settle(0, fixture()); gates.slice(3, 6).forEach(gate => gate.resolve([]));
    settle(6, middleFixture()); gates.slice(9, 12).forEach(gate => gate.resolve([])); await tick();
    let sections = nodes(r.render(view, props), n => n.type === "section");
    assert.deepEqual(sections.map(section => nodes(section, n => n.type?.name === "ThdTable").length), [1, 0, 1, 0]);
    const ctrlError = nodes(sections[1], n => n.props?.role === "alert")[0].props.children;
    assert.match(ctrlError, /\[4\]\[318\]/); assert.match(ctrlError, /\[4\]\[320\]/); assert.doesNotMatch(ctrlError, /\[4\]\[287\]/);
    const darkError = nodes(sections[3], n => n.props?.role === "alert")[0].props.children;
    assert.match(darkError, /\[4\]\[297\]/); assert.match(darkError, /\[4\]\[299\]/);
    const pending = { ...props, resolvePath: null, sourcePending: true };
    assert.equal(nodes(r.render(view, pending), n => n.type?.name === "ThdTable").length, 0);
    assert.equal(gates.length, 12, "no card reads disk or stale parser capability during pending");
    const next = { ...props, filePath: "B.h", resolvePath: "snapshot:B", sourceRevision: 2 };
    sections = nodes(r.render(view, next), n => n.type === "section");
    assert.equal(gates.length, 24);
    assert.ok(sections.every(section => nodes(section, n => n.type?.name === "ThdTable").length === 0));
    assert.ok(sections.every(section => nodes(section, n => n.props?.role === "alert").length === 0));
    settle(15, controlFixture()); settle(21, darkFixture()); await tick();
    sections = nodes(r.render(view, next), n => n.type === "section");
    assert.deepEqual(sections.map(section => nodes(section, n => n.type?.name === "ThdTable").length), [0, 1, 0, 1]);
    assert.deepEqual(nodes(sections[3], n => n.type?.name === "ThdTable")[0].props.values, [[50, 60], [80, 100], [160, 200]]);
    const latest = { ...next, filePath: "C.h", resolvePath: "snapshot:C" };
    r.render(view, latest); assert.equal(gates.length, 36);
    settle(12, fixture()); settle(18, middleFixture()); await tick();
    assert.equal(nodes(r.render(view, latest), n => n.type?.name === "ThdTable").length, 0, "late B tables cannot become C tables");
    r.dispose();
    settle(24, fixture()); settle(27, controlFixture()); settle(30, middleFixture()); settle(33, darkFixture()); await tick();
    assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("ImagePane routes all four tone cards to CAE and keeps HS on its existing implementation", () => {
  const load = tsModuleRuntime({ react: { useState: initial => [initial, () => {}], useRef: current => ({ current }), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {} },
    zustand: { create: () => initializer => { const store = createStore(initializer); return Object.assign(selector => selector(store.getState()), store); } },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Select: "Select" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@tauri-apps/api/window": {}, "@/services/sourceTransitions": {},
    "@/hooks/useSourceDraft": { useSourceDraft: path => ({ chartPath: path, chartRevision: 7, draft: null, dirty: false }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" }, "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "Tabs" }, "./ChartMapMode": { ChartMapMode: "LegacyChart" }, "./ParamIdPage": { ParamIdPage: "ParamID" },
    "./CaeToneThdPage": { CaeToneThdPage: "CaeTone" }, "./ToneChartMapMode": {}, "./ParamMapMode": {},
  });
  load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().patch({ chart_map_tab: "CAE" });
  const props = { mode: "chart_map", filePath: "D:/ae/ae_group_Param_201.h", parameterHeaders: [], selectedParamId: 201, onParamIdChange() {}, schema: { Image: {} }, entries: [], tomlData: {} };
  const view = load(pane + "ImagePane.tsx").ImagePane;
  let tree = view(props);
  assert.equal(nodes(tree, n => n.type === "CaeTone")[0].props.resolvePath, props.filePath);
  assert.equal(nodes(tree, n => n.type === "LegacyChart").length, 0);
  tree = view({ ...props, filePath: "" }); assert.equal(nodes(tree, n => n.type === "CaeTone").length, 1, "CAE placeholder UI is available without a source file");
  load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().patch({ chart_map_tab: "HS" });
  tree = view(props);
  assert.equal(nodes(tree, n => n.type === "CaeTone").length, 0);
  assert.equal(nodes(tree, n => n.type === "LegacyChart").length, 1);
  const chart = read(pane + "ChartMapMode.tsx");
  assert.ok(chart.includes('title="HS Bright Area"'));
  assert.ok(chart.includes('title="HS Middle Area"'));
});

test("CAE layout keeps Bright pair above Middle/Dark even on a very wide viewport", () => {
  const root = postcss.parse(read("src/views/mtk/isp7s/isp7s.css"));
  const grid = root.nodes.find(node => node.type === "rule" && node.selector === ".isp7s-thd-cards");
  assert.equal(grid.nodes.find(node => node.prop === "grid-template-columns").value, "repeat(2, minmax(0, 1fr))");
  const narrow = root.nodes.find(node => node.type === "atrule" && node.name === "container" && node.params === "(max-width: 891px)");
  assert.ok(narrow);
  assert.equal(narrow.nodes[0].nodes.find(node => node.prop === "grid-template-columns").value, "minmax(0, 1fr)");
  const viewText = read(pane + "CaeToneThdPage.tsx");
  const titles = [...viewText.matchAll(/title: "([^"]+)", label:/g)].map(match => match[1]);
  assert.deepEqual(titles, ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone"]);
});

test("CAE threshold states retain localized messages and independent semantic styling", () => {
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const key of ["loading", "invalid_table", "read_failed", "heatmap_pending", "source", "ctrl_source", "middle_source", "dark_source", "layout", "read_only"]) assert.equal(typeof strings[`isp7s.hs_thd.${key}`], "string");
  }
  const css = read("src/views/mtk/isp7s/isp7s.css");
  assert.match(css, /\.isp7s-thd-table th \{ background: var\(--hs-weight-bv-bg\)/);
  assert.match(css, /\.isp7s-thd-cards\[data-vertical="true"\]/);
});
