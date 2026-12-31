import test from "node:test";
import assert from "node:assert/strict";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const modelPath = "src/features/mtk/isp7s/ae/caeStatistics.ts";
const hookPath = "src/views/mtk/isp7s/ImagePane/useCaeStatistics.ts";
const { appendCaeSample, emptyCaePoints, caeHeatmap, caeScatter, caeScatterPick, CAE_PLOT_WIDTH, CAE_PLOT_HEIGHT } = tsModuleRuntime()(modelPath);
const row = (id, bv = "12", axis = "80") => ({ AE_TAG_AEDB_ID: id, AE_TAG_FACE_20_REAL_BV_X1000: bv,
  AE_TAG_DRV6_B2D: axis, AE_TAG_DRV6_B2M: "35", AE_TAG_DRV6_M2D: "60" });
const tick = () => new Promise(resolve => setImmediate(resolve));

test("only exact same AEDB samples feed both CAE statistics; zero is a valid ID", () => {
  const points = emptyCaePoints();
  [row("0"), row("000", "18", "50"), row("1"), row("0junk"), row(), row("0", "bad"), row("0", "12", "bad")]
    .forEach((image, i) => appendCaeSample(points, 0, `image${i}.toml`, image));
  assert.deepEqual(points.b2d, [[12, 80, "image0.toml"], [18, 50, "image1.toml"]]);
  assert.deepEqual(points.b2m.map(point => point[2]), ["image0.toml", "image1.toml", "image6.toml"]);
  assert.deepEqual(points.m2d.map(point => point[2]), ["image0.toml", "image1.toml", "image6.toml"]);
  const table = { bv: [20, 10], b2d: [0, 100] };
  const heat = caeHeatmap(points.b2d, table);
  assert.deepEqual([...heat.counts], [2, 2, 2, 2], "both off-knot images hit all four interpolation corners");
  assert.deepEqual(heat.pathsAt(1, 0), ["image0.toml", "image1.toml"]);
  assert.deepEqual([...caeHeatmap([[20, 100, "exact"], [-40, 200, "outside"]], table).counts], [0, 1, 0, 1]);
  assert.equal(caeHeatmap(points.b2d, { bv: [0, 0], b2d: [100] }), null);
  const scatter = caeScatter([...points.b2d, [12, 80, "overlap"]], table).buckets;
  const fallback = caeScatter(points.b2d, { bv: [0, 0], b2d: [0, 0] });
  assert.deepEqual(fallback.bvRange, [12, 18]);
  assert.deepEqual(fallback.axisRange, [50, 80]);
  assert.equal(scatter.length, 2);
  const [first] = scatter;
  assert.deepEqual(caeScatterPick(scatter, first.x / 200, first.y / 80, 600, 132).samples.map(point => point[2]), ["image0.toml", "overlap"]);
  assert.equal(caeScatterPick(scatter, 0, 0, 600, 132), undefined);
  assert.equal(caeScatter([], table), null);
});

test("scatter buckets retain exact cell centers and interpolated positions on uneven and descending axes", () => {
  const table = { bv: [2000, 500, -100], b2d: [-500, 0, 200, 2500, 4000, 5000, 8000] };
  const { buckets: [center, between, edge] } = caeScatter([[500, -500, "center"], [1250, 1350, "between"],
    [1250, 1350, "overlap"], [-1000, 10000, "edge"]], table);
  assert.equal(center.x / CAE_PLOT_WIDTH, 0.5 / 7);
  assert.equal(center.y / CAE_PLOT_HEIGHT, 0.5);
  assert.equal(between.x / CAE_PLOT_WIDTH, 3 / 7);
  assert.equal(between.y / CAE_PLOT_HEIGHT, 1 / 3);
  assert.deepEqual(between.samples.map(point => point[2]), ["between", "overlap"]);
  assert.equal(edge.x / CAE_PLOT_WIDTH, 6.5 / 7);
  assert.equal(edge.y / CAE_PLOT_HEIGHT, 2.5 / 3);
});

