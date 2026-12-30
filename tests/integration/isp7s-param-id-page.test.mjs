import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import { createStore } from "zustand/vanilla";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tick = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const vanilla = { create: () => initializer => { const store = createStore(initializer); return Object.assign(selector => selector(store.getState()), store); } };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function runtime(imports = {}) {
  let index = 0, changed = false;
  const slots = [], effects = [];
  const effect = fn => (setup, deps) => { const at = index++, old = effects[at];
    if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) { old?.cleanup?.(); effects[at] = { deps, setup, pending: setup, phase: fn }; } };
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { const next = typeof value === "function" ? value(slots[at]) : value; if (!Object.is(next, slots[at])) { slots[at] = next; changed = true; } }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) slots[at] = { deps, value: fn() }; return slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useLayoutEffect: effect("layout"), useEffect: effect("passive"),
  };
  return { load: tsModuleRuntime({ react, ...imports }), render(view, props, attach) {
    for (let i = 0; i < 12; i++) {
      index = 0; changed = false; const result = view(props); attach?.(result);
      for (const phase of ["layout", "passive"]) for (const item of effects) if (item?.phase === phase && item.pending) {
        const setup = item.pending; delete item.pending; item.cleanup = setup();
      }
      if (!changed) return result;
    }
    throw Error("render did not settle");
  }, dispose() { effects.forEach(item => item?.cleanup?.()); } };
}

test("root picker geometry aligns both edges with the source card in CSS pixels", () => {
  const { rootPickerNavigationWidth: width, WORKSPACE_GAP, TOOLBAR_PADDING } = tsModuleRuntime()("src/views/mtk/isp7s/workspaceLayout.ts");
  for (const toolbar of [{ left: 50, width: 1500 }, { left: 0, width: 1100 }, { left: 84.5, width: 933.25 }]) {
    for (const ratio of [0.3, 0.5, 0.76]) {
      const divider = toolbar.left + toolbar.width * ratio;
      const navigation = width(toolbar, divider);
      const pickerLeft = toolbar.left + TOOLBAR_PADDING + navigation + WORKSPACE_GAP;
      assert.equal(pickerLeft, divider + WORKSPACE_GAP / 2);
      const pickerRight = toolbar.left + toolbar.width - TOOLBAR_PADDING;
      assert.ok(pickerRight > pickerLeft);
    }
  }
  assert.equal(width({ left: 0, width: 0 }, 1), null);
  assert.equal(width({ left: 0, width: 1000 }, NaN), null);
  assert.equal(width({ left: 0, width: 1000 }, -4), null);
});

test("actual alignment hook registers the divider, observes resize, ignores equal geometry and cleans up", () => {
  const previous = globalThis.ResizeObserver, observers = [], registrations = [];
  globalThis.ResizeObserver = class { constructor(callback) { this.callback = callback; observers.push(this); } observe(root) { this.root = root; } disconnect() { this.disconnected = true; } };
  const r = runtime();
  const hook = r.load("src/views/mtk/isp7s/useRootPickerAlignment.ts").useRootPickerAlignment;
  let rect = { left: 50, width: 1400 };
  const element = { getBoundingClientRect: () => rect };
  const register = callback => registrations.push(callback);
  const render = () => r.render(({ enabled }) => hook(enabled, register), { enabled: true }, result => result.rootRef.current = element);
  try {
    render(); registrations[0](650);
    assert.equal(render().navigationWidth, 582);
    assert.equal(registrations.length, 1);
    observers[0].callback(); assert.equal(render().navigationWidth, 582);
    rect = { left: 80, width: 1100 }; observers[0].callback();
    assert.equal(render().navigationWidth, 552);
  } finally { r.dispose(); if (previous === undefined) delete globalThis.ResizeObserver; else globalThis.ResizeObserver = previous; }
  assert.equal(registrations.at(-1), null);
  assert.equal(observers[0].disconnected, true);
});

