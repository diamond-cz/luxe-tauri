import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createStore } from "zustand/vanilla";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tick = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const vanilla = { create: () => initializer => {
  const store = createStore(initializer); return Object.assign(selector => selector(store.getState()), store);
} };
const catalogue = (root = "D:/GL", group = "ltm", ids = [401, 7, 0]) => ({ directory: `${root}/tone`, project_directory: root,
  parameter_directory: `${root}/tone/cstruct/tone_group${group}_Param`, parameter_db_path: `${root}/tone/ParameterDB_tone.db`,
  headers: ids.map(id => ({ name: `tone_group${group}_Param_${id}.h`, path: `${root}/tone/cstruct/tone_group${group}_Param/tone_group${group}_Param_${id}.h`, param_id: id })) });
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function harness(root = "D:/GL") {
  let index = 0, changed = false, enabled = true, allowed = true, mounted = true, image = { path: "D:/images/401.jpg", id: "401", revision: 1 };
  const slots = [], effects = [], pending = [];
  const memo = (fn, deps) => { const at = index++, old = slots[at];
    if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) slots[at] = { deps, value: fn() };
    return slots[at].value; };
  const effect = (setup, deps) => { const at = index++, old = effects[at];
    if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) effects[at] = { deps, setup, pending: true, cleanup: old?.cleanup }; };
  const react = {
    useRef: value => { const at = index++; return slots[at] ??= { current: value }; },
    useState: initial => { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { const next = typeof value === "function" ? value(slots[at]) : value;
        if (!Object.is(next, slots[at])) { slots[at] = next; changed = true; } }]; },
    useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps), useEffect: effect, useLayoutEffect: effect,
  };
  const load = tsModuleRuntime({ react, zustand: vanilla,
    "@/ipc/isp7s": { scanIsp7sToneDirectory: (path, group) => new Promise((resolve, reject) => pending.push({ path, group, resolve, reject })) },
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { if (!allowed) return false; fn(); return true; } },
  });
  const visual = load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore;
  visual.getState().patch({ ae_directory: root, ae_param_id: 11 });
  const directoryHook = load("src/views/mtk/isp7s/useToneParameterDirectory.ts").useToneParameterDirectory;
  const matchHook = load("src/views/mtk/isp7s/useImageAeParamMatch.ts").useImageAeParamMatch;
  const live = () => true;
  const render = (match = false) => {
    assert.ok(mounted); let result;
    for (let count = 0; count < 30; count++) {
      changed = false; index = 0;
      const directory = directoryHook(enabled);
      const matching = match ? matchHook({ headers: directory.headers, imagePath: image.path,
        data: { AE_TAG_AEDB_ID: image.id }, pending: false, revision: image.revision,
        selectedId: directory.selected?.param_id ?? null, onSelect: directory.selectParam, isImageCurrent: live }) : null;
      result = { ...directory, matching };
      const ready = effects.filter(item => item?.pending);
      ready.forEach(item => item.cleanup?.());
      ready.forEach(item => { item.pending = false; item.cleanup = item.setup(); });
      if (!changed) return result;
    }
    throw Error("hook render did not converge");
  };
  return { pending, visual, render, get enabled() { return enabled; }, set enabled(value) { enabled = value; },
    set allowed(value) { allowed = value; }, set image(value) { image = value; },
    replay() { effects.forEach(item => { if (item) item.pending = true; }); },
    dispose() { effects.forEach(item => item?.cleanup?.()); mounted = false; } };
}

