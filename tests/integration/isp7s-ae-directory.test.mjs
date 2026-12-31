import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createStore } from "zustand/vanilla";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const directory = (name, ids = [10, 2, 1]) => ({ directory: `D:/${name}/ae`, parameter_directory: `D:/${name}/ae/cstruct/ae_group_Param`,
  headers: [...ids.map(id => ({ name: `ae_group_Param_${id}.h`, path: `D:/${name}/ae/cstruct/ae_group_Param/ae_group_Param_${id}.h`, param_id: id })),
    { name: "ae_group_Param.h", path: `D:/${name}/ae/cstruct/ae_group_Param/ae_group_Param.h`, param_id: null }] });
const vanilla = { create: () => initializer => { const store = createStore(initializer); return Object.assign(selector => selector(store.getState()), store); } };

function hookHarness(saved = {}) {
  const slots = [], effects = [], pending = [];
  let index = 0, allowed = true;
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { slots[at] = typeof value === "function" ? value(slots[at]) : value; }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) slots[at] = { deps, value: fn() }; return slots[at].value; },
    useCallback(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) slots[at] = { deps, fn }; return slots[at].fn; },
    useEffect(fn, deps) { const at = index++, old = effects[at];
      if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) { old?.cleanup?.(); effects[at] = { deps, pending: fn, setup: fn }; } },
  };
  const load = tsModuleRuntime({ react, zustand: vanilla,
    "@/ipc/isp7s": { scanIsp7sAeDirectory: path => new Promise((resolve, reject) => pending.push({ path, resolve, reject })) },
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { if (!allowed) return false; fn(); return true; } },
  });
  const visual = load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore;
  visual.getState().setVisual(saved);
  const mtk = load("src/stores/mtkStore.ts").useMtkStore;
  mtk.getState().setCppPath("D:/isp6/AE.cpp", "ISP6S", 0);
  mtk.getState().setCppPath("D:/old/AE.cpp", "ISP7S", 0);
  const useDirectory = load("src/views/mtk/isp7s/useAeParameterDirectory.ts").useAeParameterDirectory;
  return { visual, mtk, pending, load, set allowed(value) { allowed = value; },
    render(enabled = true) { index = 0; const result = useDirectory(enabled); for (const effect of effects) if (effect?.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } return result; },
    replayEffects() { for (const effect of effects) if (effect) { effect.cleanup?.(); effect.pending = effect.setup; } },
    dispose() { effects.forEach(effect => effect?.cleanup?.()); },
  };
}

function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

test("numeric ParamIDs exclude support headers, sort numerically and reject ambiguity", () => {
  const { selectableAeHeaders } = tsModuleRuntime()("src/features/mtk/isp7s/ae/parameterDirectory.ts");
  assert.deepEqual(selectableAeHeaders(directory("A")).map(h => h.param_id), [1, 2, 10]);
  assert.throws(() => selectableAeHeaders(directory("A", [2, 2])), /duplicate/);
  assert.throws(() => selectableAeHeaders(directory("A", [-1])), /duplicate/);
});

test("directory loader bounds scans to active plus latest, ignores obsolete errors and cancels pending", async () => {
  const gates = [];
  const loader = tsModuleRuntime()("src/features/mtk/isp7s/ae/parameterDirectory.ts").createAeDirectoryLoader(
    path => new Promise((resolve, reject) => gates.push({ path, resolve, reject })));
  const a = loader.load("A"), b = loader.load("B"), c = loader.load("C");
  assert.equal(await b, null);
  assert.deepEqual(gates.map(g => g.path), ["A"]);
  gates[0].reject(Error("obsolete")); await tick();
  assert.equal(await a, null);
  assert.deepEqual(gates.map(g => g.path), ["A", "C"]);
  gates[1].resolve(directory("C"));
  assert.equal((await c).directory, "D:/C/ae");
  const d = loader.load("D"), e = loader.load("E"); loader.cancel();
  assert.equal(await e, null); gates[2].resolve(directory("D")); assert.equal(await d, null);
});