test("ParamID replaces Touch, shares image header height, and migrates the saved renamed tab", () => {
  const load = tsModuleRuntime({ zustand: vanilla, "@/services/sourceTransitions": { runSourceNavigation: async fn => { fn(); return true; } } });
  const { ISP7S_CHART_TABS } = load("src/features/mtk/isp7s/ae/chartTabs.ts");
  assert.equal(ISP7S_CHART_TABS.at(-1), "ParamID");
  assert.ok(!ISP7S_CHART_TABS.includes("Touch"));
  const store = load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore;
  store.getState().setVisual({ chart_map_tab: "Touch" });
  assert.equal(store.getState().visual.chart_map_tab, "ParamID");
  const view = load("src/views/mtk/isp7s/ImagePane/AeChartTabs.tsx").AeChartTabs;
  const tree = view();
  assert.equal(tree.props.style.height, 36);
  assert.equal(nodes(tree, n => n.props?.role === "tab" && n.props.children === "ParamID")[0].props["aria-selected"], true);
  assert.match(read("src/views/mtk/isp7s/TablePane/TablePane.tsx"), /import \{ IMAGE_TABLE_HEADER_HEIGHT \} from "\.\.\/workspaceLayout"/);
});

test("ParamID cards display exact comment labels in column one and decimal IDs in column two", () => {
  const load = tsModuleRuntime({ "react-i18next": { useTranslation: () => ({ t: (key, values) => values ? `${key}:${JSON.stringify(values)}` : key }) } });
  const page = load("src/views/mtk/isp7s/ImagePane/ParamIdPage.tsx").ParamIdPage;
  const rows = Array.from({ length: 79 }, (_, i) => ({ label: i === 1 ? "中文😀 // full comment" : `Label ${i}`, value: i * 10 + 1, line: i + 3 }));
  const table = { path: "D:/one/ae/cstruct/ae_group_Param/ae_group_ParamID.h", rows };
  let tree = page({ table });
  assert.equal(nodes(tree, n => n.type === "section").length, 2);
  const bodyRows = nodes(tree, n => n.type === "tbody").flatMap(body => [body.props.children].flat(Infinity));
  assert.equal(bodyRows.length, 79);
  for (let i = 0; i < bodyRows.length; i++) {
    const columns = [bodyRows[i].props.children].flat(Infinity);
    assert.equal(columns[0].props.children, rows[i].label);
    assert.equal(columns[1].props.children.props.children, rows[i].value);
  }
  assert.equal(nodes(tree, n => n.type === "input").length, 0, "catalogue is read-only");
  tree = page({ table: { path: "D:/two/ae/cstruct/ae_group_Param/ae_group_ParamID.h", rows: [{ label: "New root", value: 401, line: 4 }] } });
  assert.equal(nodes(tree, n => n.type === "th" && n.props.scope === "row")[0].props.children, "New root");
  assert.equal(page({ table: null }).props.role, "status");
  assert.equal(page({ table: { path: "empty", rows: [] } }).props.role, "status");
});