test("scatter hover, spatial keys and overlap cycling use the rendered positions and shared selection", () => {
  let focus = null, cursor = 0;
  const slots = [];
  const { CaeScatter } = tsModuleRuntime({ react: {
    useState: () => [focus, value => { focus = typeof value === "function" ? value(focus) : value; }],
    useMemo(fn, deps) {
      const index = cursor++;
      const previous = slots[index];
      if (previous && deps.every((dep, index) => Object.is(dep, previous.deps[index]))) return previous.value;
      const value = fn();
      slots[index] = { deps, value };
      return value;
    },
  }, "react-i18next": { useTranslation: () => ({ t: key => key }) } })("src/views/mtk/isp7s/ImagePane/CaeScatter.tsx");
  const table = { bv: [0, 10], b2d: [0, 10] };
  const points = [[0, 0, "base"], [10, 0, "below"], [0, 10, "right"], [0, 10, "overlap"]];
  const selectedPaths = ["below"];
  const selections = [];
  const onSelectImages = (...args) => selections.push(args);
  const render = (currentImagePath = "base", samples = points) => {
    cursor = 0;
    return CaeScatter({ points: samples, axis: "M2D", label: "Face THD", table, currentImagePath, selectedPaths, onSelectImages }).props.children;
  };
  const scroller = { scrollLeft: 0, getBoundingClientRect: () => ({ left: 20, right: 240 }) };
  const currentTarget = { closest: () => scroller,
    getBoundingClientRect: () => ({ left: 20 - scroller.scrollLeft, top: 10, right: 420 - scroller.scrollLeft, width: 400, height: 200 }) };
  const key = (plot, key) => plot.props.onKeyDown({ key, currentTarget, ctrlKey: false, metaKey: false, preventDefault() {}, stopPropagation() {} });
  const textContent = node => Array.isArray(node) ? node.map(textContent).join("")
    : typeof node === "string" || typeof node === "number" ? String(node) : node?.props ? textContent(node.props.children) : "";
  const readout = detail => {
    const [coordinates, file] = detail.props.children.props.children;
    return { coordinates: coordinates.props.children.map(textContent), file: file.props.children, fileClass: file.props.className };
  };
  const plotPaths = plot => {
    const visit = node => Array.isArray(node) ? node.flatMap(visit)
      : node?.type === "path" ? [node.props.className] : node?.props ? visit(node.props.children) : [];
    return visit(plot);
  };
  let [, plot, detail] = render();
  assert.equal(detail.props.children, undefined);
  assert.match(plot.props["aria-label"], /^Face THD/);
  key(plot, "ArrowRight");
  [, plot, detail] = render();
  assert.equal(readout(detail).file, "base");
  key(plot, "ArrowRight");
  [, plot, detail] = render();
  assert.deepEqual(readout(detail), { coordinates: ["BV 0", "M2D 10", "1/2"], file: "right", fileClass: "isp7s-cae-scatter-filename" });
  assert.ok(plotPaths(plot).includes("isp7s-cae-scatter-guides"));
  assert.equal(scroller.scrollLeft, 92, "keyboard focus horizontally reveals an off-screen point");
  assert.equal(detail.props.style["--isp7s-cae-visible-start"], "92px");
  assert.equal(detail.props.style["--isp7s-cae-visible-end"], "312px");
  key(plot, "Enter");
  [, plot, detail] = render("right");
  const pointer = { clientX: 228, clientY: 60, currentTarget, metaKey: true, stopPropagation() {} };
  plot.props.onClick(pointer);
  assert.deepEqual(selections, [
    [["right"], { toggle: false, focusPath: "right" }],
    [["overlap"], { toggle: true, focusPath: "overlap" }],
  ]);
  [, plot, detail] = render("overlap");
  assert.deepEqual(readout(detail).coordinates, ["BV 0", "M2D 10", "2/2"]);
  assert.equal(readout(detail).file, "overlap");
  key(plot, "Escape");
  [, plot, detail] = render();
  assert.equal(detail.props.children, undefined);
  plot.props.onPointerMove({ ...pointer, clientX: 28, clientY: 160 });
  [, plot, detail] = render();
  assert.deepEqual(readout(detail), { coordinates: ["BV 10", "M2D 0", ""], file: "below", fileClass: "sr-only" });
  assert.ok(plotPaths(plot).includes("isp7s-cae-scatter-focus-ring"));
  assert.ok(!plotPaths(plot).includes("isp7s-cae-scatter-guides"));
  assert.equal(render("base", [[10, 10, "new cohort"]])[2].props.children, undefined);
  plot.props.onPointerLeave();
  assert.equal(render()[2].props.children, undefined);
});