test("Tone restores the shared root, opens LTM by default and matches the current image through the real AEDB hook", async () => {
  const h = harness();
  try {
    let view = h.render(true); await tick();
    assert.equal(view.tab, "LTM"); assert.equal(h.pending.length, 1); assert.equal(h.pending[0].group, "ltm");
    assert.equal(view.selected, null);
    h.pending[0].resolve(catalogue()); await tick(); h.render(true); await tick(); view = h.render(true);
    assert.equal(view.selected.param_id, 401); assert.equal(view.matching.status.kind, "matched");
    assert.equal(view.catalogue.parameter_db_path, "D:/GL/tone/ParameterDB_tone.db");
    assert.deepEqual(view.headers.map(header => header.param_id), [0, 7, 401]);
    assert.equal(h.visual.getState().visual.ae_param_id, 11, "Tone must not overwrite AE's selected ID");
    view.selectTab("TNC"); view = h.render(true); await tick();
    assert.equal(view.catalogue, null); assert.equal(view.headers.length, 0); assert.equal(h.pending[1].group, "tnc");
    h.pending[1].resolve(catalogue("D:/GL", "tnc")); await tick(); h.render(true); await tick(); view = h.render(true);
    assert.equal(view.tab, "TNC"); assert.match(view.selected.name, /^tone_grouptnc_Param_401/);
    assert.equal(view.catalogue.parameter_db_path, "D:/GL/tone/ParameterDB_tone.db");
    h.image = { path: "D:/images/0.jpg", id: "0", revision: 1 }; h.render(true); await tick(); view = h.render(true);
    assert.equal(view.selected.param_id, 0); assert.equal(view.matching.status.kind, "matched");
    h.image = { path: "D:/images/missing.jpg", id: "999", revision: 2 }; view = h.render(true);
    assert.equal(view.matching.status.kind, "unmatched");
  } finally { h.dispose(); }
});

test("fast LTM/TNC switches retain only active plus latest and cannot publish stale catalogues", async () => {
  const h = harness();
  try {
    let view = h.render(); await tick();
    view.selectTab("TNC"); view = h.render(); await tick();
    assert.equal(h.pending.length, 1);
    h.pending[0].reject(Error("stale LTM")); await tick(); assert.equal(h.pending.length, 2);
    h.pending[1].resolve(catalogue("D:/GL", "tnc", [7])); await tick(); view = h.render();
    assert.equal(view.error, null); assert.equal(view.tab, "TNC"); assert.deepEqual(view.headers.map(h => h.param_id), [7]);
    assert.equal(await view.selectParam(7), true); view = h.render(); assert.equal(view.selected.param_id, 7);
    view.selectTab("LTM"); view = h.render(); await tick();
    h.enabled = false; h.render(); h.pending[2].resolve(catalogue()); await tick();
    assert.equal(h.render().catalogue, null);
    h.enabled = true; view = h.render(); await tick(); assert.equal(view.tab, "LTM");
    assert.equal(h.pending.at(-1).group, "ltm");
  } finally { h.dispose(); }
});

test("entering Tone again restores TNC and scan failures do not retain a previous group's file", async () => {
  const h = harness();
  try {
    h.render(); await tick(); h.pending[0].resolve(catalogue()); await tick();
    h.render().selectTab("TNC"); h.render(); await tick();
    h.pending[1].reject(Error("Not found: isp7s.tone_parameter_directory_missing")); await tick();
    let view = h.render(); assert.equal(view.catalogue, null); assert.equal(view.selected, null);
    assert.equal(view.error, "isp7s.tone_parameter_directory_missing"); assert.equal(view.loading, false);
    h.enabled = false; h.render(); h.enabled = true; view = h.render(); await tick();
    assert.equal(view.tab, "TNC"); assert.equal(view.error, null); assert.equal(h.pending.at(-1).group, "tnc");
  } finally { h.dispose(); }
});

test("Tone group, manual ID and root changes honor the source input barrier and stale selection guards", async () => {
  const h = harness();
  try {
    h.render(); await tick(); h.pending[0].resolve(catalogue()); await tick();
    let view = h.render();
    h.allowed = false; view.selectTab("TNC"); assert.equal(h.render().tab, "LTM");
    assert.equal(await view.selectParam(401), false); await view.importDirectory("D:/blocked");
    assert.equal(h.pending.length, 1);
    h.allowed = true; assert.equal(await view.selectParam(7, () => false), false);
    const oldSelect = view.selectParam;
    view.selectTab("TNC"); h.render(); await tick(); assert.equal(await oldSelect(401), false);
    h.pending[1].resolve(catalogue("D:/GL", "tnc")); await tick(); view = h.render();
    const replace = view.importDirectory("D:/new"); await tick(); h.pending[2].resolve(catalogue("D:/new", "tnc")); await replace;
    view = h.render(); await tick();
    assert.equal(h.visual.getState().visual.ae_directory, "D:/new"); assert.equal(view.directory, "D:/new");
    assert.equal(view.catalogue.project_directory, "D:/new"); assert.equal(h.pending.length, 3, "accepted root must not trigger a duplicate rescan");
  } finally { h.dispose(); }
});