test("real ImagePane removes the visible dropdown label and mounts ParamID instead of the old Touch chart", () => {
  const load = tsModuleRuntime({
    "@/locales/i18n": { i18n: { t: key => key } },
    react: { useState: value => [value, () => {}], useRef: current => ({ current }), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {} },
    zustand: vanilla, "@fluentui/react-components": { Button: "Button", Select: "Select" },
    "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }), "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@tauri-apps/api/window": {}, "@/services/sourceTransitions": {},
    "@/hooks/useSourceDraft": { useSourceDraft: path => ({ chartPath: path, draft: null, dirty: false }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" }, "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "Tabs" }, "./ChartMapMode": { ChartMapMode: "Chart" }, "./ParamIdPage": { ParamIdPage: "ParamID" }, "./ToneChartMapMode": {}, "./ParamMapMode": {},
  });
  load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().patch({ chart_map_tab: "ParamID" });
  const table = { path: "D:/root/ae/cstruct/ae_group_Param/ae_group_ParamID.h", rows: [{ label: "Source comment", value: 2, line: 3 }] };
  const props = { mode: "chart_map", filePath: "", parameterHeaders: [], selectedParamId: null, onParamIdChange() {}, paramIdTable: table, schema: { Image: {} }, entries: [], tomlData: {} };
  for (const mode of ["chart_map", "param_map"]) {
    const tree = load("src/views/mtk/isp7s/ImagePane/ImagePane.tsx").ImagePane({ ...props, mode });
    assert.equal(nodes(tree, n => n.type === "ParamID")[0].props.table, table);
    assert.equal(nodes(tree, n => n.type === "Chart").length, 0);
    assert.equal(nodes(tree, n => n.type === "span" && n.props.children === "ae_group_ParamID").length, 0);
    assert.equal(nodes(tree, n => n.type === "Select")[0].props["aria-label"], "ae_group_ParamID");
  }
});

test("canonical project root is saved and restored with its own ParamID catalogue", async () => {
  const r = runtime({ zustand: vanilla,
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { fn(); return true; } },
    "@/ipc/isp7s": { scanIsp7sAeDirectory: async () => ({ directory: "D:/GL/ae", project_directory: "D:/GL", parameter_directory: "D:/GL/ae/cstruct/ae_group_Param",
      headers: [{ name: "ae_group_Param_2.h", path: "D:/GL/ae/cstruct/ae_group_Param/ae_group_Param_2.h", param_id: 2 }],
      param_id_table: { path: "D:/GL/ae/cstruct/ae_group_Param/ae_group_ParamID.h", rows: [{ label: "Current root", value: 2, line: 3 }] } }) },
  });
  const hook = r.load("src/views/mtk/isp7s/useAeParameterDirectory.ts").useAeParameterDirectory;
  try {
    await r.render(hook, true).importDirectory("D:/GL/ae"); await tick();
    const result = r.render(hook, true);
    assert.equal(result.directory, "D:/GL");
    assert.equal(r.load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().visual.ae_directory, "D:/GL");
    assert.equal(result.catalogue.param_id_table.rows[0].label, "Current root");
  } finally { r.dispose(); }
});

test("project root wording, ABL-like styles and raw ParamID parsing limits are declared", () => {
  const styles = postcss.parse(read("src/views/mtk/isp7s/isp7s.css")); const rules = new Map();
  styles.walkRules(rule => { const values = {}; rule.walkDecls(d => values[d.prop] = d.value); rules.set(rule.selector, values); });
  assert.equal(rules.get(".isp7s-import-bar").display, "grid");
  assert.equal(rules.get(".isp7s-directory-picker").width, "100%");
  assert.equal(rules.get(".isp7s-param-id-value").color, "var(--colorBrandForeground1)");
  const source = read("src/views/mtk/MtkView.tsx");
  assert.match(source, /<Isp7sSelectBar[\s\S]*?onRegisterWorkspaceDividerAlign=\{registerWorkspaceDividerAlign\}/);
  assert.match(read("src/views/mtk/isp7s/Isp7sSelectBar.tsx"), /useRootPickerAlignment\(tabIdx <= 1, onRegisterWorkspaceDividerAlign\)/);
  assert.match(read("src/views/mtk/isp7s/Isp7sAeVisual.tsx"), /paramIdTable=\{paramIdTable\}/);
  assert.match(read("src-tauri/src/config/isp7s_ae_directory.rs"), /name\.eq_ignore_ascii_case\("ae_group_ParamID\.h"\)/);
  assert.match(read("src-tauri/src/config/isp7s_param_ids.rs"), /MAX_ROWS: usize = 4096/);
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const key of ["isp7s.param_ids.missing", "isp7s.param_ids.empty", "isp7s.param_ids.section", "isp7s.param_ids.lines", "isp7s.param_ids.name"]) assert.equal(typeof strings[key], "string");
  }
  assert.equal(JSON.parse(read("src-tauri/resources/translations/zh_CN.json"))["isp7s.ae_import"], "设置项目参数根目录(支持拖拽)");
});