test("table memo ignores unchanged interpolation indices and only rebuilds counts when cohort or axes change", () => {
  let aggregation = 0, lastDeps, lastResult;
  const load = tsModuleRuntime({ react: {
    useMemo(fn, deps) {
      if (!lastDeps || deps.some((value, index) => !Object.is(value, lastDeps[index]))) {
        lastDeps = deps;
        lastResult = fn();
      }
      return lastResult;
    },
  }, "@/locales/i18n": { i18n: { t: key => key } },
  "@/features/mtk/isp7s/ae/caeStatistics": { caeHeatmap(...args) { aggregation++; return caeHeatmap(...args); } } });
  const { MemoThdTable } = load("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx");
  const props = { columns: [0, 100], rows: [0, 100], values: [[5, 6], [7, 8]], activeRows: [0], activeColumns: [0],
    rowLabel: "BV", columnLabel: "M2D", showHitCounts: true, heatmapPoints: [[10, 20, "image"]], onSelectImages() {} };
  assert.equal(MemoThdTable.compare(props, { ...props, activeRows: [0] }), true);
  assert.equal(MemoThdTable.compare(props, { ...props, activeRows: [1] }), false);
  assert.equal(MemoThdTable.compare(props, { ...props, onSelectImages() {} }), false, "cannot retain old selection authority");
  MemoThdTable.type(props);
  MemoThdTable.type({ ...props, activeRows: [1] });
  MemoThdTable.type({ ...props, showHitCounts: false });
  assert.equal(aggregation, 1, "highlight and count/value mode do not re-bin samples");
  MemoThdTable.type({ ...props, rows: [0, 200] });
  assert.equal(aggregation, 2);
});

function renderer() {
  let cursor = 0;
  const calls = [], slots = [];
  const slot = () => slots[cursor++] ??= {};
  const same = (a, b) => a?.length === b.length && b.every((v, i) => Object.is(v, a[i]));
  const load = tsModuleRuntime({ react: {
    useRef(current) { const item = slot(); return item.ref ??= { current }; },
    useMemo(fn, deps) { const item = slot(); if (!same(item.deps, deps)) { item.deps = deps; item.value = fn(); } return item.value; },
    useEffect(fn, deps) { const item = slot(); if (!same(item.deps, deps)) { item.deps = deps; item.pending = fn; } },
    useState(initial) { const item = slot(); if (!("value" in item)) item.value = initial; return [item.value, value => { item.value = value; }]; },
  }, "@/ipc/imageScan": { loadImageTomlFieldsBatchShared: (paths, keys, context) =>
    new Promise((resolve, reject) => calls.push({ paths, keys, context, resolve, reject })) } });
  const { useCaeStatistics } = load(hookPath);
  return { calls, render(...args) {
    cursor = 0; const state = useCaeStatistics(...args);
    for (const item of slots) if (item.pending) { item.cleanup?.(); item.cleanup = item.pending(); delete item.pending; }
    return state;
  }, dispose() { for (const item of slots) item.cleanup?.(); } };
}

test("statistics use one cohort per dataset/revision, deduplicate paths and discard a late batch", async () => {
  const h = renderer();
  const entries = [...Array.from({ length: 513 }, (_, i) => ({ toml_path: `path${i}` })), { toml_path: "path0" }];
  try {
    h.render(entries, 1, 1, false);
    h.render(entries, 1, null, true);
    assert.equal(h.calls.length, 0);
    assert.equal(h.render(entries, 1, 1, true).loading, true);
    assert.equal(h.calls[0].paths.length, 512);
    assert.equal(h.render(entries, 2, 2, true).points, null);
    assert.equal(h.calls.length, 2);
    h.calls[0].resolve({ path0: row("1") }); await tick();
    assert.equal(h.calls.length, 2, "an obsolete request cannot start its remaining batch");
    h.calls[1].resolve({ path0: row("2", "20"), path1: row("1"), path2: row("2", "30") }); await tick();
    assert.deepEqual(h.calls[2].paths, ["path512"]);
    h.calls[2].resolve({ path512: row("2", "40") }); await tick();
    assert.deepEqual(h.render(entries, 2, 2, true).points.b2d, [[20, 80, "path0"], [30, 80, "path2"], [40, 80, "path512"]]);
    const cached = h.render(entries, 2, 2, true).points;
    assert.equal(h.render(entries, 2, null, true, 2, "path1").points, null, "pending image from another cohort cannot use retained results");
    assert.equal(h.render(entries, 2, null, true, 2, "path2").points, cached, "verified member keeps exactly the same points during EXIF loading");
    assert.equal(h.render(entries, 2, 2, true).points.b2d.length, 3);
    assert.equal(h.calls.length, 3, "selecting another point in the same cohort does not reload the current directory");
    assert.equal(h.render(entries, 2, 0, true).points, null, "old cohort is hidden before the next read resolves");
  } finally { h.dispose(); }
});
