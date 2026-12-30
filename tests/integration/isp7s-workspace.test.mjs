import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import postcss from "postcss";
import { createStore } from "zustand/vanilla";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
function files(folder) {
  return readdirSync(new URL(`../../${folder}/`, import.meta.url), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`]);
}
function nodes(root, match) {
  if (!root || typeof root !== "object") return [];
  return [...(match(root) ? [root] : []), ...[root.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

test("ISP7S business modules never import ISP6S views, features or visual store", () => {
  for (const file of [...files("src/views/mtk/isp7s"), ...files("src/features/mtk/isp7s")].filter(p => /\.tsx?$/.test(p))) {
    const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    function visit(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        assert.doesNotMatch(node.moduleSpecifier.text, /(?:views|features)\/mtk\/isp6s|isp6sVisualStore/, file);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  const root = read("src/views/mtk/isp7s/Isp7sAeVisual.tsx");
  const tabs = root.slice(root.indexOf("const AE_DETAILS_TABS"), root.indexOf("let isp7sSchemaPromise"));
  assert.deepEqual([...tabs.matchAll(/id: "([^"]+)"/g)].map(m => m[1]), ["exif", "bcompare"]);
  assert.doesNotMatch(root, /<NormalTable|<FaceTable|<LceTab/);
  const chart = read("src/views/mtk/isp7s/ImagePane/ChartMapMode.tsx");
  assert.match(chart, /CHART_TABS: ChartTabId\[\] = \["CAE", "MainT"/);
  assert.match(chart, /tab === "CAE"[\s\S]*?setSections\(\[\]\)[\s\S]*?return;/);
  assert.match(read("src/views/mtk/isp7s/ImagePane/ImagePane.tsx"), /useSourceDraft.*from "@\/hooks\/useSourceDraft"/);
});

test("ISP7S layout store, events, legacy keys and bootstrap are independent", () => {
  const data = new Map();
  const localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const load = tsModuleRuntime({}, { localStorage });
  const six = load("src/stores/isp6sVisualStore.ts").useIsp6sVisualStore;
  const seven = load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore;
  const before = structuredClone(six.getState().visual);
  seven.getState().patch({ table_collapsed: true, chart_map_tab: "Touch", picker_ratios: [30, 70] });
  assert.deepEqual(six.getState().visual, before);
  seven.getState().setVisual({});
  assert.equal(seven.getState().visual.chart_map_tab, "CAE");
  assert.deepEqual(seven.getState().visual.picker_ratios, [40, 60]);
  const a = load("src/features/mtk/isp6s/imageTable/columnSettings.ts");
  const b = load("src/features/mtk/isp7s/imageTable/columnSettings.ts");
  for (const name of ["SAVED", "PREVIEW", "CANCEL", "SCOPE"]) assert.notEqual(a[`COLUMN_SETTINGS_${name}_EVENT`], b[`COLUMN_SETTINGS_${name}_EVENT`]);
  data.set("luxe:isp6s:image-table-column-visibility", JSON.stringify(["private-six"]));
  const columns = load("src/features/mtk/isp7s/imageTable/columnStorage.ts").readLegacyColumnMode("isp7s");
  assert.deepEqual(columns.all.hidden, []);
  const boot6 = load("src/views/mtk/isp6s/TablePane/columnSettingsBootstrap.ts");
  const boot7 = load("src/views/mtk/isp7s/TablePane/columnSettingsBootstrap.ts");
  boot6.prepareColumnSettingsBootstrap("isp6s", { Image: { six: "6" } }, "dark");
  boot7.prepareColumnSettingsBootstrap("isp7s", { Image: { seven: "7" } }, "light");
  assert.deepEqual(boot7.consumeColumnSettingsBootstrap("isp7s").schema.Image, { seven: "7" });
  assert.deepEqual(boot6.consumeColumnSettingsBootstrap("isp6s").schema.Image, { six: "6" });
});

test("ISP7S typed schema and columns use dedicated commands on the original write queue", async () => {
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const load = tsModuleRuntime({ "./client": { call: async (command, args) => { calls.push({ command, args }); if (command === "save_isp7s_image_table_mode") await gate; } } });
  const io = load("src/ipc/stateIo.ts");
  const seven = io.saveIsp7sImageTableMode("isp7s", { all: { hidden: ["seven"] } }, {});
  const six = io.saveImageTableMode("isp6s", { all: { hidden: ["six"] } }, {});
  const flush = io.flushStateNow();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.map(c => c.command), ["save_isp7s_image_table_mode"]);
  release(); await Promise.all([seven, six, flush]);
  assert.deepEqual(calls.map(c => c.command), ["save_isp7s_image_table_mode", "save_image_table_mode", "flush_state_now"]);
  await load("src/ipc/cppParser.ts").getIsp7sSchema();
  assert.equal(calls.at(-1).command, "get_isp7s_schema");
});

test("actual MTK JSX keeps one ISP7S image workspace for AE/Tone and retains the Pline placeholder", () => {
  const react = { useState: value => [typeof value === "function" ? value() : value, () => {}],
    useRef: current => ({ current }), useCallback: fn => fn, useEffect() {},
    lazy: loader => Object.assign(() => null, { loader: String(loader) }), Suspense: "Suspense" };
  const directory = { directory: "D:/ae", loading: false, error: null, headers: [{ param_id: 2, path: "D:/ae/ae_group_Param_2.h" }], selected: { param_id: 2, path: "D:/ae/ae_group_Param_2.h" }, revision: 1, importDirectory() {}, selectParam() {} };
  const load = tsModuleRuntime({ react,
    "./isp7s/Isp7sSelectBar": { Isp7sSelectBar: "ISP7S Picker" },
    "./isp7s/useAeParameterDirectory": { useAeParameterDirectory: () => directory },
    "./isp7s/useToneParameterDirectory": { useToneParameterDirectory: () => ({ ...directory, tab: "LTM", selectTab() {},
      selected: { param_id: 2, path: "D:/tone/tone_groupltm_Param_2.h" } }) },
    zustand: { create: () => initializer => {
      const store = createStore(initializer);
      return Object.assign(selector => selector(store.getState()), store);
    } },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { fn(); return true; } },
    "@/ipc/cppParser": {}, "@/ipc/shell": {}, "@/ipc/stateIo": {},
    "@/services/imageExifService": {}, "@/components/common/Toast": { Toast: "Toast" },
    "./IspSelectBar": { IspSelectBar: "Picker" },
  });
  const store = load("src/stores/mtkStore.ts").useMtkStore;
  const view = load("src/views/mtk/MtkView.tsx").MtkView;
  store.getState().setCurrentIsp(2);
  let tree = view();
  assert.equal(nodes(tree, n => n.type?.loader?.includes("isp7s/Isp7sAeVisual")).length, 1);
  assert.equal(nodes(tree, n => n.type?.loader?.includes("isp6s/Isp6sAeVisual")).length, 0);
  assert.equal(nodes(tree, n => n.type === "Picker").length, 0);
  assert.equal(nodes(tree, n => n.type === "ISP7S Picker")[0].props.directory, 'D:/ae');
  const workspace = nodes(tree, n => n.type?.loader?.includes("isp7s/Isp7sAeVisual"))[0];
  assert.equal(workspace.props.filePath, 'D:/ae/ae_group_Param_2.h');
  assert.equal(workspace.props.debugParserPath, undefined);
  assert.deepEqual(store.getState().mtk.inner_splitter, []);
  store.getState().setCurrentTab(1);
  const toneWorkspace = nodes(view(), n => n.type?.loader?.includes("isp7s/Isp7sAeVisual"))[0];
  assert.equal(toneWorkspace.type, workspace.type);
  assert.equal(toneWorkspace.key, workspace.key, "AE/Tone must not remount their shared image/detail subtree");
  assert.equal(toneWorkspace.props.tabIdx, 0);
  assert.equal(toneWorkspace.props.tonePage, true);
  assert.equal(toneWorkspace.props.toneTab, "LTM");
  assert.equal(toneWorkspace.props.filePath, "D:/tone/tone_groupltm_Param_2.h");
  store.getState().setCurrentTab(2);
  assert.equal(nodes(view(), n => n.type?.loader).length, 0);
  store.getState().setCurrentIsp(1);
  tree = view();
  assert.equal(nodes(tree, n => n.type?.loader?.includes("isp6s/Isp6sAeVisual")).length, 1);
});

test("ISP7S styles have their own selectors and new commands/windows/resources are registered", () => {
  for (const file of ["src/views/mtk/isp7s/isp7s.css", "src/views/mtk/isp7s/TablePane/columnSettings.css"]) {
    postcss.parse(read(file)).walkRules(rule => {
      for (const [, name] of rule.selector.matchAll(/\.([A-Za-z_][\w-]*)/g)) {
        const scopedFluentTooltip = name === "fui-Tooltip__content" && rule.selector === ".fui-Tooltip__content.isp7s-param-path-tooltip";
        assert.ok(scopedFluentTooltip || name.startsWith("isp7s-") || ["dark", "light", "border-b", "border-t"].includes(name), `${file}: ${name}`);
      }
    });
  }
  const lib = read("src-tauri/src/lib.rs");
  for (const command of ["get_isp7s_schema", "scan_isp7s_ae_directory", "save_isp7s_image_table_mode"]) assert.equal(lib.split(`commands::isp7s_cmds::${command},`).length - 1, 1);
  const config = JSON.parse(read("src-tauri/tauri.conf.json"));
  assert.ok(config.bundle.resources.includes("resources/Isp7s.toml"));
  const capability = JSON.parse(read("src-tauri/capabilities/default.json"));
  assert.ok(capability.windows.includes("column-settings-isp7s"));
  assert.match(read("src/views/mtk/isp7s/TablePane/TablePane.tsx"), /url\.searchParams\.set\("isp", "ISP7S"\)/);
  assert.match(read("src/columnSettingsMain.tsx"), /if \(isIsp7s\)[\s\S]*?import\("\.\/isp7sColumnSettingsMain"\)/);
  assert.doesNotMatch(read("src-tauri/src/config/isp7s_state.rs"), /root\.image_table_columns/);
});