test("StrictMode replay and unmount reject old work, while inactive Tone performs no reads", async () => {
  const h = harness();
  h.enabled = false; h.render(); await tick(); assert.equal(h.pending.length, 0);
  h.enabled = true; h.render(); await tick(); h.replay(); h.render(); await tick();
  h.pending[0].resolve(catalogue("D:/old")); await tick();
  assert.equal(h.pending.length, 2); h.pending[1].resolve(catalogue()); await tick();
  let view = h.render(); assert.equal(view.catalogue.project_directory, "D:/GL");
  const imported = view.importDirectory("D:/late"); await tick(); h.dispose();
  h.pending[2].resolve(catalogue("D:/late")); await imported;
  assert.equal(h.visual.getState().visual.ae_directory, "D:/GL");
});

test("typed Tone IPC reuses the registered bounded scanner without extra permissions", async () => {
  const calls = [];
  const ipc = tsModuleRuntime({ "./client": { call: async (command, args) => { calls.push({ command, args }); return catalogue(); } } })("src/ipc/isp7s.ts");
  await ipc.scanIsp7sAeDirectory("D:/GL"); await ipc.scanIsp7sToneDirectory("D:/GL", "ltm"); await ipc.scanIsp7sToneDirectory("D:/GL", "tnc");
  assert.deepEqual(calls.map(call => call.args), [{ path: "D:/GL" }, { path: "D:/GL", group: "ltm" }, { path: "D:/GL", group: "tnc" }]);
  assert.ok(calls.every(call => call.command === "scan_isp7s_ae_directory"));
  const rust = read("src-tauri/src/config/isp7s_ae_directory.rs"), command = read("src-tauri/src/commands/isp7s_cmds.rs");
  assert.match(rust, /"ltm" => "tone_groupltm_Param"/); assert.match(rust, /"tnc" => "tone_grouptnc_Param"/);
  assert.match(rust, /scan_group\(path, "tone", folder, "ParameterDB_tone.db"\)/);
  assert.match(command, /group: Option<String>/); assert.match(command, /\.acquire\(\)\s*\.await/);
  assert.match(command, /Some\(group\).*scan_tone/s);
});

