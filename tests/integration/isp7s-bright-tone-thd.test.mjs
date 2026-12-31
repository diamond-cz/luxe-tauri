import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createStore } from "zustand/vanilla";
import postcss from "postcss";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const pane = "src/views/mtk/isp7s/ImagePane/";
const renderThd = tsModuleRuntime({ "@/locales/i18n": { i18n: { t: key => key } } })(pane + "CaeThdTable.tsx").ThdTable;
const domain = "src/features/mtk/isp7s/ae/brightToneThd.ts";
const tick = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const fields = (path, values) => values.map((value, index) => ({ path: `${path}.${index}`, value: String(value), line: index + 1,
  column_start: 0, column_end: String(value).length, depth: 1, index, value_type: "number", comment: "" }));
function fixture() { return { bv: fields("[4][287]", [-1000, 0, 2000]), b2d: fields("[4][288]", [100, 300]), values: fields("[4][289]", [100, 200, 400, 300, 400, 600]) }; }
function controlFixture() { return { bv: fields("[4][318]", [-1000, 2000]), b2d: fields("[4][319]", [100, 300, 500]), values: fields("[4][320]", [10, 20, 30, 40, 50, 60]) }; }
function middleFixture() { return { bv: fields("[4][292]", [-1000, 2000]), b2d: fields("[4][293]", [100, 500]), values: fields("[4][294]", [1000, 1400, 1300, 1700]) }; }
function darkFixture() { return { bv: fields("[4][297]", [-1000, 0, 2000]), b2d: fields("[4][298]", [100, 300]), values: fields("[4][299]", [50, 60, 80, 100, 160, 200]) }; }
function faceFixture() { return { bv: fields("[4][302]", [-2000, 2000]), b2d: fields("[4][303]", [50, 250, 650]), values: fields("[4][304]", [2000, 2400, 2800, 3000, 3400, 3800]) }; }
function yellowFixture() { return { bv: fields("[4][342]", [-1000, 0, 2000]), b2d: fields("[4][343]", [100, 500]), values: fields("[4][344]", [110, 150, 210, 250, 410, 450]) }; }
function whiteFixture() { return { bv: fields("[4][347]", [-2000, 4000]), b2d: fields("[4][348]", [0, 400, 800]), values: fields("[4][349]", [-400, 400, 1200, 800, 1600, 2400]) }; }
function blackFixture() { return { bv: fields("[4][352]", [-3000, 0, 3000]), b2d: fields("[4][353]", [50, 250, 650, 900]), values: fields("[4][354]", [80, 100, 140, 165, 380, 400, 440, 465, 680, 700, 740, 765]) }; }
function zeroFtFixture(paths, rows = 8, columns = 8) {
  return { bv: fields(paths.bv, Array(rows).fill(0)), b2d: fields(paths.b2d, Array(columns).fill(0)), values: fields(paths.values, Array(rows * columns).fill(0)) };
}
const sizePathPairs = {
  "[4][289]": ["[4][285]", "[4][286]"], "[4][320]": ["[4][316]", "[4][317]"],
  "[4][294]": ["[4][290]", "[4][291]"], "[4][299]": ["[4][295]", "[4][296]"],
  "[4][304]": ["[4][300]", "[4][301]"], "[4][344]": ["[4][340]", "[4][341]"],
  "[4][349]": ["[4][345]", "[4][346]"], "[4][354]": ["[4][350]", "[4][351]"],
};
const sizeQueryPaths = new Set(Object.values(sizePathPairs).flat());
// Older isolation cases gate only arrays; absent size fields resolve immediately.
// The sized/manual-selection cases below explicitly control and count all five reads.
function deferredArrayFields(gates, path, query) {
  if (sizeQueryPaths.has(query)) return Promise.resolve([]);
  return new Promise((resolve, reject) => gates.push({ path, query, resolve, reject }));
}
function sizedFields(group, paths, rows, columns) {
  const pair = sizePathPairs[paths.values];
  return new Map([[paths.bv, group.bv], [paths.b2d, group.b2d], [paths.values, group.values], [pair[0], fields(pair[0], [rows])], [pair[1], fields(pair[1], [columns])]]);
}
function paddedFixture(paths, rows = 7, columns = 5, offset = 1000) {
  const rowAxis = [-80, -50, 0, 30, 50, 70, 100, 140].slice(0, rows);
  const columnAxis = [10, 30, 55, 70, 80, 100, 120, 160].slice(0, columns);
  return {
    bv: fields(paths.bv, [...rowAxis, ...Array(8 - rows).fill(0)]),
    b2d: fields(paths.b2d, [...columnAxis, ...Array(8 - columns).fill(0)]),
    values: fields(paths.values, [...rowAxis.flatMap(row => columnAxis.map(column => offset + row * 10 + column)), ...Array(64 - rows * columns).fill(54321)]),
  };
}
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function toneSections(tree) {
  return nodes(tree, n => n.type === "section" && ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone"].includes(n.props["aria-label"]));
}
function faceSection(tree) {
  return nodes(tree, n => n.type === "section" && n.props["aria-label"] === "Face Tuning")[0];
}
function faceSections(tree) {
  return nodes(faceSection(tree), n => n.type === "section" && n.props["aria-label"] !== "Face Tuning");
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
  return { load: tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, "@/services/sourceTransitions": { runSourceNavigation: async action => { action(); return true; } }, ...imports }), render(view, props) {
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
  assert.deepEqual(calls, ["[4][287]", "[4][288]", "[4][289]", "[4][285]", "[4][286]"].map(query => ["snapshot:current", query]));
  assert.deepEqual(table.bv, [-1000, 0, 2000]); assert.deepEqual(table.b2d, [100, 300]);
  assert.deepEqual(table.values, [[100, 200], [400, 300], [400, 600]]);
  const model = load(domain);
  // Parser order is not trusted: stable array indices, not response order, own cells.
  assert.deepEqual(model.buildBrightToneThdTable([...groups.bv].reverse(), groups.b2d, [...groups.values].reverse()), table);
});

test("Bright Tone Ctrl requests its own arrays and active sizes and fills its row-major table", async () => {
  const groups = controlFixture(), calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return Object.values(groups).find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain);
  assert.equal(model.BRIGHT_TONE_CTRL_THD_RECORDED_KEY, "AE_TAG_MTV6_MAINT_THD");
  const table = await load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable("snapshot:ctrl", model.BRIGHT_TONE_CTRL_THD_PATHS);
  assert.deepEqual(calls, ["[4][318]", "[4][319]", "[4][320]", "[4][316]", "[4][317]"].map(query => ["snapshot:ctrl", query]));
  assert.deepEqual(table, { bv: [-1000, 2000], b2d: [100, 300, 500], values: [[10, 20, 30], [40, 50, 60]] });
  assert.equal(model.interpolateBrightToneThd(table, 1000, 200).value, 35);
  assert.throws(() => model.buildBrightToneThdTable(groups.bv, groups.b2d, groups.values), /invalid_table/, "control fields cannot be accepted with the Bright Tone plan");
  assert.throws(() => model.buildBrightToneThdTable(groups.bv, groups.b2d, groups.values.slice(0, -1), model.BRIGHT_TONE_CTRL_THD_PATHS), /invalid_table/);
});

test("Middle and Dark Tone load their own arrays and active sizes with original row-major order", async () => {
  const calls = [], groups = [...Object.values(middleFixture()), ...Object.values(darkFixture())];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return groups.find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain), loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  const middle = await loader("snapshot:current", model.MIDDLE_TONE_THD_PATHS);
  const dark = await loader("snapshot:current", model.DARK_TONE_THD_PATHS);
  assert.deepEqual(calls, ["[4][292]", "[4][293]", "[4][294]", "[4][290]", "[4][291]", "[4][297]", "[4][298]", "[4][299]", "[4][295]", "[4][296]"].map(path => ["snapshot:current", path]));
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

test("Face THD loads its BV/M2D arrays and active sizes for independent interpolation", async () => {
  const g = faceFixture(), calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return Object.values(g).find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain), plan = model.FACE_THD_PATHS;
  assert.deepEqual(plan, { bv: "[4][302]", b2d: "[4][303]", values: "[4][304]" });
  assert.deepEqual(model.FACE_TUNING_EXIF_KEYS, { axis: "AE_TAG_DRV6_M2D", recorded: "AE_TAG_HSV6_DT_WET" });
  const table = await load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable("snapshot:face", plan);
  assert.deepEqual(calls, ["[4][302]", "[4][303]", "[4][304]", "[4][300]", "[4][301]"].map(query => ["snapshot:face", query]));
  assert.deepEqual(table, { bv: [-2000, 2000], b2d: [50, 250, 650], values: [[2000, 2400, 2800], [3000, 3400, 3800]] });
  assert.deepEqual(table.values.flat(), g.values.map(field => Number(field.value)), "original source order, not transposed");
  assert.deepEqual(model.buildBrightToneThdTable([...g.bv].reverse(), [...g.b2d].reverse(), [...g.values].reverse(), plan), table);
  assert.deepEqual(model.interpolateBrightToneThd(table, 1000, 450), { value: 3350, rows: [0, 1], columns: [1, 2] });
  assert.equal(model.interpolateBrightToneThd(table, -10000, -100).value, 2000);
  assert.equal(model.interpolateBrightToneThd(table, 10000, 10000).value, 3800);
  assert.equal(model.formatBrightToneResult(model.interpolateBrightToneThd(table, 1000, 444.44).value), "3344.4");
  assert.throws(() => model.buildBrightToneThdTable(g.bv, g.b2d, g.values), /invalid_table/, "Face cannot use the default Bright Tone paths");
  assert.throws(() => model.buildBrightToneThdTable(g.bv, g.b2d, g.values.slice(0, -1), plan), /invalid_table/);
});

