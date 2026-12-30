import test from "node:test";
import assert from "node:assert/strict";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const { sameNumericSourceStructure, projectParaCheckFields } = await loadPureTsModule(new URL("../../src/views/mtk/isp7s/ImagePane/paraCheckSource.ts", import.meta.url));
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function hookRuntime(ports, globals = {}) {
  let index = 0, dirty = false;
  const slots = [], effects = [];
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { const next = typeof value === "function" ? value(slots[at]) : value;
        if (!Object.is(next, slots[at])) { slots[at] = next; dirty = true; } }]; },
    useRef(value) { const at = index++; return slots[at] ??= { current: value }; },
    useMemo(fn, deps) { const at = index++, old = slots[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) slots[at] = { deps, value: fn() };
      return slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(setup, deps) { const at = index++, old = effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) effects[at] = { deps, pending: setup, cleanup: old?.cleanup }; },
  };
  react.useLayoutEffect = react.useEffect;
  const load = tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, "@fluentui/react-components": { Button: "Button" },
    "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" }, ...ports }, globals);
  return { load, render(view, props, attach) {
    for (let turn = 0; turn < 20; turn++) {
      index = 0; dirty = false; const tree = view(props); attach?.(tree);
      for (const effect of effects) if (effect?.pending) { effect.cleanup?.(); const setup = effect.pending; delete effect.pending; effect.cleanup = setup(); }
      if (!dirty) return tree;
    }
    throw Error("source sync fixture did not settle");
  }, dispose() { effects.forEach(effect => effect?.cleanup?.()); } };
}

function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

test("numeric-only sync validates the complete source shape and rebases exact UTF-8 columns without a new parser result", () => {
  const before = "// synthetic\n { /* 中文😀 */ { 21, 34 } },\n";
  const after = before.replace("21, 34", "21250818, -3.5e2");
  const row = before.split("\n")[1];
  const fields = ["21", "34"].map((value, index) => {
    const at = row.indexOf(value), start = new TextEncoder().encode(row.slice(0, at)).length;
    return { path: `[0].${index}`, value, line: 2, column_start: start, column_end: start + value.length };
  });
  assert.equal(sameNumericSourceStructure(before, after), true);
  const projected = projectParaCheckFields(before, after, fields);
  assert.deepEqual(projected.map(field => field.value), ["21250818", "-3.5e2"]);
  const bytes = new TextEncoder().encode(after.split("\n")[1]);
  for (const field of projected) assert.equal(new TextDecoder().decode(bytes.slice(field.column_start, field.column_end)), field.value);
  assert.ok(projected[1].column_start > fields[1].column_start);
  assert.equal(projectParaCheckFields(before, after, [{ ...fields[0], value: "wrong-origin" }]), null);
  const multiline = "{ // generated parameter group\n // version\n 21, // FLOW\n /* gain */\n 34\n},";
  assert.equal(sameNumericSourceStructure(multiline, multiline.replace("21,", "21250818,").replace("\n 34\n", "\n 55\n")), true,
    "one-value-per-line generated headers retain initializer context across comments and line breaks");
});

test("comments, strings, directives, dimensions/designators, expressions and structural edits cannot enter numeric fast sync", () => {
  for (const [before, after] of [
    ["{ 21, 34 },", "{ 21, 34, 55 },"], ["{ 21 },", "{{ 21 }},"], ["{ 21 },\n", "\n{ 21 },\n"],
    ["// 21\n{ 34 },", "// 22\n{ 34 },"], ['char *s = "21";\n{ 34 },', 'char *s = "22";\n{ 34 },'],
    ["#define SIZE 2\n{ 21 },", "#define SIZE 3\n{ 21 },"], ["#if 0\n{ 21 },\n#endif", "#if 1\n{ 21 },\n#endif"],
    ["#define DATA \\\n { 21 },", "#define DATA \\\n { 22 },"],
    ["int x[2] = { 21 };", "int x[3] = { 21 };"], ["{ [2] = 21 },", "{ [3] = 21 },"],
    ["{ 21 },", "{ 1fff },"], ["{ 21 },", "{ 2e309 },"],
    ["int x = 2 * 3;", "int x = 4 * 3;"], ["int x = 2\n * 3;", "int x = 4\n * 3;"], ["{ 21 },", "{  21 },"],
  ]) assert.equal(sameNumericSourceStructure(before, after), false, `${before} must reload through the parser`);
  assert.equal(sameNumericSourceStructure("int x = 21;", "int x = 34;"), true);
});

