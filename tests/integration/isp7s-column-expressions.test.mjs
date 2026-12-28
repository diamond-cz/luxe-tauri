import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
import { loadUiDeclarations } from "../helpers/load-ui-declarations.mjs";

const feature = "src/features/mtk/isp7s/imageTable/";
const pane = "src/views/mtk/isp7s/TablePane/";
const tick = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function nodes(root, match) {
  const found = [];
  const visit = node => { if (!node || typeof node !== "object") return;
    if (match(node)) found.push(node);
    [node.props?.children].flat(Infinity).forEach(visit);
  };
  visit(root); return found;
}

test("pure expressions have no runtime dependencies or ambient platform access; production imports feature boundaries", () => {
  const text = readFileSync(new URL("../../" + feature + "columnExpressions.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("columnExpressions.ts", text, ts.ScriptTarget.Latest, true);
  const forbidden = new Set(["localStorage", "window", "document", "fetch", "eval", "Function", "require", "process", "globalThis"]);
  const visit = node => {
    assert.ok(!ts.isImportDeclaration(node), "expression core gained a runtime/type import");
    if (ts.isIdentifier(node)) assert.ok(!forbidden.has(node.text), `ambient dependency ${node.text}`);
    if (ts.isCallExpression(node)) assert.notEqual(node.expression.kind, ts.SyntaxKind.ImportKeyword);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  for (const file of ["TablePane.tsx", "ColumnSettingsWindow.tsx"]) {
    const source = readFileSync(new URL("../../" + pane + file, import.meta.url), "utf8");
    for (const boundary of ["columnExpressions", "columnSettings", "columnStorage"]) assert.ok(source.includes(`@/features/mtk/isp7s/imageTable/${boundary}`));
    assert.ok(!source.includes('from "./imageTableCustomColumns"'));
    assert.ok(!source.includes('from "./imageTableColumnSettings"'));
  }
  const load = tsModuleRuntime();
  assert.equal(load(pane + "imageTableCustomColumns.ts").customImageColumnText, load(feature + "columnExpressions.ts").customImageColumnText);
  assert.equal(load(pane + "imageTableColumnSettings.ts").readLegacyColumnMode, load(feature + "columnStorage.ts").readLegacyColumnMode);
});

test("real TablePane renderer keeps alias/raw TOML, built-in pair and custom expression dispatch", () => {
  const load = tsModuleRuntime();
  const expressions = load(feature + "columnExpressions.ts");
  const metrics = load(pane + "imageTableMetrics.ts");
  const { imageTableColumnText } = loadUiDeclarations("../../src/views/mtk/isp7s/TablePane/TablePane.tsx", ["imageTableColumnText"], { ...expressions, ...metrics });
  const target = { normalCwr: "1024 (2048)", backCwr: "512 (1024)", cwr: "4096 (8192)", aeGain: "8 (16)", normalDelta: 1024, delta: "4096" };
  assert.equal(imageTableColumnText({ id: "custom:x", kind: "extra", key: '=list(join(A,"|",B),A)' }, { A: "8", B: "2" }, null, false), "[8|2, 8]");
  assert.equal(imageTableColumnText({ id: "custom:x", kind: "extra", key: "=A/B" }, { A: "8", B: "0" }, null, false), "-");
  assert.equal(imageTableColumnText({ id: "aeGain", kind: "aeGain", sourceOverride: true, key: expressions.AE_GAIN_PAIR_SOURCE }, {}, target, false), "8 (16)");
  assert.equal(imageTableColumnText({ id: "custom:x", kind: "extra", key: "=CWR_new-CWR_old" }, {}, target, false), "4096");
  assert.equal(imageTableColumnText({ id: "custom:x", kind: "extra", key: "=CWR_new-CWR_old" }, {}, target, true), "1024");
  assert.equal(imageTableColumnText({ id: "custom:x", kind: "extra", key: "=AEGain_new/AEGain_old" }, {}, target, false), "2");
  assert.equal(imageTableColumnText({ id: "x", kind: "extra", sourceOverride: true, key: "=A+B" }, { A: "8", B: "2" }, null, false), "10");
});

test("complete settings window uses adapter fallback, actual recognition/edit and existing stateIo save/flush migration queue", async () => {
  const previousWindow = globalThis.window, previousStorage = globalThis.localStorage;
  const slots = [], effects = []; let index = 0;
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { slots[at] = typeof value === "function" ? value(slots[at]) : value; }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn) { index++; return fn(); },
    useEffect(fn, deps) { const at = index++, old = effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) { old?.cleanup?.(); effects[at] = { deps, pending: fn }; } },
  };
  react.useLayoutEffect = react.useEffect;
  const calls = [], events = [];
  const load = tsModuleRuntime({ react,
    "@fluentui/react-components": new Proxy({}, { get: (_, key) => String(key) }),
    "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@dnd-kit/core": { useSensor() {}, useSensors() {}, DndContext: "DndContext" },
    "@dnd-kit/sortable": { SortableContext: "SortableContext" }, "@dnd-kit/utilities": {},
    "@tauri-apps/api/event": { emit: async (name, body) => events.push([name, body]), listen: async () => () => {} },
    "@tauri-apps/api/window": { getCurrentWindow: () => ({ onCloseRequested: async () => () => {}, close: async () => calls.push(["close"]) }) },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/ipc/cppParser": {}, "./ColumnEditHistoryInput": { ColumnEditHistoryInput: "ColumnEditHistoryInput" }, "./columnSettings.css": {},
    "./client": { call: async (command, payload) => { calls.push([command, payload]); return command === "load_state" ? {} : undefined; } },
  });
  try {
    globalThis.window = { location: { search: "?mode=isp7s" } };
    const legacy = new Map([
      ["luxe:isp7s:image-table-custom-columns", JSON.stringify([{ id: "x", label: "Original", source: "A", scope: "all" }])],
      ["luxe:isp7s:tone-image-table-custom-columns", JSON.stringify([{ id: "tone", label: "Tone", source: "B", scope: "all" }])],
    ]);
    globalThis.localStorage = { getItem: key => legacy.get(key) ?? null, setItem() {} };
    const { ColumnSettingsWindow } = load(pane + "ColumnSettingsWindow.tsx");
    const props = { initialSchema: { Image: { A: "A", B: "B" } } };
    const render = () => { index = 0; const tree = ColumnSettingsWindow(props);
      effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } }); return tree; };
    const row = tree => nodes(tree, node => node.props?.row?.id === "custom:x")[0].props;
    render(); await tick();
    let tree = render();
    assert.equal(row(tree).row.source, "A");
    row(tree).onEdit("source"); tree = render();
    row(tree).onDraftChange({ label: "Joined", source: 'list(join(A,"|",B),A)' }); tree = render();
    row(tree).onSave(); tree = render();
    assert.equal(row(tree).row.source, '=list(join(A,"|",B),A)');
    assert.equal(row(tree).notice.ok, true);
    row(tree).onEdit("source"); tree = render();
    row(tree).onDraftChange({ label: "Joined", source: "=sqrt(A)" }); tree = render();
    row(tree).onSave(); tree = render();
    assert.equal(row(tree).notice.ok, false);
    assert.equal(row(tree).row.source, '=list(join(A,"|",B),A)');
    row(tree).onCancel(); tree = render();
    nodes(tree, node => node.type === "Button" && node.props.children === "完成")[0].props.onClick();
    await tick();
    const saved = calls.find(([command]) => command === "save_isp7s_image_table_mode")[1];
    assert.equal(saved.mode, "isp7s");
    assert.equal(saved.value.all.custom[0].source, '=list(join(A,"|",B),A)');
    assert.equal(saved.legacyOther.all.custom[0].id, "tone");
    assert.deepEqual(calls.map(([command]) => command), ["load_state", "save_isp7s_image_table_mode", "flush_state_now", "close"]);
    assert.ok(events.some(([name]) => name === "luxe:isp7s:image-table-columns-saved"));
  } finally {
    effects.forEach(effect => effect?.cleanup?.());
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = previousStorage;
  }
});