test("real directory hook selects .h, preserves ISP6S and saved ID, denies unsafe switches", async () => {
  const h = hookHarness({ ae_param_id: 2 });
  try {
    let view = h.render();
    const importPath = view.importDirectory("D:/A"); await tick();
    h.pending[0].resolve(directory("A")); await importPath;
    view = h.render();
    assert.equal(view.selected.name, "ae_group_Param_2.h");
    assert.equal(view.headers.length, 3);
    assert.equal(h.visual.getState().visual.ae_directory, "D:/A/ae");
    assert.equal(h.mtk.getState().mtk.cpp_paths["ISP7S|0"], undefined);
    assert.equal(h.mtk.getState().mtk.cpp_path, "D:/isp6/AE.cpp");
    view.selectParam(10); view = h.render();
    assert.equal(view.selected.param_id, 10);
    h.allowed = false; view.selectParam(1);
    assert.equal(h.render().selected.param_id, 10);
    await view.importDirectory("D:/blocked"); assert.equal(h.pending.length, 1);
    h.allowed = true;
    const failed = view.importDirectory("D:/missing"); await tick();
    h.pending[1].reject(Error("Not found: isp7s.ae_parameter_directory_missing")); await failed;
    view = h.render(); assert.equal(view.selected.param_id, 10); assert.equal(view.error, "isp7s.ae_parameter_directory_missing");
  } finally { h.dispose(); }
});

test("a new project imported from Tone hides old AE paths and rejects captured old selections until rescan completes", async () => {
  const h = hookHarness({ ae_directory: "D:/A/ae" });
  try {
    h.render(); await tick(); h.pending[0].resolve(directory("A")); await tick();
    const old = h.render(); assert.equal(old.headers.length, 3);
    h.visual.getState().patch({ ae_directory: "D:/B" });
    const pending = h.render(); await tick();
    assert.equal(pending.catalogue, null); assert.equal(pending.headers.length, 0); assert.equal(pending.selected, null);
    assert.equal(pending.directory, "D:/B"); assert.equal(await old.selectParam(10), false);
    h.pending[1].resolve({ ...directory("B"), project_directory: "D:/B" }); await tick();
    assert.equal(h.render().catalogue.project_directory, "D:/B");
  } finally { h.dispose(); }
});

test("ISP6S and inactive tabs never start restores or accept late directory dialogs", async () => {
  const h = hookHarness({ ae_directory: "D:/saved/ae" });
  try {
    const inactive = h.render(false); await tick();
    await inactive.importDirectory("D:/ignored");
    assert.equal(h.pending.length, 0);
    h.render(true); await tick(); assert.equal(h.pending.length, 1);
    h.render(false); h.pending[0].resolve(directory("saved")); await tick();
    assert.equal(h.render(false).catalogue, null);
  } finally { h.dispose(); }
});

test("saved directory restore recovers from StrictMode effect replay", async () => {
  const h = hookHarness({ ae_directory: "D:/saved/ae", ae_param_id: 2 });
  try {
    h.render(); await tick(); h.replayEffects(); h.render(); await tick();
    h.pending[0].resolve(directory("saved")); await tick();
    assert.equal(h.pending.length, 2);
    h.pending[1].resolve(directory("saved")); await tick();
    assert.equal(h.render().selected.param_id, 2);
  } finally { h.dispose(); }
});

test("real directory hook restores once and cannot publish after unmount", async () => {
  const h = hookHarness({ ae_directory: "D:/saved/ae", ae_param_id: 2 });
  h.render(); await tick();
  assert.equal(h.pending.length, 1);
  h.pending[0].resolve(directory("saved")); await tick();
  assert.equal(h.render().selected.param_id, 2); h.render(); await tick();
  assert.equal(h.pending.length, 1);
  const next = h.render().importDirectory("D:/late"); await tick(); h.dispose();
  h.pending[1].resolve(directory("late")); await next;
  assert.equal(h.visual.getState().visual.ae_directory, "D:/saved/ae");
});