test("Yellow, White and Black FT load their exact BV/M2D plans and keep independent row-major matrices", async () => {
  const groups = [yellowFixture(), whiteFixture(), blackFixture()], calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return groups.flatMap(group => Object.values(group)).find(entries => entries[0].path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain), plans = [model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS];
  const expected = [
    { bv: "[4][342]", b2d: "[4][343]", values: "[4][344]" },
    { bv: "[4][347]", b2d: "[4][348]", values: "[4][349]" },
    { bv: "[4][352]", b2d: "[4][353]", values: "[4][354]" },
  ];
  assert.deepEqual(plans, expected);
  for (let index = 0; index < plans.length; index++) {
    const g = groups[index], plan = plans[index];
    const table = await load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable("snapshot:colors", plan);
    const columns = g.b2d.length;
    assert.deepEqual(table.bv, g.bv.map(field => Number(field.value)));
    assert.deepEqual(table.b2d, g.b2d.map(field => Number(field.value)));
    assert.deepEqual(table.values.flat(), g.values.map(field => Number(field.value)), "source order is preserved, not transposed");
    for (let row = 0; row < table.bv.length; row++) for (let column = 0; column < columns; column++) {
      assert.equal(table.values[row][column], Number(g.values[row * columns + column].value));
      assert.equal(model.interpolateBrightToneThd(table, table.bv[row], table.b2d[column]).value, table.values[row][column]);
    }
    assert.deepEqual(model.buildBrightToneThdTable([...g.bv].reverse(), [...g.b2d].reverse(), [...g.values].reverse(), plan), table);
    assert.equal(model.interpolateBrightToneThd(table, 1000, 450).value, [345, 1100, 520][index]);
    assert.equal(model.interpolateBrightToneThd(table, -10000, -1000).value, Number(g.values[0].value));
    assert.equal(model.interpolateBrightToneThd(table, 10000, 10000).value, Number(g.values.at(-1).value));
    assert.throws(() => model.buildBrightToneThdTable(g.bv, g.b2d, g.values.slice(0, -1), plan), /invalid_table/);
    assert.throws(() => model.buildBrightToneThdTable(g.bv, g.b2d, g.values, plans[(index + 1) % 3]), /invalid_table/, "a neighboring FT table cannot be accepted under this plan");
  }
  assert.deepEqual(calls, expected.flatMap(plan => [...Object.values(plan), ...sizePathPairs[plan.values]]).map(query => ["snapshot:colors", query]));
});

test("optional color FT loaders preserve full zero initializers instead of rejecting repeated zero axes", async () => {
  const calls = [];
  let group;
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
    calls.push([path, query]); return Object.values(group).find(entries => entries[0]?.path.startsWith(query + ".")) ?? [];
  } } });
  const model = load(domain), loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  for (const plan of [model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS]) {
    for (const [rows, columns] of [[8, 8], [3, 2]]) {
      group = zeroFtFixture(plan, rows, columns);
      const table = await loader("snapshot:zero", { ...plan });
      assert.equal(table.zeroInitialized, true);
      assert.deepEqual(table.bv, Array(rows).fill(0)); assert.deepEqual(table.b2d, Array(columns).fill(0));
      assert.deepEqual(table.values, Array.from({ length: rows }, () => Array(columns).fill(0)));
      assert.deepEqual(model.interpolateBrightToneThd(table, 2905, 3135), { value: 0, rows: [], columns: [] }, "a constant zero initializer has no distinct interpolation interval to highlight");
      assert.equal(model.formatBrightToneResult(model.interpolateBrightToneThd(table, 2905, 3135).value), "0.0");
      assert.ok(Number.isNaN(model.interpolateBrightToneThd(table, NaN, 3135).value));
      assert.throws(() => model.buildBrightToneThdTable(group.bv, group.b2d, group.values, plan), /invalid_table/, "the strict builder is not globally relaxed");
    }
  }
  assert.equal(calls.length, 30);
});

test("optional color FT absence is not zero; malformed, partial and nonzero duplicate tables still fail validation", async () => {
  let group;
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (_, query) => Object.values(group).find(entries => entries[0]?.path.startsWith(query + ".")) ?? [] } });
  const model = load(domain), loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  for (const plan of [model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS]) {
    group = { bv: [], b2d: [], values: [] };
    assert.equal(await loader("snapshot:empty", plan), null);
    for (const missing of ["bv", "b2d", "values"]) {
      group = zeroFtFixture(plan); group[missing] = [];
      assert.equal(await loader("snapshot:empty", plan), null, "a wholly absent array is never synthesized as zero");
    }
    group = zeroFtFixture(plan); group.values[1].value = "99";
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/, "repeated zero axes with nonzero data remain invalid");
    group = zeroFtFixture(plan); group.bv[1].value = "1";
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/, "partly zero duplicate axes are not a zero initializer");
    group = zeroFtFixture(plan); group.values.pop();
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/);
    group = zeroFtFixture(plan); group.values[0].value = "MISSING_MACRO";
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/);
    group = zeroFtFixture(plan); group.values[0].path = plan.values + ".99";
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/);
    group = zeroFtFixture(plan, 3, 2);
    group.bv.forEach((field, index) => { field.value = String(index * 1000); });
    group.b2d.forEach((field, index) => { field.value = String(index * 1000); });
    const regularZero = await loader("snapshot:regular-zero", plan);
    assert.equal(regularZero.zeroInitialized, undefined);
    assert.deepEqual(model.interpolateBrightToneThd(regularZero, 1500, 500), { value: 0, rows: [1, 2], columns: [0, 1] }, "a valid coordinate grid with zero values keeps normal interpolation/highlights");
    group = zeroFtFixture(plan, 65, 1);
    await assert.rejects(loader("snapshot:invalid", plan), /invalid_table/);
  }
  for (const plan of [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS, model.FACE_THD_PATHS]) {
    group = zeroFtFixture(plan);
    const zero = await loader("snapshot:zero-without-counts", plan);
    assert.equal(zero.zeroInitialized, true); assert.equal(model.interpolateBrightToneThd(zero, 2905, 5996).value, 0);
    group = { bv: [], b2d: [], values: [] };
    await assert.rejects(loader("snapshot:strict", plan), /invalid_table/);
  }
});

