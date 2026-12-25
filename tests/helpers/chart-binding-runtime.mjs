import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { tsModuleRuntime } from "./ts-module-runtime.mjs";
import { loadUiDeclarations } from "./load-ui-declarations.mjs";

// Execute selected real card state/effects/callbacks from its production AST.
// Only React scheduling and loader promises are controlled; no replacement
// algorithm or ideal request guard is reimplemented by this harness.
export function chartBindingRuntime(kind) {
  const url = new URL("../../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const mtwv = kind === "mtwv", owner = source.statements.find(n => ts.isFunctionDeclaration(n)
    && n.name?.text === (mtwv ? "MtwvCard" : "MainTargetThresholdCard"));
  assert.ok(owner);
  const names = new Set(["[editableRows, setEditableRows]", "[editableMidCurve, setEditableMidCurve]",
    "[editableB2dCurve, setEditableB2dCurve]", "[editableB2dCorrCurve, setEditableB2dCorrCurve]",
    "[bindingPanel, setBindingPanel]", "[bvBindingPaths, setBvBindingPaths]", "[midBindingPaths, setMidBindingPaths]",
    "[bindingLoading, setBindingLoading]", "[bindingMessage, setBindingMessage]", "sourceDraftTextRef",
    "bindingOrigin", "bindingRequestState", "closeBindingPanel", "closeBindings", "applyBvBindings", "applyMidBindings",
    "updateThresholdCell", "[editableSource, setEditableSource]", "[bindingOpen, setBindingOpen]",
    "[bindingPath, setBindingPath]", "applyBindings", "updateWeightCell"]);
  const selected = owner.body.statements.filter(n => {
    if (ts.isVariableStatement(n)) return n.declarationList.declarations.some(d => names.has(d.name.getText(source)));
    if (ts.isExpressionStatement(n)) {
      const text = n.getText(source);
      return text.startsWith("bindingRequestState.current.origin =") || (text.startsWith("useEffect(")
        && [/setEditableRows\(rows\)/, /setEditableMidCurve\(midCurve\)/, /setEditableB2dCurve\(b2dCurve\)/,
          /setEditableB2dCorrCurve\(b2dCorrCurve\)/, /setEditableSource\(source\)/,
          /sourceDraftTextRef.current = sourceDraftText/, /bindingRequestState/].some(pattern => pattern.test(text)));
    }
    return false;
  });
  let close;
  const visit = n => { if (ts.isJsxAttribute(n) && n.name.getText(source) === "onClose") close ??= n.initializer.expression.getText(source); ts.forEachChild(n, visit); };
  visit(owner); assert.ok(close);
  let cursor = 0, dirty = true, props, output, mounted = true;
  const slots = [], changes = [], pending = [];
  const slot = init => slots[cursor++] ??= init();
  const same = (a, b) => a?.length === b?.length && b.every((v, i) => Object.is(v, a[i]));
  const react = {
    useState(initial) { const s = slot(() => ({ value: typeof initial === "function" ? initial() : initial }));
      return [s.value, value => { const next = typeof value === "function" ? value(s.value) : value;
        changes.push({ afterUnmount: !mounted }); if (!Object.is(next, s.value)) { s.value = next; dirty = true; } }]; },
    useRef(value) { return slot(() => ({ current: value })); },
    useMemo(fn, deps) { const s = slot(() => ({})); if (!same(s.deps, deps)) { s.value = fn(); s.deps = deps; } return s.value; },
    useEffect(fn, deps) { const s = slot(() => ({})); if (!same(s.deps, deps)) { s.deps = deps; s.pending = fn; } },
  };
  const load = tsModuleRuntime(), fields = load("src/views/mtk/isp6s/ImagePane/chartSourceFields.ts");
  const helpers = loadUiDeclarations("../../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx",
    ["replaceThresholdCellInSourceText", "updateThresholdRowsCell", "replaceMtwvCellInSourceText", "updateMtwvRowsCell"], { SOURCE_NUMBER_RE: fields.SOURCE_NUMBER_RE });
  const loader = name => (...args) => new Promise((resolve, reject) => pending.push({ name, args, resolve, reject }));
  const globals = { ...react, ...helpers, ...load("src/views/mtk/isp6s/ImagePane/sourceProjection.ts"),
    isSourceNumberText: fields.isSourceNumberText,
    MAIN_TARGET_THRESHOLD_PATHS: ["bv", "base", "exp"], MID_CURVE_PATHS: { x1: "mx1", y1: "my1", x2: "mx2", y2: "my2" },
    B2D_CURVE_PATHS: { x: "bx", y: "by" }, B2D_CORR_CURVE_PATHS: { value: "cv", x1: "cx1", y1: "cy1", x2: "cx2", y2: "cy2" }, MTWV_WEIGHT_TABLE_PATH: "weight",
    loadMainTargetThreshold: loader("bv"), loadMainTargetMidCurve: loader("mid"), loadMainTargetB2dCurve: loader("b2d"),
    loadMainTargetB2dCorrCurve: loader("corr"), loadMtwvWeightTable: loader("mtwv"),
  };
  const code = `const { filePath, rows, midCurve, b2dCurve, b2dCorrCurve, source, sourceDraftText, onSourceDraftTextChange } = props;
${selected.map(n => n.getText(source)).join("\n")}
return { ${mtwv ? "rows: editableSource.rows, source: editableSource, path: bindingPath, apply: applyBindings, update: updateWeightCell, open: () => setBindingOpen(true)"
    : "rows: editableRows, mid: editableMidCurve, b2d: editableB2dCurve, corr: editableB2dCorrCurve, bvPaths: bvBindingPaths, midPaths: midBindingPaths, applyBv: applyBvBindings, applyMid: applyMidBindings, apply: " + (kind === "mid" ? "applyMidBindings" : "applyBvBindings") + ", update: updateThresholdCell, open: () => setBindingPanel('" + kind + "')"}, loading: bindingLoading, message: bindingMessage, close: ${close} };`;
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const renderFn = new Function("props", ...Object.keys(globals), js);
  function render(next = props) {
    props = next; let turns = 0;
    do {
      dirty = false; cursor = 0; output = renderFn(props, ...Object.values(globals));
      for (const s of slots) if (s.pending) { const fn = s.pending; delete s.pending; s.cleanup?.(); s.cleanup = fn(); }
      assert.ok(++turns < 20, "local state/effect scheduling settles");
    } while (dirty);
    return output;
  }
  return { render, pending, changes, get output() { return output; }, unmount() { mounted = false; slots.forEach(s => s.cleanup?.()); } };
}