test("Tone source card mounts the LTM or TNC chart without changing the source editor", () => {
  const load = tsModuleRuntime({
    "@/locales/i18n": { i18n: { t: key => key } },
    react: { useRef: current => ({ current }), useState: value => [value, () => {}], useEffect() {}, useLayoutEffect() {}, useCallback: fn => fn },
    zustand: vanilla,
    "@fluentui/react-components": { Button: "Button", Select: "Select" },
    "@fluentui/react-icons": { ChartMultiple24Regular: "ChartIcon", Code24Regular: "CodeIcon", CodeBlock24Regular: "CodeBlock" },
    "react-i18next": { useTranslation: () => ({ t: (key, args) => args?.tab ? `${args.tab} pending` : key }) },
    "@tauri-apps/api/window": {}, "@/services/sourceTransitions": {},
    "@/hooks/useSourceDraft": { useSourceDraft: path => ({ chartPath: path, chartRevision: 12, resolvePath: path, draft: path ? { sessionId: 7, version: 12, text: "current", savedText: "saved" } : null, getText: () => "current", dirty: false, undoHistoryRef: { current: [] }, redoHistoryRef: { current: [] } }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" },
    "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "AE Tabs" }, "./ChartMapMode": { ChartMapMode: "AE Chart" },
    "./ToneChartMapMode": { ToneChartMapMode: "Old Tone Chart" }, "./ParamMapMode": { ParamMapMode: "Source Editor" },
  });
  const view = load("src/views/mtk/isp7s/ImagePane/ImagePane.tsx").ImagePane;
  for (const tab of ["LTM", "TNC"]) {
    const data = catalogue("D:/GL", tab.toLowerCase()), header = data.headers[0];
    const tomlData = { SW_LTM_lv: "79" };
    const props = { tonePage: true, toneGroupTab: tab, mode: "chart_map", filePath: header.path, importRevision: 3, parameterHeaders: data.headers,
      selectedParamId: 401, parameterDbPath: data.parameter_db_path, schema: { Image: {} }, entries: [], tomlData, imageDataPending: true };
    const tree = view(props);
    assert.equal(nodes(tree, n => n.type === "AE Tabs" || n.type === "AE Chart" || n.type === "Old Tone Chart").length, 0);
    const tabs = nodes(tree, n => n.type?.name === "ToneGroupTabs");
    assert.equal(tabs.length, tab === "LTM" ? 1 : 0);
    if (tabs[0]) assert.equal(tabs[0].props.selected, "LTM");
    const badges = nodes(tree, n => n.type?.name === "ParameterFileBadge");
    assert.deepEqual(badges.map(n => n.props.name), [header.name, "ParameterDB_tone.db"]);
    const chart = nodes(tree, n => n.type?.name === "ToneLtmChartMap");
    const tnc = nodes(tree, n => n.type?.name === "ToneTncChartMap");
    const status = nodes(tree, n => n.props?.role === "status");
    assert.equal(tnc.length, tab === "TNC" ? 1 : 0);
    assert.equal(status.length, 0);
    if (tab === "LTM") {
      const mounted = chart[0]?.props;
      assert.equal(mounted?.filePath, header.path);
      assert.equal(mounted.sourceFailed, false);
      assert.equal(mounted.tomlData, tomlData);
      assert.equal(mounted.imageDataPending, true);
      const { filePath, resolveFilePath, importRevision, sessionId, revision, text, savedText } = mounted.sourceEditor;
      assert.deepEqual({ filePath, resolveFilePath, importRevision, sessionId, revision, text, savedText },
        { filePath: header.path, resolveFilePath: header.path, importRevision: 3, sessionId: 7, revision: 12, text: "current", savedText: "saved" });
    } else {
      assert.equal(chart.length, 0);
    }
    const code = view({ ...props, mode: "param_map" });
    assert.equal(nodes(code, n => n.type === "Source Editor")[0].props.filePath, header.path);
    assert.equal(nodes(code, n => n.type?.name === "ToneGroupTabs")[0].props.subTabs, undefined);
    assert.equal(nodes(code, n => ["ToneLtmChartMap", "ToneTncChartMap"].includes(n.type?.name)).length, 0);
  }
});

test("TNC defaults to GTM and switches read-only panels without a source binding", () => {
  let selected;
  const load = tsModuleRuntime({
    react: { useId: () => "tnc", useState: initial => [selected ?? initial, value => { selected = value; }] },
    "@fluentui/react-components": { Tab: "Tab", TabList: "TabList" },
    "react-i18next": { useTranslation: () => ({ t: (key, args) => args?.tab ?? key }) },
  });
  const { ToneTncChartMap } = load("src/views/mtk/isp7s/ImagePane/ToneTncChartMap.tsx");
  const render = () => ToneTncChartMap({ active: selected, onSelect: value => { selected = value; } });
  const tree = render();
  const strip = nodes(tree, n => n.type?.name === "ToneGroupTabs")[0];
  const bar = strip.type(strip.props);
  const [primary, tabList] = bar.props.children.props.children;
  assert.equal(primary.props.role, "tablist");
  const buttons = nodes(primary, n => n.props?.role === "tab");
  assert.deepEqual(buttons.map(n => n.props.children), ["LTM", "TNC"]);
  assert.equal(buttons.find(n => n.props["aria-selected"]).props.children, "TNC");
  assert.equal(tabList.type, "TabList");
  const tabs = nodes(tabList, n => n.type === "Tab");
  const panels = view => nodes(view, n => n.props?.role === "tabpanel");
  assert.equal(tabList.props.selectedValue, "GTM");
  assert.deepEqual(tabs.map(n => n.props.value), ["GTM", "BCE"]);
  assert.deepEqual(panels(tree).map(n => n.props.hidden), [false, true]);
  assert.deepEqual(tabs.map(n => n.props["aria-controls"]), panels(tree).map(n => n.props.id));
  assert.deepEqual(nodes(panels(tree)[0], n => n.type === "li").map(n => n.props.children.split(".").at(-1)),
    ["gtm_scope", "gtm_generations", "gtm_purpose", "gtm_statistics"]);
  tabList.props.onTabSelect(null, { value: "BCE" });
  assert.deepEqual(panels(render()).map(n => n.props.hidden), [true, false]);
  tabList.props.onTabSelect(null, { value: "GTM" });
  assert.deepEqual(panels(render()).map(n => n.props.hidden), [false, true]);
});

test("AE comparison source jumps consume only a current request after the input barrier and survive effect replay", () => {
  const effects = [], gates = [], updates = [], modes = [];
  let acknowledged = 0;
  const request = { filePath: "D:/GL/ae/401.h", key: 1, label: "HW", spec: { paths: ["[0].0"] }, details: { selection: { line: 3, value: "2", ordinal: 0 } } };
  const load = tsModuleRuntime({ "@/locales/i18n": { i18n: { t: key => key } }, react: {
    useRef: current => ({ current }), useState: initial => [initial, value => updates.push(value)], useLayoutEffect() {},
    useCallback: fn => fn, useEffect(setup, deps) { if (deps?.[0] === request) effects.push(setup); },
  }, zustand: vanilla,
    "@fluentui/react-components": { Button: "Button", Select: "Select" },
    "@fluentui/react-icons": { ChartMultiple24Regular: "Chart", Code24Regular: "Code", CodeBlock24Regular: "CodeBlock" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@tauri-apps/api/window": {},
    "@/services/sourceTransitions": { runSourceNavigation: fn => { gates.push(fn); return Promise.resolve(true); } },
    "@/hooks/useSourceDraft": { useSourceDraft: path => ({ resolvePath: path, chartPath: path, draft: null, dirty: false }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" },
    "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "Tabs" }, "./ChartMapMode": { ChartMapMode: "Chart" },
    "./ToneChartMapMode": {}, "./ParamMapMode": {},
  });
  const view = load("src/views/mtk/isp7s/ImagePane/ImagePane.tsx").ImagePane;
  view({ mode: "chart_map", filePath: request.filePath, sourceJumpRequest: request,
    onSourceJumpHandled: () => acknowledged++, onMode: mode => modes.push(mode), parameterHeaders: [],
    selectedParamId: null, schema: { Image: {} }, entries: [], tomlData: {} });
  assert.equal(effects.length, 1);
  const cleanup = effects[0](); cleanup(); gates.shift()();
  assert.equal(acknowledged, 0); assert.equal(updates.length, 0, "cancelled first StrictMode setup cannot publish");
  const finish = effects[0](); gates.shift()();
  assert.equal(acknowledged, 1); assert.deepEqual(modes, ["param_map"]);
  assert.deepEqual(updates[0], { label: "HW", spec: request.spec, details: request.details, filePath: request.filePath });
  finish();
});

test("real workspace JSX keeps the same table, detail panel, dataset, selection and layout when only Tone source props change", () => {
  let index = 0;
  const state = [], setters = [];
  const image = { dir: "D:/images", current: 1, metadataRevision: 3, entries: [
    { name: "0.jpg", jpg_path: "D:/images/0.jpg", toml_path: "D:/images/0.toml" },
    { name: "401.jpg", jpg_path: "D:/images/401.jpg", toml_path: "D:/images/401.toml" },
  ] };
  const data = { AE_TAG_AEDB_ID: "401" };
  const load = tsModuleRuntime({
    "./isp7s.css": {}, zustand: vanilla,
    react: { useState(initial) { const at = index++; if (!(at in state)) state[at] = at === 0 ? { Image: {} } : typeof initial === "function" ? initial() : initial;
      setters[at] ??= value => { state[at] = typeof value === "function" ? value(state[at]) : value; };
      return [state[at], setters[at]]; }, useRef: current => ({ current }), useEffect() {}, useLayoutEffect() {},
      useMemo: fn => fn(), useCallback: fn => fn, memo: fn => fn, lazy: () => "ImagePane", Suspense: "Suspense" },
    "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": { PanelBottomExpand20Regular: "Expand" },
    "react-resizable-panels": { Panel: "Panel", PanelGroup: "PanelGroup" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/components/common/ResizeHandle": { ResizeHandle: "Resize" },
    "@/ipc/cppParser": {}, "@/services/imageExifService": {}, "@/services/imageSyncService": {},
    "./TablePane/TablePane": { TablePane: "TablePane" }, "./TablePane/ExifTable": { ExifTable: "ExifTable" },
    "./ImagePane/ParaCheckMode": { ParaCheckMode: "ParaCheckMode" },
    "@/hooks/useSourceDraft": { useSourceDraft: () => ({ draft: null }) },
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { fn(); return true; } },
    "./WorkspaceColumns": { WorkspaceColumns: "Columns", WorkspaceHideButton: "Hide" },
    "./usePanelCollapseTransition": { panelMotionStyle: () => ({}), usePanelCollapseTransition: () => ({ transitioning: false }) },
    "./useSelectedImageToml": { useSelectedImageToml: () => ({ data, pending: false }) },
    "./useSelectedImageParamId": { useSelectedImageParamId: () => ({ data, pending: false }) },
    "./useImageAeParamMatch": { useImageAeParamMatch: () => ({ status: { kind: "matched", id: 401 } }) },
  });
  const store = load("src/stores/mtkStore.ts").useMtkStore;
  store.getState().setImageDir("ISP7S", 0, image);
  store.getState().setImageSelection("ISP7S|0", image.entries[1].jpg_path);
  const view = load("src/views/mtk/isp7s/Isp7sAeVisual.tsx").Isp7sAeVisual;
  const aeHeaders = [{ path: "D:/GL/ae/401.h", param_id: 401 }, { path: "D:/GL/ae/0.h", param_id: 0 }];
  const render = props => { index = 0; return nodes(view({ isp: "ISP7S", tabIdx: 0, parsed: true, cppImportRevision: 1,
    aeComparisonHeaders: aeHeaders, aeComparisonRevision: 1,
    filePath: "D:/GL/ae/401.h", parameterHeaders: [], selectedParamId: 401, onWorkspaceDividerChange() {}, ...props }), n => n.type === "Columns")[0]; };
  const ae = render({});
  const aeLeft = ae.props.renderImages(() => {}), table = nodes(aeLeft, n => n.type === "TablePane")[0];
  const details = nodes(aeLeft, n => n.type?.name === "DetailsPanel")[0];
  details.props.onTabChange("bcompare");
  const tone = render({ tonePage: true, toneTab: "LTM", filePath: "D:/GL/tone/LTM_401.h" });
  const toneLeft = tone.props.renderImages(() => {}), toneTable = nodes(toneLeft, n => n.type === "TablePane")[0];
  const toneDetails = nodes(toneLeft, n => n.type?.name === "DetailsPanel")[0];
  assert.equal(ae.type, tone.type); assert.equal(ae.props.session, tone.props.session); assert.equal(ae.props.sourceSize, tone.props.sourceSize);
  assert.equal(table.type, toneTable.type); assert.equal(table.key, toneTable.key);
  assert.equal(table.props.entries, toneTable.props.entries); assert.equal(table.props.current, toneTable.props.current);
  assert.equal(table.props.toneMode, false); assert.equal(toneTable.props.toneMode, false, "do not activate legacy Tone table columns/layout");
  assert.equal(details.type, toneDetails.type); assert.equal(details.key, toneDetails.key);
  assert.equal(toneDetails.props.detailsTab, "bcompare"); assert.equal(toneDetails.props.session, details.props.session);
  assert.equal(toneDetails.props.tomlPath, details.props.tomlPath); assert.equal(toneDetails.props.tomlData, details.props.tomlData);
  assert.equal(toneDetails.props.filePath, "D:/GL/ae/401.h");
  assert.equal(toneDetails.props.cppImportRevision, details.props.cppImportRevision);
  const source = nodes(tone.props.renderSource(() => {}), n => n.type === "ImagePane")[0];
  assert.equal(source.props.tonePage, true); assert.equal(source.props.toneGroupTab, "LTM"); assert.equal(source.props.filePath, "D:/GL/tone/LTM_401.h");
  const tnc = render({ tonePage: true, toneTab: "TNC", filePath: "D:/GL/tone/TNC_401.h" });
  const tncDetails = nodes(tnc.props.renderImages(() => {}), n => n.type?.name === "DetailsPanel")[0];
  assert.equal(tncDetails.props.detailsTab, "bcompare");
  assert.equal(tncDetails.props.filePath, "D:/GL/ae/401.h", "TNC cannot replace bcompare's AE source");
  const comparePane = nodes(tncDetails.type(tncDetails.props), n => n.type?.name === "AeParameterCompare")[0];
  assert.equal(comparePane.props.filePath, "D:/GL/ae/401.h");
  // A bcompare source jump explicitly returns to AE and carries the precise source selection.
  tncDetails.props.onComparisonJump("HW", { paths: ["[0].0"] }, { selection: { line: 3, value: "401", ordinal: 0 } });
  assert.equal(store.getState().mtk.current_tab, 0);
  assert.equal(load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().visual.ae_param_id, 401);
  const aeAgain = render({});
  const jumpPane = nodes(aeAgain.props.renderSource(() => {}), n => n.type === "ImagePane")[0];
  assert.equal(jumpPane.props.sourceJumpRequest.filePath, "D:/GL/ae/401.h");
  assert.equal(jumpPane.props.sourceJumpRequest.details.selection.value, "401");
  data.AE_TAG_AEDB_ID = "0";
  const zero = render({ tonePage: true, toneTab: "TNC", filePath: "D:/GL/tone/TNC_0.h" });
  assert.equal(nodes(zero.props.renderImages(() => {}), n => n.type?.name === "DetailsPanel")[0].props.filePath, "D:/GL/ae/0.h");
  data.AE_TAG_AEDB_ID = "999";
  const unmatched = render({ tonePage: true, toneTab: "LTM", filePath: "D:/GL/tone/LTM_999.h" });
  assert.equal(nodes(unmatched.props.renderImages(() => {}), n => n.type?.name === "DetailsPanel")[0].props.filePath, null, "never substitute a Tone file or a different AE ID");
});

test("Tone labels and errors exist in every supported locale", () => {
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const name of ["import_failed", "parameter_directory_missing", "no_parameters", "invalid_group", "chart_pending", "select_directory"]) {
      assert.ok(strings[`isp7s.tone_${name}`]);
    }
    assert.match(strings["isp7s.tone_chart_pending"], /\{\{tab\}\}/);
    for (const name of ["scope", "generations", "purpose", "statistics"]) {
      assert.ok(strings[`isp7s.tone_tnc.gtm_${name}`]);
    }
    assert.match(strings["isp7s.tone_tnc.gtm_generations"], /\{\{v1\}\}.*\{\{v25\}\}/);
    for (const name of ["select_header", "read_failed", "no_values", "wb_gain_hint", "version_mismatch", "interpolation"]) {
      assert.ok(strings[`isp7s.tone_ltm.${name}`]);
    }
  }
});
