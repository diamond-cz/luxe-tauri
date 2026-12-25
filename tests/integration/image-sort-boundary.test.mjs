import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
import { loadUiDeclarations } from "../helpers/load-ui-declarations.mjs";

const pane = "src/views/mtk/isp6s/TablePane/";
const feature = "src/features/mtk/isp6s/imageTable/";
const file = new URL("../../" + pane + "TablePane.tsx", import.meta.url);
const text = readFileSync(file, "utf8");
const ast = ts.createSourceFile("TablePane.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const owner = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "ImageTab");
const load = tsModuleRuntime();
// Resolve the real page import declarations, never substitute business functions.
const imported = {};
for (const statement of ast.statements.filter(ts.isImportDeclaration)) {
  const id = statement.moduleSpecifier.text;
  if (!["columnExpressions", "sortRules", "sortLoader"].some(name => id.endsWith("/" + name))) continue;
  const module = load("src/" + id.slice(2) + ".ts");
  for (const binding of statement.importClause.namedBindings.elements.filter(binding => !binding.isTypeOnly)) imported[binding.name.text] = module[binding.propertyName?.text ?? binding.name.text];
}
const variable = name => {
  let result;
  const visit = node => { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) result = node.initializer; ts.forEachChild(node, visit); };
  visit(owner); assert.ok(result, name); return result;
};
let effect, initializer, heatmapEffect;
const visit = node => {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0].getText(ast).includes("const firstPath = selectedHeatmapPaths[0]")) heatmapEffect = node;
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0].getText(ast).includes("const loader = sortLoaderRef.current!")) effect = node;
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "createImageTableSortLoader") initializer = node;
  ts.forEachChild(node, visit);
};
visit(owner); assert.ok(effect); assert.ok(initializer); assert.ok(heatmapEffect);
const evaluate = (expression, globals) => {
  const code = ts.transpileModule(`return (${expression.getText(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(globals), code)(...Object.values(globals));
};
const { tomlLookup } = loadUiDeclarations("../../" + pane + "TablePane.tsx", ["tomlLookup"], {});
const { shouldShowImageTableRow } = load(pane + "imageTableClassification.ts");
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const entries = count => Array.from({ length: count }, (_, i) => ({ name: `${i}.jpg`, jpg_path: `TEMP/public/${i}.jpg`, toml_path: `TEMP/public/${i}.toml` }));

// Scoped UI adapter: execute the actual page loader initializer, useEffect body
// AND dependencies, and sortedRows useMemo callback/gate; no copied schedule/gate.
// This does not mount the full page or claim React DOM/StrictMode coverage.
function harness() {
  const calls = []; let active = 0, peak = 0, snapshot = null, loading = false, props, context, cleanup, deps;
  const readBatch = (paths, keys, identity) => {
    peak = Math.max(peak, ++active);
    return new Promise((resolve, reject) => calls.push({ paths, keys, identity,
      resolve(row) { active--; resolve(Object.fromEntries(paths.map((path, index) => [path, typeof row === "function" ? row(path, index) : row]))); },
      reject(error) { active--; reject(error); },
    }));
  };
  const ref = { current: evaluate(initializer, { ...imported, loadImageTomlFieldsBatchShared: readBatch }) };
  const globals = () => ({ ...imported, tomlLookup, shouldShowImageTableRow,
    entries: props.entries, imageDataRevision: props.revision, imageMetadataContext: context,
    sortState: props.source === null ? null : { column: "extra:public", key: props.source, direction: props.direction ?? "asc" },
    sortKey: props.source, sortValues: snapshot, sortLoaderRef: ref,
    canFilterKinds: Boolean(props.classifiedKinds), classifiedKinds: props.classifiedKinds ?? null, activeKindFilter: props.filter ?? "all",
    setSortValues(value) { snapshot = value; }, setSortLoading(value) { loading = value; },
  });
  const rows = () => evaluate(variable("sortedRows").arguments[0], globals())();
  return { calls, get peak() { return peak; }, get active() { return active; }, get snapshot() { return snapshot; }, get loading() { return loading; }, rows,
    render(next) {
      if (!context || context.entries !== next.entries || context.revision !== next.revision) context = { entries: next.entries, revision: next.revision };
      props = next;
      const beforeEffects = rows();
      const newDeps = evaluate(effect.arguments[1], globals());
      if (!deps || newDeps.some((value, i) => !Object.is(value, deps[i]))) {
        cleanup?.(); deps = newDeps; cleanup = evaluate(effect.arguments[0], globals())();
      }
      return beforeEffects;
    },
    unmount() { cleanup?.(); cleanup = undefined; },
  };
}

test("rules stay runtime-independent, loader imports only rules/types, page directly injects feature loader", () => {
  const rules = readFileSync(new URL("../../" + feature + "sortRules.ts", import.meta.url), "utf8");
  assert.equal(ts.createSourceFile("rules.ts", rules, ts.ScriptTarget.Latest, true).statements.filter(ts.isImportDeclaration).length, 0);
  const loader = ts.createSourceFile("loader.ts", readFileSync(new URL("../../" + feature + "sortLoader.ts", import.meta.url), "utf8"), ts.ScriptTarget.Latest, true);
  for (const declaration of loader.statements.filter(ts.isImportDeclaration)) assert.ok(declaration.importClause?.isTypeOnly || declaration.moduleSpecifier.text === "./sortRules");
  assert.equal(imported.createImageTableSortLoader, load(feature + "sortLoader.ts").createImageTableSortLoader);
  assert.equal(imported.sortImageRows, load(feature + "sortRules.ts").sortImageRows);
  assert.equal(load(pane + "imageTableSort.ts").createImageTableSortLoader, imported.createImageTableSortLoader);
  assert.equal(load(pane + "imageTableSort.ts").sortImageRows, imported.sortImageRows);
});

test("real page dependencies reuse scalars on direction/filter changes and preserve source index i", async () => {
  const h = harness(), source = entries(5), props = { entries: source, revision: 1, source: "=A+B", direction: "asc" };
  try {
    assert.deepEqual(h.render(props).map(row => row.i), [0, 1, 2, 3, 4]); assert.equal(h.loading, true);
    assert.deepEqual(h.calls[0].keys, ["A", "B"]);
    h.calls[0].resolve((_, i) => ({ A: ["8", "2", "-", "2", "0"][i], B: "0" })); await tick();
    assert.equal(h.snapshot.values.byteLength, 40); assert.equal(h.loading, false);
    assert.deepEqual(h.rows().map(row => row.i), [4, 1, 3, 0, 2]);
    const snapshot = h.snapshot;
    assert.deepEqual(h.render({ ...props, direction: "desc" }).map(row => row.i), [0, 1, 3, 4, 2]);
    assert.equal(h.snapshot, snapshot); assert.equal(h.calls.length, 1);
    const classifiedKinds = Object.fromEntries(source.map((entry, i) => [entry.toml_path, i % 2 ? "portrait" : "scene"]));
    const filtered = h.render({ ...props, direction: "desc", classifiedKinds, filter: "scene" });
    assert.deepEqual(filtered.map(row => row.i), [0, 4, 2]); assert.equal(filtered[1].e, source[4]); assert.equal(h.calls.length, 1);
  } finally { h.unmount(); }
});

test("real page display gate rejects stale dataset/revision/formula before effect cleanup", async () => {
  for (const kind of ["dataset", "revision", "formula"]) {
    const h = harness(), original = { entries: entries(2), revision: 1, source: "A" };
    try {
      h.render(original);
      // Different rows, not all ties: stale descending scalars would reorder source indexes.
      const call = h.calls[0];
      // Controlled transport still goes through the actual production initializer.
      call.resolve((_, i) => ({ A: String(2 - i) })); await tick();
      assert.deepEqual(h.rows().map(row => row.i), [1, 0]);
      const next = { ...original, entries: kind === "dataset" ? original.entries.map(entry => ({ ...entry })) : original.entries,
        revision: kind === "revision" ? 2 : 1, source: kind === "formula" ? "=A-B" : "A" };
      assert.deepEqual(h.render(next).map(row => row.i), [0, 1], "gate executes during render, before old effect cleanup");
      assert.equal(h.snapshot, null); assert.equal(h.loading, true); assert.equal(h.calls.length, 2);
      h.calls[1].resolve({ A: "8", B: "2" }); await tick();
      assert.equal(h.snapshot.entries, next.entries); assert.equal(h.snapshot.revision, next.revision); assert.equal(h.snapshot.key, next.source);
    } finally { h.unmount(); }
  }
});

test("real page first-block replacement, latest-only, late failures, cancellation and recovery use actual loader", async () => {
  const h = harness(), props = { entries: entries(1025), revision: 1, source: "A" };
  h.render(props);
  h.render({ ...props, source: "B" });
  h.render({ ...props, revision: 2, source: "=A-B" });
  assert.equal(h.calls.length, 1); assert.equal(h.active, 1);
  h.calls[0].reject(Error("old transport")); await tick();
  assert.equal(h.calls.length, 2); assert.equal(h.loading, true); assert.equal(h.snapshot, null);
  assert.equal(h.calls[1].identity.revision, 2); assert.deepEqual(h.calls[1].keys, ["A", "B"]);
  h.calls[1].resolve({ A: "8", B: "2" }); await tick(); assert.equal(h.calls[2].paths.length, 1);
  h.calls[2].resolve({ A: "4", B: "2" }); await tick();
  assert.equal(h.snapshot.values[0], 6); assert.equal(h.snapshot.values[1024], 2); assert.equal(h.peak, 1);
  h.render({ ...props, revision: 3 }); h.calls[3].reject(Error("current failure")); await tick();
  assert.equal(h.snapshot, null); assert.equal(h.loading, false);
  h.render({ ...props, revision: 4 }); h.calls[4].resolve({ A: "7" }); await tick();
  h.unmount(); assert.equal(h.active, 1); h.calls[5].resolve({ A: "99" }); await tick();
  assert.equal(h.snapshot, null); assert.equal(h.calls.length, 6); assert.equal(h.active, 0);
});

test("real page pick/current/heatmap scroll mapping keeps source-row identity after sort and filtering", async () => {
  const h = harness(), source = entries(5), props = { entries: source, revision: 1, source: "A", direction: "asc" };
  try {
    h.render(props); h.calls[0].resolve((_, i) => ({ A: ["8", "2", "-", "2", "0"][i] })); await tick();
    const sortedRows = h.rows(), picks = [], visible = [], preserveRestoredScrollRef = { current: true };
    assert.deepEqual(sortedRows.map(row => row.i), [4, 1, 3, 0, 2]);
    const pick = owner.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "pickDisplayRow");
    const pickDisplayRow = evaluate(pick, { sortedRows, preserveRestoredScrollRef, ensureImageTableRowVisible: i => visible.push(i), onPick: i => picks.push(i) });
    pickDisplayRow(0); pickDisplayRow(3); pickDisplayRow(999);
    assert.deepEqual(picks, [4, 0]); assert.deepEqual(visible, [0, 3]); assert.equal(preserveRestoredScrollRef.current, false);
    const currentIndex = evaluate(variable("currentDisplayIndex").arguments[0], { sortedRows, current: 0 })();
    assert.equal(currentIndex, 3, "current remains source index, scrolling uses display position");
    const positionedHeatmapSelectionRef = { current: null }, selectedHeatmapPaths = [source[0].toml_path];
    const scroll = rows => evaluate(heatmapEffect.arguments[0], { sortedRows: rows, positionedHeatmapSelectionRef, selectedHeatmapPaths, ensureImageTableRowVisible: i => visible.push(i) })();
    scroll(sortedRows); assert.equal(visible.at(-1), 3); assert.equal(positionedHeatmapSelectionRef.current, selectedHeatmapPaths);
    scroll(sortedRows); assert.equal(visible.length, 3, "same selected-array identity is not repositioned repeatedly");
    const freshEntries = source.map(entry => ({ ...entry }));
    const freshRows = h.render({ ...props, entries: freshEntries });
    assert.ok(freshRows.every(row => row.e === freshEntries[row.i]), "stale sort never swaps selected row objects into a new dataset");
    h.unmount(); h.calls[1].resolve({ A: "99" }); await tick(); assert.equal(h.snapshot, null);
  } finally { h.unmount(); }
});

test("real page disabling sort, empty dataset and unparseable dependency source never submit extra blocks", async () => {
  const h = harness(), props = { entries: entries(1025), revision: 1, source: "A" };
  try {
    h.render(props);
    assert.deepEqual(h.render({ ...props, source: null }).map(row => row.i), props.entries.map((_, i) => i));
    assert.equal(h.loading, false); assert.equal(h.active, 1);
    h.calls[0].resolve({ A: "99" }); await tick();
    assert.equal(h.snapshot, null); assert.equal(h.calls.length, 1);
    h.render({ ...props, entries: [] }); assert.equal(h.calls.length, 1); assert.equal(h.loading, false);
    h.render({ ...props, source: "=A;" }); assert.equal(h.calls.length, 1); assert.equal(h.loading, false);
  } finally { h.unmount(); }
});