test("source-range capability refresh updates highlights without repeating an old user jump", async () => {
  const requests = [], domain = tsModuleRuntime()("src/features/source/documentSession.ts");
  const h = hookRuntime({
    "@/ipc/cppParser": { cppResolveCardSource: (path, spec) => new Promise(resolve => requests.push({ path, spec, resolve })) },
    "@tauri-apps/plugin-dialog": {},
    "../SourceCodeView": { SourceCodeView: "SourceView", sourceDraftDirty: domain.sourceDraftDirty, sourceDraftCanRestore: domain.sourceDraftCanRestore },
  });
  const view = h.load("src/views/mtk/isp7s/ImagePane/ParamMapMode.tsx").ParamMapMode;
  const override = { label: "FLOW", spec: { paths: ["[0].0"] } }, schema = {};
  const draft = { filePath: "D:/AE.h", sessionId: 7, loadVersion: 1, version: 0, text: "int x = 1;", savedText: "int x = 1;", initialText: "int x = 1;" };
  const props = { filePath: draft.filePath, resolveFilePath: "snapshot:1", sourceOverride: override, schema, draft,
    onDraftTextChange() {}, onSaveDraft() {}, onSaveDraftAs() {}, onRestoreDraft() {}, onUndoDraft() {}, onRedoDraft() {} };
  const editor = tree => nodes(tree, node => node.type === "SourceView")[0];
  try {
    h.render(view, props); requests[0].resolve({ ranges: [[1, 1]], jump_line: 1 }); await tick();
    const first = editor(h.render(view, props)), jumpKey = first.props.jumpKey;
    const updated = { ...props, resolveFilePath: "snapshot:2", draft: { ...draft, loadVersion: 2, version: 1, text: "int x = 2;" } };
    h.render(view, updated); requests[1].resolve({ ranges: [[3, 3]], jump_line: 3 }); await tick();
    const refresh = editor(h.render(view, updated));
    assert.deepEqual(refresh.props.ranges, [[3, 3]]); assert.equal(refresh.props.jumpKey, jumpKey); assert.equal(refresh.props.jumpLine, 1);
    h.render(view, { ...updated, resolveFilePath: "" }); assert.equal(requests.length, 2, "pending snapshots must not query a stale disk capability");
    const nextJump = { ...updated, sourceOverride: { ...override, details: { selection: { line: 4, value: "2", ordinal: 0 } } } };
    h.render(view, nextJump); requests[2].resolve({ ranges: [[4, 4]], jump_line: 4 }); await tick();
    const jumped = editor(h.render(view, nextJump)); assert.equal(jumped.props.jumpKey, jumpKey + 1); assert.equal(jumped.props.jumpLine, 4);
  } finally { h.dispose(); }
});