test("empty FT display grids borrow only Face THD dimensions, never numeric data or a zero result", () => {
  const model = tsModuleRuntime()(domain), g = faceFixture();
  const reference = model.buildBrightToneThdTable(g.bv, g.b2d, g.values, model.FACE_THD_PATHS), before = JSON.stringify(reference);
  const placeholder = model.emptyFaceTuningTable(reference);
  assert.equal(placeholder.bv.length, 2); assert.equal(placeholder.b2d.length, 3);
  assert.equal(placeholder.values.length, 2); assert.ok(placeholder.values.every(row => row.length === 3 && row.every(Number.isNaN)));
  assert.ok(placeholder.bv.every(Number.isNaN)); assert.ok(placeholder.b2d.every(Number.isNaN));
  assert.notEqual(placeholder.bv, reference.bv); assert.notEqual(placeholder.values, reference.values);
  assert.equal(placeholder.zeroInitialized, undefined);
  assert.ok(Number.isNaN(model.interpolateBrightToneThd(placeholder, 1000, 450).value));
  assert.equal(JSON.stringify(reference), before);
  const fallback = model.emptyFaceTuningTable(null);
  assert.equal(fallback.bv.length, 8); assert.equal(fallback.b2d.length, 8); assert.equal(fallback.values.flat().length, 64);
  assert.ok(fallback.values.flat().every(Number.isNaN));
  const max = model.emptyFaceTuningTable({ bv: Array(64).fill(0), b2d: Array(64).fill(0), values: [] });
  assert.equal(max.values.flat().length, 4096);
  const oversize = model.emptyFaceTuningTable({ bv: Array(65).fill(0), b2d: [], values: [] });
  assert.equal(oversize.values.flat().length, 64, "invalid reference dimensions cannot escape the display budget");
  assert.ok(Number.isNaN(model.interpolateBrightToneThd({ bv: [0, 0], b2d: [0], values: [[0], [99]], zeroInitialized: true }, 1, 1).value), "a tag cannot legitimize a malformed/nonzero duplicate table");
  assert.ok(Number.isNaN(model.interpolateBrightToneThd({ bv: [0, 0], b2d: [0], values: [[0]], zeroInitialized: true }, 1, 1).value));
});

test("optional FT hooks isolate zero and empty states across revisions, pending parser capability and unmount", async () => {
  for (const name of ["YELLOW_FT_PATHS", "WHITE_FT_PATHS", "BLACK_FT_PATHS"]) {
    const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => deferredArrayFields(gates, path, query) } });
    const model = r.load(domain), plan = model[name], hook = r.load(pane + "useBrightToneThdTable.ts").useBrightToneThdTable;
    const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, pending: false, paths: plan };
    const settle = (start, zero) => {
      const group = zeroFtFixture(plan);
      gates.slice(start, start + 3).forEach(gate => gate.resolve(zero ? Object.values(group).find(entries => entries[0].path.startsWith(gate.query + ".")) : []));
    };
    try {
      let state = r.render(hook, props);
      assert.equal(state.loading, true); assert.equal(state.empty, false);
      settle(0, true); await tick(); state = r.render(hook, props);
      assert.equal(state.table.zeroInitialized, true); assert.equal(state.empty, false); assert.equal(state.error, null);
      const empty = { ...props, sourceRevision: 2 };
      state = r.render(hook, empty); assert.equal(state.table, null); assert.equal(state.empty, false);
      settle(3, false); await tick(); state = r.render(hook, empty);
      assert.equal(state.loading, false); assert.equal(state.empty, true); assert.equal(state.table, null); assert.equal(state.error, null);
      r.render(hook, { ...empty, paths: { ...plan } }); assert.equal(gates.length, 6);
      state = r.render(hook, { ...empty, pending: true, resolvePath: null });
      assert.equal(state.empty, false); assert.equal(state.table, null); assert.equal(gates.length, 6);
      const old = { ...props, sourceRevision: 3 }, latest = { ...props, sourceRevision: 4, resolvePath: "snapshot:new" };
      r.render(hook, old); r.render(hook, latest); assert.equal(gates.length, 12);
      settle(6, true); await tick(); state = r.render(hook, latest);
      assert.equal(state.table, null); assert.equal(state.empty, false, "late zero data cannot replace the latest empty/loading state");
      settle(9, false); await tick(); state = r.render(hook, latest);
      assert.equal(state.empty, true); assert.equal(state.table, null);
      r.render(hook, { ...latest, sourceRevision: 5 }); assert.equal(gates.length, 15);
      r.dispose(); settle(12, true); await tick(); assert.equal(r.lateWrites, 0);
    } finally { r.dispose(); }
  }
});

test("all five affected CAE tables use declared active sizes, keep valid zero nodes, and ignore capacity padding", async () => {
  let response = new Map(); const calls = [];
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => { calls.push([path, query]); return response.get(query) ?? []; } } });
  const model = load(domain), loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  for (const plan of [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS, model.FACE_THD_PATHS]) {
    const rows = plan === model.MIDDLE_TONE_THD_PATHS ? 8 : 7, columns = 5;
    const group = paddedFixture(plan, rows, columns);
    response = sizedFields(group, plan, rows, columns); calls.length = 0;
    const table = await loader("snapshot:sized", plan);
    assert.deepEqual(calls.map(call => call[1]), [plan.bv, plan.b2d, plan.values, ...sizePathPairs[plan.values]]);
    assert.equal(table.bv.length, rows); assert.equal(table.b2d.length, columns); assert.equal(table.values.flat().length, rows * columns);
    assert.equal(table.bv[2], 0, "valid BV=0 must not be filtered out with the inactive padding");
    assert.equal(new Set(table.bv).size, rows); assert.equal(new Set(table.b2d).size, columns);
    assert.deepEqual(table.values.flat(), group.values.slice(0, rows * columns).map(field => Number(field.value)));
    assert.equal(table.values[2][1], 1030, "the active stride is five, not the eight-element storage capacity");
    assert.ok(!table.values.flat().includes(54321));
    assert.equal(model.interpolateBrightToneThd(table, 29, 60).value, 1350);
    assert.equal(model.interpolateBrightToneThd(table, 0, 30).value, 1030);
    assert.equal(model.interpolateBrightToneThd(table, -1000, -1000).value, 210);
    group.b2d[0].value = "0"; group.values[2 * columns + 1].value = "0";
    response = sizedFields(group, plan, rows, columns);
    const activeZeros = await loader("snapshot:active-zeros", plan);
    assert.equal(activeZeros.b2d[0], 0); assert.equal(activeZeros.values[2][1], 0);
    assert.equal(model.interpolateBrightToneThd(activeZeros, 0, 30).value, 0, "zero cells and a valid zero column node are real data, not padding to drop");
  }
  const plan = model.BRIGHT_TONE_CTRL_THD_PATHS;
  response = sizedFields(zeroFtFixture(plan), plan, 0, 0);
  const zero = await loader("snapshot:disabled-control", plan);
  assert.equal(zero.zeroInitialized, true); assert.equal(zero.values.flat().length, 64);
  assert.deepEqual(model.interpolateBrightToneThd(zero, 2905, 5996), { value: 0, rows: [], columns: [] });
});

test("CAE dimensions reject incomplete, invalid and out-of-range declarations instead of guessing away zeroes", async () => {
  let response;
  const load = tsModuleRuntime({ "@/ipc/cppParser": { cppGetFieldsAtPath: async (_, query) => response.get(query) ?? [] } });
  const model = load(domain), plan = model.FACE_THD_PATHS, loader = load(pane + "useBrightToneThdTable.ts").loadBrightToneThdTable;
  const group = paddedFixture(plan, 8, 8), pair = sizePathPairs[plan.values];
  for (const invalid of [-1, 1.5, 65, "BAD", "Infinity"]) {
    response = sizedFields(group, plan, 8, 8); response.set(pair[0], fields(pair[0], [invalid]));
    await assert.rejects(loader("snapshot:bad-count", plan), /invalid_table/);
  }
  for (const [rows, columns] of [[9, 8], [0, 8], [8, 0], [0, 0]]) {
    response = sizedFields(group, plan, rows, columns);
    await assert.rejects(loader("snapshot:bad-shape", plan), /invalid_table/);
  }
  response = sizedFields(group, plan, 8, 8); response.delete(pair[1]);
  await assert.rejects(loader("snapshot:missing-count", plan), /invalid_table/);
  response = sizedFields(group, plan, 8, 8); response.set(pair[0], fields(pair[0], [7, 8]));
  await assert.rejects(loader("snapshot:many-counts", plan), /invalid_table/);
  response = sizedFields(paddedFixture(plan, 7, 5), plan, 7, 5); response.set(plan.values, response.get(plan.values).slice(0, 34));
  await assert.rejects(loader("snapshot:short-values", plan), /invalid_table/);
  response = sizedFields(paddedFixture(plan, 7, 5), plan, 7, 5); response.get(plan.bv)[1].value = "0";
  await assert.rejects(loader("snapshot:active-duplicate", plan), /invalid_table/, "two zeroes inside the declared active range remain ambiguous");
});