test("database path shares the accepted directory snapshot, ignores obsolete scans and clears when the new directory has none", async () => {
  const h = hookHarness();
  try {
    let view = h.render(); const first = view.importDirectory("D:/A"); await tick();
    h.pending[0].resolve({ ...directory("A"), parameter_db_path: "D:/A/ae/ParameterDB_ae.db" }); await first;
    view = h.render(); assert.equal(view.catalogue.parameter_db_path, "D:/A/ae/ParameterDB_ae.db");
    await view.selectParam(2); assert.equal(h.render().catalogue, view.catalogue, "manual ID changes do not probe the DB again");
    const old = view.importDirectory("D:/B"); await tick(); const latest = view.importDirectory("D:/C"); await tick();
    h.pending[1].resolve({ ...directory("B"), parameter_db_path: "D:/B/ae/ParameterDB_ae.db" }); await old; await tick();
    assert.equal(h.render().catalogue.parameter_db_path, "D:/A/ae/ParameterDB_ae.db", "B never overwrites the still-active A snapshot");
    h.pending[2].resolve({ ...directory("C"), parameter_db_path: null }); await latest;
    assert.equal(h.render().catalogue.parameter_db_path, null); assert.ok(h.render().selected.path.startsWith("D:/C/"));
    const late = h.render().importDirectory("D:/late"); await tick(); h.dispose();
    h.pending[3].resolve({ ...directory("late"), parameter_db_path: "D:/late/ae/ParameterDB_ae.db" }); await late;
    assert.equal(h.render().catalogue.parameter_db_path, null);
  } finally { h.dispose(); }
});