test("a same-document external reload updates the existing source textarea without focus, selection or scroll jumps", () => {
  let focused = 0, selected = 0, scrollCalls = 0;
  const scroller = { scrollTop: 0, scrollLeft: 0, clientHeight: 240, clientWidth: 600, scrollWidth: 1000,
    scrollTo(position) { scrollCalls++; if (position.top !== undefined) this.scrollTop = position.top; if (position.left !== undefined) this.scrollLeft = position.left; } };
  const textarea = { focus() { focused++; }, setSelectionRange() { selected++; } };
  const h = hookRuntime({ "@/ipc/cppParser": { cppGetFieldsByLine: async () => [] } },
    { document: { createElement: () => ({ getContext: () => null }) }, window: { clearTimeout() {} },
      ResizeObserver: class { observe() {} disconnect() {} } });
  const view = h.load("src/views/mtk/isp7s/SourceCodeView.tsx").SourceCodeView;
  const draft = { filePath: "D:/AE.h", sessionId: 7, loadVersion: 1, version: 0, text: "int x = 11;", savedText: "int x = 11;" };
  const props = { draft, ranges: [[1, 1]], jumpLine: 1, jumpKey: 1, sourceFields: [], onTextChange: () => true,
    sourceSelection: { line: 1, value: "11", ordinal: 0, columnStart: 8, columnEnd: 10 } };
  const attach = tree => {
    nodes(tree, node => node.type === "textarea")[0].ref.current = textarea;
    nodes(tree, node => String(node.props?.className).startsWith("isp7s-source-code-scroller"))[0].ref.current = scroller;
  };
  try {
    const first = h.render(view, props, attach), firstArea = nodes(first, node => node.type === "textarea")[0];
    const before = { focused, selected, scrollCalls };
    scroller.scrollTop = 180; scroller.scrollLeft = 70;
    const updated = { ...props, draft: { ...draft, version: 1, loadVersion: 2, text: "int x = 22;", savedText: "int x = 22;" } };
    const next = h.render(view, updated, attach), area = nodes(next, node => node.type === "textarea")[0];
    assert.equal(area.type, firstArea.type); assert.equal(area.key, firstArea.key); assert.equal(area.props.value, "int x = 22;");
    assert.deepEqual({ focused, selected, scrollCalls }, before); assert.equal(scroller.scrollTop, 180); assert.equal(scroller.scrollLeft, 70);
    h.render(view, { ...updated, jumpKey: 2, sourceSelection: { ...props.sourceSelection, value: "22" } }, attach);
    assert.equal(focused, before.focused + 1); assert.equal(selected, before.selected + 1);
  } finally { h.dispose(); }
});

for (const toneMode of [false, true]) test(`ISP7S ${toneMode ? "legacy Tone" : "AE"} graph identity ignores reload counters, not document identity`, () => {
  const source = { draft: { filePath: "D:/AE.h", sessionId: 7, loadVersion: 1, version: 0, text: "int x = 1;" }, chartPath: "D:/AE.h",
    resolvePath: "D:/AE.h", chartRevision: 0, displayPath: "D:/AE.h", dirty: false, tempReady: false,
    getText() {}, onPatch() {}, onTextChange() {}, onSave() {}, undoHistoryRef: { current: [] }, redoHistoryRef: { current: [] } };
  const load = tsModuleRuntime({
    "@/locales/i18n": { i18n: { t: key => key } },
    react: { useRef: current => ({ current }), useState: value => [value, () => {}], useEffect() {}, useLayoutEffect() {}, useCallback: fn => fn },
    "@/hooks/useSourceDraft": { useSourceDraft: () => source },
    "@/stores/isp7sVisualStore": { useIsp7sVisualStore: selector => selector({ visual: { chart_map_tab: "MainT", tone_chart_map_tab: "LTM" } }) },
    "@fluentui/react-components": { Button: "Button", Select: "Select" }, "@fluentui/react-icons": new Proxy({}, { get: (_, name) => String(name) }),
    "@tauri-apps/api/window": {}, "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/services/sourceTransitions": {}, "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" },
    "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "Tabs" }, "./ChartMapMode": { ChartMapMode: "Graph" },
    "./ToneChartMapMode": { ToneChartMapMode: "ToneGraph" }, "./ParamMapMode": { ParamMapMode: "Editor" },
  });
  const view = load("src/views/mtk/isp7s/ImagePane/ImagePane.tsx").ImagePane;
  const props = { toneMode, mode: "chart_map", filePath: "D:/AE.h", importRevision: 1,
    parameterHeaders: [], selectedParamId: null, schema: { Image: {} }, tomlData: {}, entries: [] };
  const graph = next => nodes(view(next), node => node.type === (toneMode ? "ToneGraph" : "Graph"))[0];
  const first = graph(props);
  source.draft = { ...source.draft, version: 1, loadVersion: 2, text: "int x = 2;" }; source.chartRevision = 1;
  assert.equal(graph(props).key, first.key, "external reload of the same document must not remount the graph");
  source.dirty = true; source.chartPath = null;
  assert.equal(graph(props).key, first.key, "a pending dirty snapshot cannot reset graph state");
  source.dirty = false; source.chartPath = "D:/AE.h"; source.draft = { ...source.draft, sessionId: 8 };
  assert.notEqual(graph(props).key, first.key);
  assert.notEqual(graph({ ...props, filePath: "D:/other.h" }).key, first.key);
});