test("manual 401 to padded 7 and back reads 40 threshold plus 2 gain fields and rejects late count results without changing EXIF", async () => {
  const gates = [], r = runtime({
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => new Promise((resolve, reject) => gates.push({ path, query, resolve, reject })) },
  });
  const model = r.load(domain), plans = [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS,
    model.FACE_THD_PATHS, model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS];
  const makeSource = padded => {
    const result = new Map();
    plans.forEach((plan, index) => {
      const zero = index >= 5 || padded && index === 1;
      const rows = padded && index !== 2 ? 7 : 8, columns = padded ? 5 : 8;
      const group = zero ? zeroFtFixture(plan) : paddedFixture(plan, rows, columns, [1000, 1500, 2000, 3000, 4000][index]);
      for (const [query, entries] of sizedFields(group, plan, zero ? 0 : rows, zero ? 0 : columns)) result.set(query, entries);
    });
    for (const path of ["[4][306]", "[4][305]"]) result.set(path, fields(path, [0, 100, 200, 300, 400, 500, 600, 9999]));
    return result;
  };
  const normal = makeSource(false), seven = makeSource(true), view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "D:/fixture/ae_group_Param_401.h", resolvePath: "snapshot:401", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "29", AE_TAG_DRV6_B2D: "60", AE_TAG_DRV6_B2M: "46", AE_TAG_DRV6_M2D: "31", AE_TAG_HSV6_BT_THD: "111",
      [model.BRIGHT_TONE_CTRL_THD_RECORDED_KEY]: "222", AE_TAG_HSV6_MT_THD: "333", [model.DARK_TONE_THD_RECORDED_KEY]: "444", AE_TAG_HSV6_DT_WET: "555" }, imageDataPending: false };
  const chosen = { ...props, filePath: "D:/fixture/ae_group_Param_7.h", resolvePath: "snapshot:7" };
  const settle = (start, input, kind = "all") => {
    for (const gate of gates.slice(start, start + 42)) {
      const isSize = sizeQueryPaths.has(gate.query);
      if (kind === "arrays" && isSize || kind === "sizes" && !isSize) continue;
      assert.ok(input.has(gate.query), "every actual requested path is provided by this fixture");
      gate.resolve(input.get(gate.query));
    }
  };
  const grid = section => nodes(section, n => n.type?.type?.name === "ThdTable")[0];
  const expectedQueries = [...plans.flatMap(plan => [plan.bv, plan.b2d, plan.values, ...sizePathPairs[plan.values]]), "[4][306]", "[4][305]"];
  try {
    r.render(view, props); assert.equal(gates.length, 42);
    assert.deepEqual(gates.map(gate => gate.query), expectedQueries);
    let tree = r.render(view, chosen); assert.equal(gates.length, 84);
    assert.ok(gates.slice(42).every(gate => gate.path === "snapshot:7"));
    settle(0, normal, "arrays"); settle(42, seven, "arrays"); await tick();
    tree = r.render(view, chosen);
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0, "no table can publish before its count reads settle");
    settle(42, seven, "sizes"); await tick(); tree = r.render(view, chosen);
    assert.equal(nodes(tree, n => n.props?.role === "alert").length, 0);
    const tone = toneSections(tree), face = faceSections(tree);
    assert.deepEqual(tone.map(section => [grid(section).props.rows.length, grid(section).props.columns.length]), [[7, 5], [8, 8], [8, 5], [7, 5]]);
    assert.equal(grid(tone[0]).props.rows[2], 0);
    assert.ok(!grid(tone[0]).props.values.flat().includes(54321));
    const expected = [/BT_THD:111\|1350\.0/, /BTC_THD:222\|0\.0/, /MT_THD:333\|2336\.0/, /DT_THD:444\|3350\.0/];
    tone.forEach((section, index) => assert.match(visibleText(nodes(section, n => n.props?.className === "isp7s-thd-summary")[0]), expected[index]));
    assert.equal(grid(face[0]).props.rows.length, 7); assert.equal(grid(face[0]).props.columns.length, 5);
    assert.deepEqual(face.map(section => nodes(section, n => n.props?.className === "isp7s-thd-result")[0].props.children), ["4321.0", "0.0", "0.0", "0.0"]);
    assert.equal(visibleText(faceSection(tree).props.children[1]), "BV 29 / M2D 31FT_THD:555|4321.0");
    settle(0, normal, "sizes"); await tick(); tree = r.render(view, chosen);
    assert.equal(grid(toneSections(tree)[0]).props.rows.length, 7, "late 401 size responses cannot retarget the manual 7 selection");
    assert.equal(gates.length, 84);
    const pending = { ...props, resolvePath: null, sourceRevision: 2, sourcePending: true };
    tree = r.render(view, pending); assert.equal(gates.length, 84);
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0);
    const back = { ...props, resolvePath: "snapshot:401-new", sourceRevision: 2 };
    r.render(view, back); assert.equal(gates.length, 126);
    settle(84, normal); await tick(); tree = r.render(view, back);
    assert.equal(nodes(tree, n => n.props?.role === "alert").length, 0);
    assert.ok(toneSections(tree).every(section => grid(section).props.rows.length === 8 && grid(section).props.columns.length === 8));
    assert.match(visibleText(nodes(toneSections(tree)[1], n => n.props?.className === "isp7s-thd-summary")[0]), /BTC_THD:222\|1850\.0/, "the disabled 7 result must not survive switching back to a configured file");
    const imagePending = r.render(view, { ...back, imageDataPending: true });
    assert.ok(nodes(imagePending, n => n.props?.className === "isp7s-thd-summary").every(summary => !visibleText(summary).includes("1350.0")));
    assert.equal(gates.length, 126);
  } finally { r.dispose(); }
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
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => deferredArrayFields(gates, path, query) } });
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
  const gates = [], r = runtime({ "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => deferredArrayFields(gates, path, query) } });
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
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => ({ table: tables[paths.values], loading: false, error: null }) },
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "selected.h", resolvePath: "snapshot:real", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", "AE_TAG_DRV6_B2D": "200", AE_TAG_DRV6_B2M: "400", AE_TAG_HSV6_BT_THD: "399", "AE_TAG_MTV6_MAINT_THD": "321", AE_TAG_HSV6_MT_THD: "701", "AE_TAG_HSV6_DT_THD": "601" }, imageDataPending: false,
    onSourceJump: (...args) => jumps.push(args) };
  try {
    let tree = r.render(view, props);
    const sections = toneSections(tree);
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
    const grids = nodes(tree, n => n.type?.type?.name === "ThdTable");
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
    const gridTree = renderThd(grids[0].props);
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
    assert.deepEqual(jumps[2][1].paths, ["[4][292]", "[4][293]", "[4][294]", "[4][306]"]);
    const darkSource = nodes(sections[3], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.dark_source")[0];
    darkSource.props.onClick(); assert.equal(jumps[3][0], "CAE.Dark Tone");
    assert.deepEqual(jumps[3][1].paths, ["[4][297]", "[4][298]", "[4][299]", "[4][305]"]);
    nodes(sections[0], n => n.type === "Button" && n.props["aria-label"] === "isp7s.hs_thd.layout")[0].props.onClick();
    tree = r.render(view, props); assert.equal(nodes(tree, n => n.props?.className === "isp7s-thd-cards")[0].props["data-vertical"], "true");
    tree = r.render(view, { ...props, tomlData: { ...props.tomlData, [model.BRIGHT_TONE_CTRL_THD_RECORDED_KEY]: "" } });
    assert.deepEqual(toneSections(tree).flatMap(section => nodes(section, n => n.props?.className === "isp7s-thd-recorded")).map(n => n.props.children), ["399", "—", "701", "601"], "control does not borrow another recorded threshold tag");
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
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0, "a document load error cannot leave any threshold table visible");
  } finally { r.dispose(); }
});

