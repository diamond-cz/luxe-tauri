import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const root = new URL("../../", import.meta.url);
const chart = "src/views/mtk/isp6s/ImagePane/chart/";
const baseline = JSON.parse(readFileSync(new URL("tests/fixtures/chart-shared-declarations.json", root), "utf8"));
const nameOf = node => node.name?.text ?? (ts.isVariableStatement(node) ? node.declarationList.declarations[0].name.text : null);

test("all 64 NS card/shared declarations match the migration or reviewed implementation and have one owner", () => {
  assert.equal(baseline.base, "69f03bd");
  const found = new Set();
  for (const file of new Set(Object.values(baseline.declarations).map(item => item.owner))) {
    const source = ts.createSourceFile(file, readFileSync(new URL(file, root), "utf8"), ts.ScriptTarget.Latest, true);
    for (const node of source.statements) {
      const name = nameOf(node); if (!name) continue;
      assert.ok(!found.has(name), `duplicate declaration ${name}`); found.add(name);
      const expected = baseline.declarations[name]; assert.ok(expected, `unreviewed declaration ${name}`);
      assert.equal(file, expected.owner, name);
      const runtime = ts.transpileModule(node.getText(source), { compilerOptions: {
        target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, removeComments: true,
      } }).outputText.replaceAll("\r\n", "\n");
      const expectedHash = expected.reviewedSha256 ?? expected.sha256;
      if (expected.reviewedSha256) assert.ok(expected.review?.trim(), `${file}#${name}: record the reason for the reviewed change`);
      assert.equal(createHash("sha256").update(runtime).digest("hex"), expectedHash, `${file}#${name}: emitted implementation changed`);
    }
  }
  assert.equal(found.size, 64);
  assert.deepEqual([...found].sort(), Object.keys(baseline.declarations).sort());
});

/** Narrow hook/DOM measurement adapter; complete shared modules and callbacks execute unchanged. */
function renderer(extra = {}, globals = {}) {
  const slots = [], effects = []; let index = 0, dirty = false, commits = 0;
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = initial;
      return [slots[at], update => { const next = typeof update === "function" ? update(slots[at]) : update;
        if (!Object.is(next, slots[at])) { slots[at] = next; dirty = true; commits++; } }]; },
    useRef(initial) { return slots[index++] ??= { current: initial }; },
    useLayoutEffect(fn, deps) { const at = index++, old = effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) {
        old?.cleanup?.(); effects[at] = { deps, pending: fn };
      } },
  };
  const jsx = (type, props) => { if (props.ref && extra.element) props.ref.current = extra.element; return { type, props }; };
  const load = tsModuleRuntime({ react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "@fluentui/react-icons": { Save24Regular: "save-icon" } }, globals);
  return { load, get commits() { return commits; },
    render(component, props) {
      for (let i = 0; i < 10; i++) {
        index = 0; dirty = false; const tree = component(props);
        for (const effect of effects) if (effect?.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); }
        if (!dirty) return tree;
      }
      throw Error("shared chart did not settle");
    },
    dispose() { for (const effect of effects) effect?.cleanup?.(); },
  };
}
const tick = () => new Promise(resolve => setImmediate(resolve));
function descendants(root, match) {
  const found = [];
  const visit = node => { if (!node || typeof node !== "object") return;
    if (match(node)) found.push(node);
    [node.props?.children].flat(Infinity).forEach(visit);
  };
  visit(root); return found;
}

test("shared table save button preserves clean/dirty guards, pending disable, original failure and explicit retry", async () => {
  const h = renderer();
  const { FaceTableSaveButton: Button } = h.load(chart + "SourceTableSaveButton.tsx");
  assert.equal(h.render(Button, { dirty: false, hideWhenClean: true }), null);
  assert.equal(h.render(Button, { dirty: false }).props.disabled, true);
  let reject, resolve, saves = 0;
  let promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  const props = { dirty: true, onSave: () => { saves++; return promise; } };
  let button = h.render(Button, props);
  assert.equal(button.props["data-source-input-barrier"], true);
  button.props.onClick(); button = h.render(Button, props);
  assert.equal(saves, 1); assert.equal(button.props.disabled, true);
  reject(new Error("retained recovery: TEMP/source.bak")); await tick();
  button = h.render(Button, props);
  assert.equal(button.props.disabled, false); assert.equal(button.props.title, "retained recovery: TEMP/source.bak");
  promise = new Promise(yes => { resolve = yes; });
  button.props.onClick(); resolve(); await tick();
  assert.equal(saves, 2); assert.equal(h.render(Button, props).props.title, "保存表格修改");
  h.dispose();
});

test("shared probability curve keeps measured SVG dimensions, change-only updates and ResizeObserver cleanup", () => {
  const element = { clientWidth: 500, clientHeight: 280, getBoundingClientRect: () => ({ left: 100, top: 0 }) };
  const alignment = { current: { lastElementChild: { querySelectorAll: () => [], getBoundingClientRect: () => ({ right: 90, bottom: 200 }) } } };
  const observers = [];
  class Observer {
    constructor(callback) { this.callback = callback; this.observed = []; this.disconnected = false; observers.push(this); }
    observe(target) { this.observed.push(target); }
    disconnect() { this.disconnected = true; }
  }
  const h = renderer({ element }, { ResizeObserver: Observer });
  const { NsProbabilityCurveChart: Curve } = h.load(chart + "ProbabilityCurveChart.tsx");
  const props = { title: "BV Prob", xAxisLabel: "BV", currentLabel: "BV", currentValue: 25, curveId: "bv",
    curve: { x0: 0, x1: 100, y0: 0, y1: 1024, fields: {} }, editable: false,
    editorRowLabels: ["bv", "prob"], sourceFields: [], showEditor: false, fitContainer: true, axisAlignmentRef: alignment };
  try {
    let tree = h.render(Curve, props);
    assert.equal(descendants(tree, node => node.type === "svg")[0].props.viewBox, "0 0 500 280");
    assert.equal(observers.length, 1); assert.deepEqual(observers[0].observed, [element, alignment.current]);
    const commits = h.commits; observers[0].callback(); assert.equal(h.commits, commits, "same measurement does not publish new state");
    element.clientWidth = 550; observers[0].callback(); tree = h.render(Curve, props);
    assert.equal(descendants(tree, node => node.type === "svg")[0].props.viewBox, "0 0 550 280");
    assert.equal(observers.length, 1, "ordinary measurements do not reinstall the observer");
  } finally { h.dispose(); }
  assert.equal(observers[0].disconnected, true);
});