test("real ImagePane themes ParamID and filename while preserving header selection, empty/zero and retry states", () => {
  const calls = [];
  const react = { useState: initial => [typeof initial === "function" ? initial() : initial, () => {}], useRef: current => ({ current }), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {} };
  const load = tsModuleRuntime({ react, zustand: vanilla, "@/locales/i18n": { i18n: { t: key => key } },
    "@fluentui/react-components": { Button: "Button", Select: "Select", Tooltip: "FileTooltip" },
    "@fluentui/react-icons": new Proxy({}, { get: (_, k) => String(k) }),
    "react-i18next": { useTranslation: () => ({ t: k => k }) },
    "@tauri-apps/api/window": {}, "@/services/sourceTransitions": {},
    "@/hooks/useSourceDraft": { useSourceDraft: path => ({ chartPath: path, draft: null, dirty: false }) },
    "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" },
    "@/views/mtk/isp7s/WorkspaceColumns": { WorkspaceHideButton: "Hide" },
    "./AeChartTabs": { AeChartTabs: "AE Tabs" }, "./ChartMapMode": { ChartMapMode: "Chart" }, "./ToneChartMapMode": {}, "./ParamMapMode": {},
  });
  const headers = directory("A", [2, 10]).headers.filter(h => h.param_id !== null);
  load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore.getState().patch({ chart_map_tab: "MainT" });
  const view = load("src/views/mtk/isp7s/ImagePane/ImagePane.tsx").ImagePane;
  const props = { mode: "chart_map", filePath: headers[0].path,
    parameterHeaders: headers, selectedParamId: 2, paramMatchStatus: { kind: "matched", id: 2 }, onParamIdChange: id => calls.push(id), schema: { Image: {} }, entries: [], tomlData: {} };
  const tree = view(props);
  const children = [tree.props.children].flat(Infinity).filter(Boolean).flatMap(child =>
    child.type === Symbol.for("react.fragment") ? [child.props.children].flat(Infinity).filter(Boolean) : [child]);
  assert.equal(children[1].props.className, "isp7s-param-selector-row");
  assert.equal(children[2].type, "AE Tabs");
  const select = nodes(tree, n => n.type === "Select")[0];
  assert.equal(select.props.value, "2");
  assert.equal(select.props.size, "small"); assert.equal(select.props["aria-label"], "ae_group_ParamID");
  assert.equal(select.props.className, "isp7s-param-id-select");
  assert.equal(select.props.select.className, "isp7s-param-id-input"); assert.equal(select.props.icon.className, "isp7s-param-id-chevron");
  assert.equal(select.props.style, undefined, "slot widths and colours belong to scoped theme CSS, not conflicting inline styles");
  const badge = nodes(tree, n => n.type?.name === "ParameterFileBadge")[0];
  assert.equal(badge.props.path, headers[0].path); assert.equal(badge.props.name, headers[0].name);
  const fileTree = badge.type(badge.props), file = nodes(fileTree, n => n.props?.className === "isp7s-param-file")[0];
  assert.equal(file.props.title, undefined); assert.equal(file.props.style, undefined);
  assert.equal(fileTree.props.content.children.props.children[0].props.children, headers[0].path);
  assert.equal(nodes(file, n => n.props?.className === "isp7s-param-file-name")[0].props.children, headers[0].name);
  assert.equal(nodes(file, n => n.type === "DocumentText16Regular")[0].props["aria-hidden"], true);
  assert.equal(nodes(tree, n => n.props?.role === "status")[0].props["data-match-state"], "matched");
  select.props.onChange({}, { value: "10" }); assert.deepEqual(calls, [10]);
  assert.equal(nodes(tree, n => n.type === "Chart")[0].props.filePath, headers[0].path);
  const changed = view({ ...props, selectedParamId: 10, filePath: headers[1].path });
  assert.equal(nodes(changed, n => n.type?.name === "ParameterFileBadge")[0].props.name, headers[1].name);
  const notices = [], onNotice = notice => notices.push(notice), parameterDbPath = "D:/A/ae/ParameterDB_ae.db";
  const withDb = view({ ...props, filePath: "snapshot:not-a-file", parameterDbPath, onNotice });
  const badges = nodes(withDb, n => n.type?.name === "ParameterFileBadge");
  assert.deepEqual(badges.map(badge => [badge.props.name, badge.props.path, Boolean(badge.props.database)]),
    [[headers[0].name, headers[0].path, false], ["ParameterDB_ae.db", parameterDbPath, true]]);
  assert.ok(badges.every(badge => badge.props.onNotice === onNotice));
  const withoutDb = view({ ...props, parameterDbPath: null });
  assert.equal(nodes(withoutDb, n => n.type?.name === "ParameterFileBadge").length, 1);
  const empty = view({ ...props, parameterHeaders: [], selectedParamId: null, filePath: "", paramMatchStatus: { kind: "no-directory" } });
  const emptySelect = nodes(empty, n => n.type === "Select")[0];
  assert.equal(emptySelect.props.disabled, true); assert.equal(emptySelect.props.value, "");
  assert.equal(nodes(empty, n => n.type === "option")[0].props.children, "—");
  assert.equal(nodes(empty, n => n.type?.name === "ParameterFileBadge").length, 0, "no fake file badges without confirmed files");
  const zeroHeader = directory("A", [0]).headers.filter(header => header.param_id !== null)[0];
  const zero = view({ ...props, parameterHeaders: [zeroHeader], selectedParamId: 0, filePath: zeroHeader.path });
  assert.equal(nodes(zero, n => n.type === "Select")[0].props.value, "0");
  assert.equal(nodes(zero, n => n.type?.name === "ParameterFileBadge")[0].props.name, zeroHeader.name);
  let retries = 0;
  const blocked = view({ ...props, paramMatchStatus: { kind: "blocked", id: 10 }, onRetryParamMatch: () => retries++ });
  nodes(blocked, n => n.props?.className === "isp7s-param-match-retry")[0].props.onClick(); assert.equal(retries, 1);
  assert.deepEqual(calls, [10], "styling and rerenders do not manufacture a manual parameter selection");

  // Render the installed Fluent component, not a hand-written select surrogate:
  // className is its root slot; custom input/icon classes must reach the actual DOM.
  const require = createRequire(import.meta.url), React = require("react"), { Select } = require("@fluentui/react-components");
  const { renderToStaticMarkup } = require("react-dom/server");
  const html = renderToStaticMarkup(React.createElement(Select, select.props));
  assert.match(html, /<span[^>]*class="[^"]*isp7s-param-id-select/);
  assert.match(html, /<select[^>]*class="[^"]*isp7s-param-id-input/);
  assert.match(html, /<span[^>]*class="[^"]*isp7s-param-id-chevron/);
  assert.match(html, /<option value="2" selected="">2<\/option>/);
  assert.match(renderToStaticMarkup(React.createElement(Select, emptySelect.props)), /<select[^>]*disabled=""/);
});