test("Face Tuning shows four compact independent BV/M2D cards with idx badges and per-table header results", () => {
  const model = tsModuleRuntime()(domain), jumps = [];
  const groups = [fixture(), controlFixture(), middleFixture(), darkFixture(), faceFixture(), yellowFixture(), whiteFixture(), blackFixture()];
  const plans = [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS,
    model.FACE_THD_PATHS, model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS];
  const tables = new Map(groups.map((group, index) => [plans[index].values, model.buildBrightToneThdTable(group.bv, group.b2d, group.values, plans[index])]));
  const overrides = new Map();
  const r = runtime({
    "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? key + ":" + JSON.stringify(params) : key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge", Dropdown: "Dropdown", Option: "Option" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => overrides.get(paths.values) ?? { table: tables.get(paths.values), loading: false, error: null } },
    "@/ipc/cppParser": { cppGetFieldsAtPath: async () => [] },
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "selected.h", resolvePath: "snapshot:current", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", AE_TAG_DRV6_B2D: "200", AE_TAG_DRV6_B2M: "400", AE_TAG_DRV6_M2D: "450", AE_TAG_HSV6_DT_WET: "777" }, imageDataPending: false,
    onSourceJump: (...args) => jumps.push(args) };
  const layout = tree => nodes(tree, n => ["isp7s-thd-cards", "isp7s-face-tuning-grid"].includes(n.props?.className));
  const layoutButton = section => nodes(section.props.children[0], n => n.type === "Button" && /\.layout$/.test(n.props["aria-label"]))[0];
  const headerResults = tree => faceSections(tree).map(section => nodes(section, n => n.props?.className === "isp7s-thd-result")[0].props.children);
  try {
    let tree = r.render(view, props), parent = faceSection(tree);
    const originals = toneSections(tree), nested = faceSections(tree);
    assert.deepEqual([layout(tree)[0].props.children].flat(Infinity).map(n => n.props["aria-label"]),
      ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone", "Face Tuning"]);
    assert.deepEqual(nested.map(n => n.props["aria-label"]), ["Face THD", "Yellow FT", "White FT", "Black FT"]);
    assert.deepEqual(headerResults(tree), ["3350.0", "345.0", "1100.0", "520.0"], "each header uses its own matrix and current BV/M2D, not its former Tone preview");
    nested.forEach((card, index) => {
      const header = card.props.children[0], table = tables.get(plans[index + 4].values);
      assert.equal(card.props.className, "isp7s-thd-card isp7s-ft-card");
      assert.equal(nodes(header, n => n.type === "strong")[0].props.children, card.props["aria-label"]);
      const badge = nodes(header, n => n.type === "Badge")[0];
      assert.equal(visibleText(badge), "idx" + index);
      assert.equal(badge.props.appearance, "tint"); assert.equal(badge.props.size, "small");
      assert.equal(header.props.children[0].props.className, "isp7s-thd-title");
      assert.equal(nodes(card, n => n.props?.className === "isp7s-thd-summary").length, 0);
      assert.equal(nodes(card, n => n.type === "Button" || n.type === "Save").length, 0, "statistics controls live in the parent header");
      assert.equal(nodes(header, n => n.props?.className === "isp7s-thd-result")[0].props.title, "isp7s.face_tuning.interpolated");
      const grid = nodes(card, n => n.type?.type?.name === "ThdTable")[0];
      assert.equal(grid.props.columnLabel, "M2D"); assert.equal(grid.props.rowLabel, "BV");
      assert.equal(grid.props.rows, table.bv); assert.equal(grid.props.columns, table.b2d); assert.equal(grid.props.values, table.values);
      assert.notEqual(grid.props.values, nodes(originals[index], n => n.type?.type?.name === "ThdTable")[0].props.values);
      assert.deepEqual(grid.props.activeRows, [[0, 1], [1, 2], [0, 1], [1, 2]][index]);
      assert.deepEqual(grid.props.activeColumns, [[1, 2], [0, 1], [1, 2], [1, 2]][index]);
      const gridTree = renderThd(grid.props);
      assert.deepEqual(nodes(gridTree, n => n.type === "th" && n.props.scope === "col").slice(1).map(n => n.props.children), groups[index + 4].b2d.map(field => field.value));
      assert.deepEqual(nodes(gridTree, n => n.type === "th" && n.props.scope === "row").map(n => n.props.children), groups[index + 4].bv.map(field => field.value));
      assert.deepEqual(nodes(gridTree, n => n.type === "td").map(n => n.props.children), groups[index + 4].values.map(field => field.value));
      assert.equal(nodes(card, n => n.props?.role === "note").length, 0, "nested cards have only a header and table, no third note band");
      assert.equal([card.props.children].flat(Infinity).filter(Boolean).length, 2);
      assert.equal(card.props["data-edge-bottom"], index >= 2 ? "true" : undefined);
    });
    assert.equal(parent.props.className, "isp7s-thd-card isp7s-face-tuning-card");
    assert.equal(parent.props["aria-busy"], false);
    const [header, summary, body, footer] = parent.props.children;
    assert.equal(header.type, "header"); assert.equal(nodes(header.props.children[0], n => n.type === "strong")[0].props.children, "Face Tuning");
    assert.equal(summary.props.className, "isp7s-thd-summary");
    assert.equal(visibleText(summary), "BV 1000 / M2D 450FT_THD:777|3350.0", "new FT tables must not silently change the parent's idx0-only result");
    assert.equal(body.props.className, "isp7s-face-tuning-tables");
    assert.equal(nodes(body, n => n.type === "section").length, 4);
    assert.equal(footer.type, "footer");
    assert.equal(nodes(footer, n => n.type?.name === "CaeCardHelp")[0].props.hint, "isp7s.face_tuning.read_only");
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 8);
    assert.equal(nodes(tree, n => n.props?.className === "isp7s-thd-summary").length, 5);
    nodes(header, n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.source_all")[0].props.onClick();
    assert.equal(jumps[0][0], "CAE.Face Tuning");
    assert.deepEqual(jumps[0][1], { paths: plans.slice(4).flatMap(plan => Object.values(plan)), jump_to: "first", highlight: "ranges" });

    assert.equal(layoutButton(parent).props.icon.type, "TableSimple24Regular");
    assert.equal(nodes(parent.props.children[0], n => n.type === "Dropdown").length, 0);
    assert.deepEqual([layout(tree)[0].props["data-vertical"], layout(tree)[1].props["data-single"]], [undefined, undefined]);
    layoutButton(parent).props.onClick(); tree = r.render(view, props);
    assert.deepEqual([layout(tree)[0].props["data-vertical"], layout(tree)[1].props["data-single"]], [undefined, "true"]);
    assert.equal(layoutButton(faceSection(tree)).props.icon.type, "Square24Regular");
    assert.deepEqual(faceSections(tree).map(section => section.props["aria-label"]), ["Face THD"]);
    let selector = nodes(faceSection(tree).props.children[0], n => n.type === "Dropdown")[0];
    assert.equal(selector.props.value, "idx0"); assert.deepEqual(selector.props.selectedOptions, ["0"]);
    assert.deepEqual(nodes(selector, n => n.type === "Option").map(n => n.props.value), ["0", "1", "2", "3"]);
    selector.props.onOptionSelect({}, { optionValue: "3" }); tree = r.render(view, props);
    assert.deepEqual(faceSections(tree).map(section => section.props["aria-label"]), ["Black FT"]);
    assert.equal(nodes(faceSection(tree).props.children[0], n => n.type === "Dropdown")[0].props.value, "idx3");
    layoutButton(toneSections(tree)[0]).props.onClick(); tree = r.render(view, props);
    assert.deepEqual([layout(tree)[0].props["data-vertical"], layout(tree)[1].props["data-single"]], ["true", "true"]);
    layoutButton(faceSection(tree)).props.onClick(); tree = r.render(view, props);
    assert.deepEqual([layout(tree)[0].props["data-vertical"], layout(tree)[1].props["data-single"]], ["true", undefined]);
    assert.equal(faceSections(tree).length, 4);
    assert.equal(nodes(faceSection(tree).props.children[0], n => n.type === "Dropdown").length, 0);

    for (let index = 0; index < 4; index++) {
      overrides.set(plans[index].values, { table: null, loading: true, error: null });
    }
    tree = r.render(view, props);
    assert.equal(faceSection(tree).props["aria-busy"], false, "top Tone loading no longer affects any Face Tuning state");
    assert.deepEqual(headerResults(tree), ["3350.0", "345.0", "1100.0", "520.0"]);
    overrides.clear();
    for (let index = 1; index < 4; index++) {
      overrides.set(plans[index + 4].values, { table: null, loading: true, error: null });
      tree = r.render(view, props);
      assert.equal(faceSection(tree).props["aria-busy"], true);
      const expected = ["3350.0", "345.0", "1100.0", "520.0"]; expected[index] = "—";
      assert.deepEqual(headerResults(tree), expected, "one pending FT table does not borrow data or clear another table");
      assert.equal(visibleText(faceSection(tree).props.children[1]), "BV 1000 / M2D 450FT_THD:777|3350.0");
      overrides.clear();
    }
    for (const change of [{ sourcePending: true }, { sourceLoadError: "read failed" }, { resolvePath: null }, { onSourceJump: undefined }]) {
      tree = r.render(view, { ...props, ...change });
      const sourceButtons = nodes(faceSection(tree), n => n.type === "Button" && n.props["aria-label"] === "isp7s.face_tuning.source_all");
      assert.equal(sourceButtons.length, 1); assert.equal(sourceButtons[0].props.disabled, true);
    }
  } finally { r.dispose(); }
});

test("all Face Tuning results use exact BV/M2D, hide pending EXIF, and only idx0 supplies parent FT_THD", () => {
  const model = tsModuleRuntime()(domain), groups = [faceFixture(), yellowFixture(), whiteFixture(), blackFixture()];
  const plans = [model.FACE_THD_PATHS, model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS];
  const states = new Map(groups.map((g, index) => [plans[index].values, { table: model.buildBrightToneThdTable(g.bv, g.b2d, g.values, plans[index]), loading: false, error: null }]));
  const r = runtime({
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./useBrightToneThdTable": { useBrightToneThdTable: ({ paths }) => states.get(paths.values) ?? { table: null, loading: false, error: null } },
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "selected.h", resolvePath: "snapshot:face", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", AE_TAG_DRV6_M2D: "450", AE_TAG_HSV6_DT_WET: "777",
      AE_TAG_DRV6_B2D: "200", AE_TAG_DRV6_B2M: "400", [model.DARK_TONE_THD_RECORDED_KEY]: "601", AE_TAG_HSV6_FT_THD: "999" }, imageDataPending: false };
  const normal = ["3350.0", "345.0", "1100.0", "520.0"], empty = ["—", "—", "—", "—"];
  const check = (patch, expectedSummary, expectedResults) => {
    const tree = r.render(view, { ...props, ...patch });
    assert.equal(visibleText(faceSection(tree).props.children[1]), expectedSummary);
    assert.deepEqual(faceSections(tree).map(section => nodes(section, n => n.props?.className === "isp7s-thd-result")[0].props.children), expectedResults);
    return tree;
  };
  try {
    check({}, "BV 1000 / M2D 450FT_THD:777|3350.0", normal);
    for (const value of [undefined, "", "bad", "Infinity"]) {
      const tree = check({ tomlData: { ...props.tomlData, AE_TAG_DRV6_M2D: value } }, "BV 1000 / M2D —FT_THD:777|—", empty);
      for (const section of faceSections(tree)) {
        const grid = nodes(section, n => n.type?.type?.name === "ThdTable")[0];
        assert.deepEqual(grid.props.activeRows, []); assert.deepEqual(grid.props.activeColumns, []);
      }
      check({ tomlData: { ...props.tomlData, AE_TAG_HSV6_DT_WET: value } }, "BV 1000 / M2D 450FT_THD:—|3350.0", normal);
    }
    check({ tomlData: { ...props.tomlData, AE_TAG_FACE_20_REAL_BV_X1000: "" } }, "BV — / M2D 450FT_THD:777|—", empty);
    // Keep the existing full-precision accumulation/formatter: cancellation in
    // the signed White fixture leaves a tiny negative residual, displayed -0.0.
    check({ tomlData: { ...props.tomlData, AE_TAG_FACE_20_REAL_BV_X1000: "0", AE_TAG_DRV6_M2D: "0", AE_TAG_HSV6_DT_WET: "0" } },
      "BV 0 / M2D 0FT_THD:0|2500.0", ["2500.0", "210.0", "-0.0", "380.0"]);
    check({ tomlData: { ...props.tomlData, AE_TAG_DRV6_M2D: "444.44" } },
      "BV 1000 / M2D 444.44FT_THD:777|3344.4", ["3344.4", "344.4", "1088.9", "519.4"]);
    const pending = check({ imageDataPending: true }, "BV — / M2D —FT_THD:—|—", empty);
    assert.equal(nodes(faceSection(pending), n => n.type?.type?.name === "ThdTable").length, 4, "only old image results are hidden, not the parameter tables");
    const parsing = check({ sourcePending: true }, "BV 1000 / M2D 450FT_THD:777|—", empty);
    assert.equal(nodes(faceSection(parsing), n => n.type?.type?.name === "ThdTable").length, 0);
    const failed = check({ sourceLoadError: "open failed" }, "BV 1000 / M2D 450FT_THD:777|—", empty);
    assert.ok(faceSections(failed).every(section => nodes(section, n => n.props?.role === "alert")[0].props.children === "isp7s.hs_thd.read_failed"));
    assert.equal(nodes(faceSection(failed), n => n.type?.type?.name === "ThdTable").length, 0);
    for (let index = 0; index < 4; index++) {
      const key = plans[index].values, previous = states.get(key);
      states.set(key, { table: null, loading: false, error: "isp7s.hs_thd.invalid_table" });
      const expected = [...normal]; expected[index] = "—";
      const tree = check({}, "BV 1000 / M2D 450FT_THD:777|" + expected[0], expected);
      assert.equal(nodes(faceSections(tree)[index], n => n.props?.role === "alert")[0].props.children, "isp7s.hs_thd.invalid_table");
      states.set(key, previous);
    }
  } finally { r.dispose(); }
});

test("real CAE readers show explicit zero FT grids and missing-value dash grids without borrowing Face values", async () => {
  let mode = "zero", model;
  const calls = [], r = runtime({
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: async (path, query) => {
      calls.push([path, query]);
      const colorPlan = [model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS].find(plan => Object.values(plan).includes(query));
      if (colorPlan) return mode === "zero" ? Object.values(zeroFtFixture(colorPlan)).find(entries => entries[0].path.startsWith(query + ".")) : [];
      const groups = [fixture(), controlFixture(), middleFixture(), darkFixture(), ...(mode === "face-missing" ? [] : [faceFixture()])];
      return groups.flatMap(group => Object.values(group)).find(entries => entries[0].path.startsWith(query + ".")) ?? [];
    } },
  });
  model = r.load(domain);
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", AE_TAG_DRV6_M2D: "450", AE_TAG_HSV6_DT_WET: "777" }, imageDataPending: false };
  const grids = tree => faceSections(tree).slice(1).map(section => nodes(section, n => n.type?.type?.name === "ThdTable")[0]);
  const results = tree => faceSections(tree).slice(1).map(section => nodes(section, n => n.props?.className === "isp7s-thd-result")[0].props.children);
  try {
    r.render(view, props); await tick(); let tree = r.render(view, props);
    assert.equal(calls.length, 42); assert.deepEqual(results(tree), ["0.0", "0.0", "0.0"]);
    assert.equal(nodes(faceSection(tree), n => n.props?.role === "alert").length, 0);
    assert.equal(faceSection(tree).props["aria-busy"], false);
    for (const grid of grids(tree)) {
      assert.equal(grid.props.placeholder, false);
      assert.deepEqual(grid.props.rows, Array(8).fill(0)); assert.deepEqual(grid.props.columns, Array(8).fill(0));
      assert.deepEqual(grid.props.activeRows, []); assert.deepEqual(grid.props.activeColumns, []);
      const rendered = renderThd(grid.props);
      assert.equal(nodes(rendered, n => n.type === "td").length, 64);
      assert.ok(nodes(rendered, n => n.type === "td").every(n => n.props.children === "0"));
      assert.ok(nodes(rendered, n => n.type === "th" && n.props.scope === "row").every(n => n.props.children === "0"));
      assert.ok(nodes(rendered, n => n.type === "th" && n.props.scope === "col").slice(1).every(n => n.props.children === "0"));
    }
    assert.equal(visibleText(faceSection(tree).props.children[1]), "BV 1000 / M2D 450FT_THD:777|3350.0");
    tree = r.render(view, { ...props, imageDataPending: true });
    assert.deepEqual(results(tree), ["—", "—", "—"], "zero initializers do not masquerade as current-image results while EXIF is pending");
    assert.ok(grids(tree).every(grid => grid.props.values.flat().every(value => value === 0)));

    mode = "empty"; const emptyProps = { ...props, sourceRevision: 2 };
    tree = r.render(view, emptyProps);
    assert.equal(nodes(faceSection(tree), n => n.type?.type?.name === "ThdTable").length, 0, "switching source revision immediately hides prior zero grids");
    await tick(); tree = r.render(view, emptyProps);
    assert.equal(calls.length, 84); assert.deepEqual(results(tree), ["—", "—", "—"]);
    assert.equal(nodes(faceSection(tree), n => n.props?.role === "alert").length, 0, "absence is a dash display state, not invalid numeric data");
    assert.equal(faceSection(tree).props["aria-busy"], false);
    const faceGrid = nodes(faceSections(tree)[0], n => n.type?.type?.name === "ThdTable")[0];
    for (const [index, grid] of grids(tree).entries()) {
      assert.equal(grid.props.placeholder, true);
      assert.equal(grid.props.rowLabel, "BV"); assert.equal(grid.props.columnLabel, "M2D");
      assert.equal(grid.props.rows.length, faceGrid.props.rows.length); assert.equal(grid.props.columns.length, faceGrid.props.columns.length);
      assert.equal(grid.props.rows.length, 2); assert.equal(grid.props.columns.length, 3);
      assert.notEqual(grid.props.rows, faceGrid.props.rows); assert.notEqual(grid.props.values, faceGrid.props.values);
      assert.ok(grid.props.rows.every(Number.isNaN)); assert.ok(grid.props.columns.every(Number.isNaN)); assert.ok(grid.props.values.flat().every(Number.isNaN));
      const rendered = renderThd(grid.props);
      assert.equal(rendered.props["data-placeholder"], true);
      assert.deepEqual(nodes(rendered, n => n.type === "td").map(n => n.props.children), Array(6).fill("—"));
      assert.ok(nodes(rendered, n => n.type === "th" && n.props.scope === "row").every(n => n.props.children === "—"));
      assert.equal(nodes(faceSections(tree)[index + 1], n => n.props?.role === "note").length, 0);
      assert.equal(nodes(faceSections(tree)[index + 1], n => n.props?.className === "isp7s-thd-result")[0].props.title, "isp7s.face_tuning.empty");
    }
    assert.equal(visibleText(faceSection(tree).props.children[1]), "BV 1000 / M2D 450FT_THD:777|3350.0");
    mode = "face-missing"; const missingProps = { ...props, sourceRevision: 3 };
    r.render(view, missingProps); await tick(); tree = r.render(view, missingProps);
    assert.equal(calls.length, 126);
    assert.equal(nodes(faceSections(tree)[0], n => n.props?.role === "alert").length, 1, "Face THD still uses strict source validation");
    assert.ok(grids(tree).every(grid => grid.props.rows.length === 8 && grid.props.columns.length === 8 && grid.props.values.flat().every(Number.isNaN)), "no prior Face dimensions survive a revision without a valid reference");
    assert.deepEqual(results(tree), ["—", "—", "—"]);
    tree = r.render(view, { ...missingProps, sourceLoadError: "failed current document" });
    assert.ok(faceSections(tree).every(section => nodes(section, n => n.props?.role === "alert")[0].props.children === "isp7s.hs_thd.read_failed"));
    assert.equal(nodes(faceSection(tree), n => n.type?.type?.name === "ThdTable").length, 0, "source read errors are never converted into zero or empty data");
    assert.equal(calls.length, 126);
  } finally { r.dispose(); }
});

test("Face Tuning remains visible without a parameter directory and does not start additional reads", () => {
  const calls = [], r = runtime({
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: (...args) => { calls.push(args); return Promise.resolve([]); } },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  try {
    const tree = r.render(view, { filePath: "", resolvePath: null, sourceRevision: 0, sourcePending: false, tomlData: {}, imageDataPending: false });
    assert.equal(calls.length, 0); assert.equal(nodes(tree, n => n.type === "section").length, 9);
    assert.equal(faceSections(tree).length, 4);
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0, "no fake Face values or guessed parameter paths");
    assert.equal(nodes(faceSection(tree), n => n.props?.role === "status" && n.props.children === "isp7s.ae_select_directory").length, 4);
    const sources = nodes(faceSection(tree), n => n.type === "Button" && n.props["aria-label"]?.startsWith("isp7s.face_tuning.source"));
    assert.equal(sources.length, 1); assert.ok(sources.every(n => n.props.disabled));
    assert.equal(visibleText(faceSection(tree).props.children[1]), "BV — / M2D —FT_THD:—|—");
    const stats = nodes(faceSection(tree).props.children[0], n => n.type === "Button" && ["isp7s.cae.heatmap", "isp7s.cae.scatter"].includes(n.props["aria-label"]));
    assert.equal(stats.length, 2);
    assert.ok(stats.every(button => button.props.disabled), "statistics require a parameter file");
  } finally { r.dispose(); }
});