test("actual toolbar picks directories and scales desktop drops, without a DP slot", async () => {
  const previous = globalThis.window;
  let onDrop, unlistened = 0;
  const effects = [], imports = [], dialogs = [];
  const react = { useRef: current => ({ current }), useState: value => [value, () => {}], useEffect: fn => effects.push(fn) };
  const load = tsModuleRuntime({ react, "./isp7s.css": {},
    "./useRootPickerAlignment": { useRootPickerAlignment: () => ({ rootRef: { current: null }, navigationWidth: null }) },
    "@fluentui/react-components": { Button: "Button", Select: "Select" },
    "@fluentui/react-icons": { FolderOpen24Regular: "FolderIcon" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@tauri-apps/plugin-dialog": { open: async options => { dialogs.push(options); return "D:/picked/ae"; } },
    "@tauri-apps/api/window": { getCurrentWindow: () => ({ onDragDropEvent: async callback => { onDrop = callback; return () => { unlistened++; }; } }) },
  });
  const cleanup = [];
  try {
    globalThis.window = { devicePixelRatio: 2 };
    const tree = load("src/views/mtk/isp7s/Isp7sSelectBar.tsx").Isp7sSelectBar({ tabIdx: 0, directory: null, loading: false,
      onDirectory: path => imports.push(path), onIspChange() {}, onTabChange() {} });
    const picker = nodes(tree, n => String(n.props?.className).startsWith("isp7s-directory-picker"))[0];
    picker.ref.current = { getBoundingClientRect: () => ({ left: 100, right: 300, top: 10, bottom: 40 }) };
    effects.forEach(fn => cleanup.push(fn())); await tick();
    onDrop({ payload: { type: "drop", paths: ["D:/dropped/ae"], position: { x: 400, y: 40 } } });
    onDrop({ payload: { type: "drop", paths: ["D:/outside"], position: { x: 1, y: 1 } } });
    const pickButton = nodes(picker, n => n.type === "Button")[0]; pickButton.props.onClick(); await tick();
    assert.deepEqual(imports, ["D:/dropped/ae", "D:/picked/ae"]);
    assert.equal(dialogs[0].directory, true);
    assert.equal(nodes(tree, n => n.props?.debugParserPath).length, 0);
  } finally {
    cleanup.forEach(fn => fn?.());
    if (previous === undefined) delete globalThis.window; else globalThis.window = previous;
  }
  assert.equal(unlistened, 1);
});

test("directory command/parser adapter/DP removal and localization are wired", () => {
  assert.match(read("src-tauri/src/lib.rs"), /commands::isp7s_cmds::scan_isp7s_ae_directory/);
  assert.match(read("src-tauri/src/config/isp7s_ae_directory.rs"), /source_text::read_source/);
  assert.match(read("src-tauri/src/cpp_parser/parser.rs"), /is_parameter_fragment[\s\S]*restore_coordinates/);
  assert.doesNotMatch(read("src/views/mtk/isp7s/Isp7sAeVisual.tsx"), /debugParserPath|parseWorkspaceImageExif|dpOverwrite/);
  assert.doesNotMatch(read("src/views/mtk/isp7s/Isp7sSelectBar.tsx"), /DP解析工具|debugParser|AE\.cpp/);
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const key of ["isp7s.ae_import", "isp7s.ae_duplicate_id", "isp7s.ae_select_directory", "image_exif.native.refresh_title"]) assert.equal(typeof strings[key], "string");
  }
});