test("eight CAE tables independently settle and clear old generations with array reads gated and size fields absent", async () => {
  const gates = [], r = runtime({
    "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? key + ":" + JSON.stringify(params) : key }) },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
    "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => deferredArrayFields(gates, path, query) },
  });
  const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
  const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, sourcePending: false,
    tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", AE_TAG_DRV6_B2D: "200", AE_TAG_DRV6_B2M: "400", AE_TAG_DRV6_M2D: "450", AE_TAG_HSV6_DT_WET: "777" }, imageDataPending: false };
  const settle = (round, group, valid = true) => {
    for (const gate of gates.slice(round, round + 26)) {
      const fields = Object.values(group).find(entries => entries[0].path.startsWith(gate.query + "."));
      if (fields) gate.resolve(valid ? fields : fields.map(field => ({ ...field, value: "INVALID" })));
    }
  };
  const gridCounts = sections => sections.map(section => nodes(section, n => n.type?.type?.name === "ThdTable").length);
  try {
    r.render(view, props); assert.equal(gates.length, 26);
    assert.deepEqual(gates.map(gate => gate.query), ["[4][287]", "[4][288]", "[4][289]", "[4][318]", "[4][319]", "[4][320]", "[4][292]", "[4][293]", "[4][294]", "[4][297]", "[4][298]", "[4][299]",
      "[4][302]", "[4][303]", "[4][304]", "[4][342]", "[4][343]", "[4][344]", "[4][347]", "[4][348]", "[4][349]", "[4][352]", "[4][353]", "[4][354]", "[4][306]", "[4][305]"]);
    settle(0, fixture()); settle(0, controlFixture(), false); settle(0, middleFixture()); settle(0, darkFixture(), false); await tick();
    let tree = r.render(view, props);
    assert.deepEqual(gridCounts(toneSections(tree)), [1, 0, 1, 0]);
    assert.deepEqual(gridCounts(faceSections(tree)), [0, 0, 0, 0], "none of the compact FT cards borrow a settled Tone table");
    assert.equal(faceSection(tree).props["aria-busy"], true);
    settle(0, faceFixture()); settle(0, yellowFixture(), false); settle(0, whiteFixture()); settle(0, blackFixture(), false); await tick();
    tree = r.render(view, props);
    assert.deepEqual(gridCounts(faceSections(tree)), [1, 0, 1, 0]);
    assert.equal(faceSection(tree).props["aria-busy"], false);
    assert.match(visibleText(faceSection(tree).props.children[1]), /FT_THD:777\|3350\.0/);
    assert.equal(gates.length, 26, "rerenders and displaying results do not duplicate table reads");
    for (const [index, wanted, forbidden] of [[1, ["[4][342]", "[4][343]", "[4][344]"], "[4][318]"], [3, ["[4][352]", "[4][353]", "[4][354]"], "[4][297]"]]) {
      const error = nodes(faceSections(tree)[index], n => n.props?.role === "alert")[0].props.children;
      assert.ok(wanted.every(path => error.includes(path))); assert.ok(!error.includes(forbidden));
    }
    const pending = { ...props, resolvePath: null, sourcePending: true };
    assert.equal(nodes(r.render(view, pending), n => n.type?.type?.name === "ThdTable").length, 0);
    assert.equal(gates.length, 26);
    const next = { ...props, filePath: "B.h", resolvePath: "snapshot:B", sourceRevision: 2 };
    tree = r.render(view, next);
    assert.equal(gates.length, 52);
    assert.equal(faceSection(tree).props["aria-busy"], true);
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0);
    assert.equal(nodes(tree, n => n.props?.role === "alert").length, 0);
    settle(26, yellowFixture()); settle(26, blackFixture()); await tick();
    tree = r.render(view, next);
    assert.deepEqual(gridCounts(toneSections(tree)), [0, 0, 0, 0], "new FT tables settle without needing the old Tone sources");
    assert.deepEqual(gridCounts(faceSections(tree)), [0, 1, 0, 1]);
    assert.match(visibleText(faceSection(tree).props.children[1]), /FT_THD:777\|—/);
    const latest = { ...next, filePath: "C.h", resolvePath: "snapshot:C" };
    r.render(view, latest); assert.equal(gates.length, 78);
    for (const group of [fixture(), controlFixture(), middleFixture(), darkFixture(), faceFixture(), whiteFixture()]) settle(26, group);
    await tick(); tree = r.render(view, latest);
    assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 0, "late B Face/FT/Tone tables cannot become C tables");
    assert.match(visibleText(faceSection(tree).props.children[1]), /FT_THD:777\|—/);
    r.dispose(); gates.forEach(gate => gate.resolve([])); await tick();
    assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("each Face Tuning table rejects invalid, failed and late same-source revisions without borrowing another table", async () => {
  for (let selected = 0; selected < 4; selected++) {
    const allGroups = [fixture(), controlFixture(), middleFixture(), darkFixture(), faceFixture(), yellowFixture(), whiteFixture(), blackFixture()];
    const groups = allGroups.slice(4), queryPaths = Object.values(groups[selected]).map(entries => entries[0].path.split(".")[0]);
    const gates = [], r = runtime({
      "react-i18next": { useTranslation: () => ({ t: (key, params) => params ? key + ":" + JSON.stringify(params) : key }) },
      "@fluentui/react-components": { Button: "Button", Badge: "Badge" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
      "./chart/SourceTableSaveButton": { FaceTableSaveButton: "Save" },
      "@/ipc/cppParser": { cppGetFieldsAtPath: (path, query) => deferredArrayFields(gates, path, query) },
    });
    const view = r.load(pane + "CaeToneThdPage.tsx").CaeToneThdPage;
    const props = { filePath: "A.h", resolvePath: "snapshot:A", sourceRevision: 1, sourcePending: false,
      tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "1000", AE_TAG_DRV6_M2D: "450", AE_TAG_HSV6_DT_WET: "777" }, imageDataPending: false };
    const settle = (round, group, valid = true) => {
      for (const gate of gates.slice(round, round + 26)) {
        const fields = Object.values(group).find(entries => entries[0].path.startsWith(gate.query + "."));
        if (fields) gate.resolve(valid ? fields : fields.map(field => ({ ...field, value: "INVALID" })));
      }
    };
    try {
      r.render(view, props); assert.equal(gates.length, 26);
      allGroups.forEach((group, index) => settle(0, group, index !== selected + 4)); await tick();
      let tree = r.render(view, props), card = faceSections(tree)[selected];
      assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 7);
      assert.equal(nodes(card, n => n.type?.type?.name === "ThdTable").length, 0);
      const error = nodes(card, n => n.props?.role === "alert")[0].props.children;
      assert.ok(queryPaths.every(path => error.includes(path)));
      assert.ok(error.startsWith("isp7s.hs_thd.invalid_table:"));
      assert.match(visibleText(faceSection(tree).props.children[1]), selected === 0 ? /FT_THD:777\|—/ : /FT_THD:777\|3350\.0/);

      const next = { ...props, sourceRevision: 2 }, latest = { ...props, sourceRevision: 3 };
      r.render(view, next); r.render(view, latest); assert.equal(gates.length, 78);
      settle(26, groups[selected]); await tick();
      tree = r.render(view, latest);
      assert.equal(nodes(faceSections(tree)[selected], n => n.type?.type?.name === "ThdTable").length, 0, "same capability still rejects an old revision");
      assert.match(visibleText(faceSection(tree).props.children[1]), /FT_THD:777\|—/);
      const doubled = groups[selected]; doubled.values = doubled.values.map(field => ({ ...field, value: String(Number(field.value) * 2) }));
      settle(52, doubled); await tick();
      tree = r.render(view, latest);
      assert.equal(nodes(tree, n => n.type?.type?.name === "ThdTable").length, 1, "each FT table can settle before every unrelated table");
      assert.equal(faceSections(tree)[selected].props["aria-busy"], false);
      const expected = ["6700.0", "690.0", "2200.0", "1040.0"][selected];
      assert.equal(nodes(faceSections(tree)[selected], n => n.props?.className === "isp7s-thd-result")[0].props.children, expected);
      assert.equal(nodes(faceSections(tree)[selected], n => n.props?.role === "alert").length, 0);
      assert.match(visibleText(faceSection(tree).props.children[1]), selected === 0 ? /FT_THD:777\|6700\.0/ : /FT_THD:777\|—/);

      const failed = { ...props, sourceRevision: 4 };
      r.render(view, failed); assert.equal(gates.length, 104);
      const active = gates.slice(78).filter(gate => queryPaths.includes(gate.query));
      assert.equal(active.length, 3);
      active[0].reject(Error("current FT read failed")); active[1].resolve([]); active[2].resolve([]); await tick();
      tree = r.render(view, failed);
      assert.ok(nodes(faceSections(tree)[selected], n => n.props?.role === "alert")[0].props.children.startsWith("isp7s.hs_thd.read_failed:"));
      assert.equal(nodes(faceSections(tree)[selected], n => n.props?.className === "isp7s-thd-result")[0].props.children, "—");
      assert.match(visibleText(faceSection(tree).props.children[1]), /FT_THD:777\|—/);
      r.dispose(); gates.forEach(gate => gate.resolve([])); await tick();
      assert.equal(r.lateWrites, 0);
    } finally { r.dispose(); }
  }
});

test("ImagePane routes all four tone cards to CAE and keeps HS on its existing implementation", () => {
  const load = tsModuleRuntime({ react: { useState: initial => [initial, () => {}], useRef: current => ({ current }), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {} },
    zustand: { create: () => initializer => { const store = createStore(initializer); return Object.assign(selector => selector(store.getState()), store); } },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": { Button: "Button", Select: "Select" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@tauri-apps/api/window": {}, "@/services/sourceTransitions": {}, "@/locales/i18n": { i18n: { t: key => key } },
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

test("Face Tuning embeds square cards edge-to-edge with cross gaps and a full-width single view", () => {
  const root = postcss.parse(read("src/views/mtk/isp7s/isp7s.css"));
  const declarations = selector => Object.fromEntries(root.nodes.find(n => n.type === "rule" && n.selector === selector).nodes.map(n => [n.prop, n.value]));
  assert.equal(declarations(".isp7s-face-tuning-card")["grid-column"], "1 / -1");
  const body = declarations(".isp7s-face-tuning-tables");
  assert.equal(body["container-type"], "inline-size", "nested cards use the Face content width, not the wider viewport");
  assert.equal(body.padding, "0");
  assert.equal(body["border-top"], "1px solid var(--colorNeutralStroke2)");
  assert.equal(body["border-bottom"], body["border-top"]);
  assert.equal(declarations(".isp7s-face-tuning-grid")["grid-template-columns"], "repeat(2, minmax(0, 1fr))");
  assert.equal(declarations(".isp7s-face-tuning-grid").gap, "12px", "only the central horizontal/vertical channels retain spacing");
  assert.equal(declarations(".isp7s-face-tuning-grid")["align-items"], "stretch");
  assert.equal(declarations('.isp7s-face-tuning-grid[data-single="true"]')["grid-template-columns"], "minmax(0, 1fr)");
  assert.equal(declarations('.isp7s-face-tuning-grid[data-single="true"]').gap, "0");
  assert.equal(declarations(".isp7s-ft-card")["border-radius"], "0");
  assert.equal(declarations(".isp7s-ft-card").border, "0");
  assert.equal(declarations(".isp7s-ft-card")["box-shadow"], "none");
  assert.equal(declarations('.isp7s-ft-card[data-edge-bottom="true"] .isp7s-thd-table')["border-bottom"], "0", "parent contact edges do not draw a second bottom frame");
  assert.equal(declarations(".isp7s-thd-card")["border-radius"], "12px", "Tone and the Face parent keep their original rounding");
  assert.equal(declarations(".isp7s-thd-table-scroll")["overflow-x"], "auto", "wide tables scroll inside each card");
  assert.equal(declarations(".isp7s-thd-title").display, "flex");
  assert.equal(declarations(".isp7s-thd-title").gap, "8px");
  assert.equal(declarations(".isp7s-thd-result")["font-family"], "var(--luxe-font-monospace)");
  assert.equal(declarations(".isp7s-thd-result").color, "var(--colorBrandForeground1)");
  assert.equal(declarations(".isp7s-ft-card:has(.isp7s-thd-table-scroll) > .isp7s-thd-header")["border-bottom"], "0", "the compact Face header and table do not draw two adjacent lines");
});

test("CAE threshold states retain localized messages and independent semantic styling", () => {
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const key of ["loading", "invalid_table", "read_failed", "heatmap_pending", "source", "ctrl_source", "middle_source", "dark_source", "layout", "read_only"]) assert.equal(typeof strings[`isp7s.hs_thd.${key}`], "string");
    for (const key of ["source_all", "empty", "interpolated", "layout", "select", "read_only"]) assert.equal(typeof strings[`isp7s.face_tuning.${key}`], "string");
    for (const key of ["preview", "preview_source", "source"]) assert.equal(strings[`isp7s.face_tuning.${key}`], undefined, "obsolete temporary Tone preview text is removed from all locales");
  }
  const css = read("src/views/mtk/isp7s/isp7s.css");
  assert.match(css, /\.isp7s-thd-table th \{ background: var\(--hs-weight-bv-bg\)/);
  assert.match(css, /\.isp7s-thd-cards\[data-vertical="true"\]/);
});
