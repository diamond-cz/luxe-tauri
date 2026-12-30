import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sourceTransitionRuntime, loadSourceModule, loadAppLifecycle } from "../helpers/source-transition-runtime.mjs";
import { loadUiCallback, loadUiDeclarations, loadUiEvent } from "../helpers/load-ui-declarations.mjs";
const turn = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function control(runtime, commit) {
  let pending = true, value = "unaccepted";
  const buffer = runtime.input.createSourceInputBuffer(() => ({ value: () => value, pending: () => pending,
    commit: () => commit ? commit() : (pending = false, true) }));
  buffer.changed();
  return { buffer, change(next) { value = next; pending = true; buffer.changed(); }, reset() { pending = false; buffer.reset(); } };
}
function shell(runtime, prepare = async () => {}) {
  const calls = [];
  const api = loadAppLifecycle(runtime, {
    call: async name => { calls.push(name); }, flushStateNow: prepare,
  });
  return { ...api, calls };
}
function document(runtime, text = "initial") {
  const store = runtime.documents.useDocumentStore;
  store.getState().open("TEMP/source.cpp", text, 1);
  return { store, edit(value) { const draft = store.getState().sessions["TEMP/source.cpp"].draft;
    store.getState().edit("TEMP/source.cpp", value, draft.version); } };
}

test("real quit/restart entry flushes input, asks for dirty drafts, and never mutates history on cancel", async () => {
  let confirmations = 0;
  const runtime = sourceTransitionRuntime({ confirm: async () => { confirmations++; return false; } });
  const doc = document(runtime), api = shell(runtime);
  const c = control(runtime, () => { doc.edit("accepted new"); return true; });
  try {
    await assert.rejects(api.quitApp(), error => error.code === "unsaved");
    assert.equal(confirmations, 1); assert.deepEqual(api.calls, []);
    const session = doc.store.getState().sessions["TEMP/source.cpp"];
    assert.equal(session.draft.text, "accepted new"); assert.equal(session.past.length, 1);
    await assert.rejects(api.restartApp(), error => error.code === "unsaved");
    assert.equal(doc.store.getState().sessions["TEMP/source.cpp"], session);
  } finally { c.buffer.dispose(); }
});

test("quit waits for all document writes, then rejects fresh input even if it was reset back to clean", async () => {
  const runtime = sourceTransitionRuntime(), api = shell(runtime), gate = deferred();
  const writing = runtime.writes.queueDocumentWrite("TEMP/source.cpp", () => gate.promise);
  const c = control(runtime); c.reset();
  try {
    const exiting = api.quitApp(); await turn(); assert.deepEqual(api.calls, []);
    c.change("late"); c.reset(); gate.resolve(); await writing;
    await assert.rejects(exiting, error => error.code === "changed_during_flush");
    assert.deepEqual(api.calls, []);
  } finally { c.buffer.dispose(); }
});

test("quit revalidates its flush receipt across the return microtask before any host preparation", async () => {
  const runtime = sourceTransitionRuntime(); let prepares = 0;
  const api = shell(runtime, async () => { prepares++; }); const c = control(runtime); c.reset();
  try {
    const exiting = api.quitApp();
    queueMicrotask(() => { c.buffer.compositionStart(); c.reset(); });
    await assert.rejects(exiting, error => error.code === "changed_during_flush");
    assert.equal(prepares, 0); assert.deepEqual(api.calls, []);
  } finally { c.buffer.dispose(); }
});

test("host commit locks the final input gap and a failed native call restores interaction", async () => {
  const runtime = sourceTransitionRuntime();
  const previous = globalThis.document, root = { inert: false };
  globalThis.document = { getElementById: () => root };
  try {
    await assert.rejects(runtime.transitions.runSourceExit(async () => {}, async () => {
      assert.equal(root.inert, true); throw new Error("native-quit-failed");
    }), /native-quit-failed/);
    assert.equal(root.inert, false); assert.equal(runtime.transitions.sourceTransitionReady(), true);
    await runtime.transitions.runSourceExit(async () => {}, async () => { assert.equal(root.inert, true); });
    assert.equal(root.inert, true); assert.equal(runtime.transitions.sourceTransitionReady(), false);
  } finally {
    if (previous === undefined) delete globalThis.document; else globalThis.document = previous;
  }
});

test("failed write drain waits for other paths and rejects exit with the original recovery diagnostic", async () => {
  const runtime = sourceTransitionRuntime(), api = shell(runtime), failed = deferred(), other = deferred();
  const diagnostic = Object.assign(new Error("recovery_required: TEMP/old.bak TEMP/new.tmp"), { recovery: ["TEMP/old.bak", "TEMP/new.tmp"] });
  const a = runtime.writes.queueDocumentWrite("TEMP/a.cpp", () => failed.promise); void a.catch(() => {});
  const b = runtime.writes.queueDocumentWrite("TEMP/b.cpp", () => other.promise);
  let settled = false;
  const exiting = api.quitApp(); void exiting.catch(() => { settled = true; });
  await turn(); failed.reject(diagnostic); await turn();
  assert.equal(settled, false); assert.equal(runtime.writes.documentWriteFence().pending, 1);
  other.resolve(); await b;
  await assert.rejects(exiting, error => error === diagnostic); assert.deepEqual(api.calls, []);
  assert.ok(runtime.notices.some(text => text.includes("TEMP/old.bak")));
});

test("settings flush cannot conceal late input, accepted source changes, or a completed new save", async () => {
  for (const mutation of ["input", "draft", "save"]) {
    const runtime = sourceTransitionRuntime(), doc = document(runtime), gate = deferred();
    const api = shell(runtime, () => gate.promise), c = control(runtime); c.reset();
    try {
      const exiting = api.quitApp(); await turn();
      if (mutation === "input") { c.change("late"); c.reset(); }
      if (mutation === "draft") doc.edit("late accepted");
      if (mutation === "save") await runtime.writes.queueDocumentWrite("TEMP/new.cpp", async () => {});
      gate.resolve(); await assert.rejects(exiting, error => error.code === "changed_during_flush");
      assert.deepEqual(api.calls, []);
    } finally { c.buffer.dispose(); }
  }
});

test("dirty confirmation is fenced and explicit discard only reaches the requested native command", async () => {
  const gate = deferred(), runtime = sourceTransitionRuntime({ confirm: () => gate.promise });
  const doc = document(runtime), api = shell(runtime); doc.edit("first dirty");
  const exiting = api.restartApp(); await turn(); doc.edit("later dirty"); gate.resolve(true);
  await assert.rejects(exiting, error => error.code === "changed_during_flush"); assert.deepEqual(api.calls, []);
  const allowed = sourceTransitionRuntime({ confirm: async () => true }), other = document(allowed), success = shell(allowed);
  other.edit("explicitly discarded on exit"); const session = other.store.getState().sessions["TEMP/source.cpp"];
  await success.restartApp(); assert.deepEqual(success.calls, ["restart_app"]);
  assert.equal(other.store.getState().sessions["TEMP/source.cpp"], session);
});

test("real updater rechecks the barrier after download and before install", async () => {
  const runtime = sourceTransitionRuntime(), download = deferred(); let installs = 0;
  const update = { download: () => download.promise, install: async () => { installs++; }, close: async () => {} };
  const store = loadSourceModule("../../src/stores/updateStore.ts", {
    "@/services/updateCheck": { CURRENT_VERSION: "fixture", GITHUB_RELEASES_URL: "https://example.invalid/releases" },
  }).useUpdateStore;
  store.setState({ status: "available", update });
  const service = loadSourceModule("../../src/services/installUpdate.ts", {
    "@/stores/updateStore": { useUpdateStore: store }, "@/services/sourceTransitions": runtime.transitions,
    "@/ipc/stateIo": { flushStateNow: async () => {} },
  });
  const installing = service.installAvailableUpdate(); const c = control(runtime);
  try {
    c.buffer.compositionStart(); download.resolve(); await installing;
    assert.equal(installs, 0); assert.equal(store.getState().status, "error");
    assert.ok(runtime.notices.includes("document.feedback.composition"));
    assert.deepEqual(runtime.nativeMessages, []);
    c.reset(); store.setState({ status: "available", update }); await service.installAvailableUpdate();
    assert.equal(installs, 1);
  } finally { c.buffer.dispose(); }
});

test("actual MemoryRouter navigate and SideNav link entries cannot leave composing input", async () => {
  const runtime = sourceTransitionRuntime(), routes = [], c = control(runtime);
  const { useSourceNavigate } = loadSourceModule("../../src/hooks/useSourceNavigate.ts", {
    react: { useCallback: fn => fn }, "react-router-dom": { useNavigate: () => (...args) => routes.push(args) },
    "@/services/sourceTransitions": runtime.transitions,
  });
  const { NavButton } = loadUiDeclarations("../../src/components/shell/SideNav.tsx", ["NavButton"], {
    useSourceNavigate, HoverTooltip: "span", NavLink: "link", FluentIcon: "icon",
  });
  const link = NavButton({ to: "/home", icon: "fixture", hint: "Home" }).props.children;
  try {
    c.buffer.compositionStart(); let prevented = false;
    link.props.onClick({ preventDefault() { prevented = true; } }); await turn();
    assert.equal(prevented, true); assert.deepEqual(routes, []);
    c.reset(); link.props.onClick({ preventDefault() {} }); await turn(); assert.equal(routes[0][0], "/home");
    useSourceNavigate()(-1); await turn(); assert.deepEqual(routes[1], [-1]);
  } finally { c.buffer.dispose(); }
});

test("actual ISP/tab/file import callbacks refuse composition before mutating the MTK store", async () => {
  const runtime = sourceTransitionRuntime(), c = control(runtime), parsed = [];
  const useMtkStore = loadSourceModule("../../src/stores/mtkStore.ts").useMtkStore;
  const path = "../../src/views/mtk/MtkView.tsx";
  const globals = { useCallback: fn => fn, runSourceNavigation: runtime.transitions.runSourceNavigation,
    setCurrentIsp: useMtkStore.getState().setCurrentIsp, setCurrentTab: useMtkStore.getState().setCurrentTab,
    ISP_LIST: [{ id: "ISP46" }, { id: "ISP6S" }],
    setCppPath: useMtkStore.getState().setCppPath, setImport: useMtkStore.getState().setImport,
    cppRequestIds: { current: {} }, restoredCppPaths: { current: {} }, useMtkStore, setToast() {},
    isFile: async () => true, parseCppFile: async path => { parsed.push(path); return { fields: [], comments: [] }; } };
  const isp = loadUiEvent(path, "onIspChange", globals), tab = loadUiEvent(path, "onTabChange", globals);
  const file = loadUiCallback(path, "importCppPath", globals);
  try {
    c.buffer.compositionStart(); const before = useMtkStore.getState();
    isp("ISP46"); tab(1); await file("TEMP/import.cpp", "ISP46", 0); await turn();
    assert.equal(useMtkStore.getState(), before); assert.deepEqual(parsed, []);
    c.reset(); isp("ISP46"); tab(1); await file("TEMP/import.cpp", "ISP46", 0); await turn();
    assert.equal(useMtkStore.getState().mtk.current_isp, 0); assert.equal(useMtkStore.getState().mtk.current_tab, 1);
    assert.equal(useMtkStore.getState().imports["ISP46|0"].filePath, "TEMP/import.cpp"); assert.equal(parsed.length, 1);
  } finally { c.buffer.dispose(); }
});

test("actual ImagePane mode/source jumps and AE/Tone card tabs preserve composing input", async () => {
  const runtime = sourceTransitionRuntime(), c = control(runtime), mutations = [];
  const globals = { runSourceNavigation: runtime.transitions.runSourceNavigation, useCallback: fn => fn,
    activeFilePath: "TEMP/AE.cpp", filePath: "TEMP/Tone.cpp", onMode: value => mutations.push(value),
    setSourceOverride: value => mutations.push(value), setChartFocus: value => mutations.push(value),
    patchVis: value => mutations.push(value), patchVisual: value => mutations.push(value), setTabState: value => mutations.push(value) };
  const pane = "../../src/views/mtk/isp6s/ImagePane/ImagePane.tsx";
  const actions = [
    [loadUiCallback(pane, "handleMode", globals), "chart_map"],
    [loadUiCallback(pane, "handleSourceJump", globals), "MainT"],
    [loadUiCallback(pane, "handleToneSourceJump", globals), "Tone"],
    [loadUiCallback(pane, "handleBackToChart", globals), { label: "HS" }],
    [loadUiCallback("../../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx", "setTab", globals, "ChartMapMode"), "HS"],
    [loadUiCallback("../../src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx", "setTab", globals, "ToneChartMapMode"), "LCE"],
  ];
  try {
    c.buffer.compositionStart(); for (const [action, arg] of actions) action(arg); await turn();
    assert.deepEqual(mutations, []);
    c.reset(); for (const [action, arg] of actions) action(arg); await turn(); assert.ok(mutations.length >= actions.length);
  } finally { c.buffer.dispose(); }
});

test("shell capture guard prevents collapse unmount while retaining normal input interaction", () => {
  const runtime = sourceTransitionRuntime(), c = control(runtime, () => false); let stopped = 0;
  try {
    const event = { target: { closest: () => null }, preventDefault() { stopped++; }, stopPropagation() { stopped++; } };
    runtime.transitions.protectSourceClick(event); assert.equal(stopped, 2);
    runtime.transitions.protectSourceClick({ ...event, target: { closest: () => ({}) } }); assert.equal(stopped, 2);
    runtime.transitions.protectSourceClick({ ...event, target: { closest: selector => selector.includes("[data-source-input-barrier]") ? {} : null } });
    assert.equal(stopped, 2, "guarded save buttons still reach their own flush while focused input is pending");
    c.reset(); runtime.transitions.protectSourceClick(event); assert.equal(stopped, 2);
    assert.match(readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8"), /onClickCapture=\{protectSourceClick\}/);
  } finally { c.buffer.dispose(); }
});

test("actual close, shortcut, tray quit and tray restart handlers all traverse the guarded lifecycle service", async () => {
  const runtime = sourceTransitionRuntime(), api = shell(runtime), events = new Map();
  const mtk = loadSourceModule("../../src/stores/mtkStore.ts").useMtkStore;
  const visual = loadSourceModule("../../src/stores/isp6sVisualStore.ts").useIsp6sVisualStore;
  let effect, close;
  const noop = () => {};
  const silent = selector => selector(new Proxy({}, { get: () => noop })); silent.getState = () => new Proxy({}, { get: () => noop });
  const win = { show: async () => {}, onCloseRequested: async fn => { close = fn; return noop; }, onResized: async () => noop, onMoved: async () => noop };
  const bootstrap = loadSourceModule("../../src/hooks/useShellBootstrap.ts", {
    react: { useEffect: fn => { effect = fn; }, useRef: value => ({ current: value }) },
    "@tauri-apps/api/window": { getCurrentWindow: () => win }, "@tauri-apps/api/app": { getVersion: async () => "fixture" },
    "@tauri-apps/api/event": { listen: async (name, fn) => { events.set(name, fn); return () => events.delete(name); } },
    "@/ipc/stateIo": { loadState: async () => ({ mtk: mtk.getState().mtk, main_window: {}, settings: { language: 0, auto_update: false }, shortcuts: {}, isp6s_ae_visual: visual.getState().visual }),
      saveStateSection: async () => {}, currentAvailRect: async () => ({}), computeAdaptiveGeometry: async () => ({}), applyWindowGeometry: async () => {} },
    "@/ipc/shell": { resolveCloseDecision: async () => "quit", fetchPoetry: async () => {} },
    "@/services/appLifecycle": api,
    "@/stores/mtkStore": { useMtkStore: mtk }, "@/stores/isp6sVisualStore": { useIsp6sVisualStore: visual },
    "@/stores/isp7sVisualStore": loadSourceModule("../../src/stores/isp7sVisualStore.ts"),
    "@/stores/windowStore": { useWindowStore: silent }, "@/stores/settingsStore": { useSettingsStore: silent },
    "@/stores/shortcutStore": { useShortcutStore: silent }, "@/stores/poetryStore": { usePoetryStore: silent },
    "@/services/runUpdateCheck": {}, "@/stores/updateStore": { useUpdateStore: silent }, "@/ipc/memory": {},
    "@/locales/i18n": { bootstrapI18n: async () => {} }, "@/locales": { localeAt: () => "en_US" },
    "@/ipc/client": { EVT_SHORTCUT_TRIGGERED: "shortcut", EVT_TRAY_ACTION: "tray", EVT_POETRY_UPDATED: "poetry" },
    "@tauri-apps/plugin-notification": {}, "@/services/imageSyncService": { startImageSyncListener: async () => noop },
    "@/services/restoreMtkFiles": { validateMtkFilePaths: async value => value },
  });
  bootstrap.useShellBootstrap({}); const cleanup = effect(); await turn();
  const c = control(runtime); c.buffer.compositionStart();
  try {
    let prevented = false; await close({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true); assert.deepEqual(api.calls, []);
    events.get("shortcut")({ payload: { action: "exit" } }); await turn(); assert.deepEqual(api.calls, []);
    events.get("tray")({ payload: { kind: "quit" } }); await turn(); assert.deepEqual(api.calls, []);
    events.get("tray")({ payload: { kind: "restart" } }); await turn(); assert.deepEqual(api.calls, []);
    c.reset(); events.get("tray")({ payload: { kind: "restart" } }); await turn();
    assert.deepEqual(api.calls, ["restart_app"]);
    assert.equal(runtime.transitions.sourceTransitionReady(), false, "new navigation is disabled once the host action starts");
  } finally { c.buffer.dispose(); cleanup(); }
  assert.equal(events.size, 0);
});

test("Rust tray quit/restart only restore and emit; controlled commands own native destruction", () => {
  const tray = readFileSync(new URL("../../src-tauri/src/tray.rs", import.meta.url), "utf8");
  const body = tray.slice(tray.indexOf("fn handle_tray_action"));
  assert.doesNotMatch(body, /\.exit\(|request_restart\(|\.restart\(/);
  assert.match(body, /restore_main_window\(app\)/); assert.match(body, /app.emit\(TRAY_ACTION/);
  const close = readFileSync(new URL("../../src-tauri/src/commands/close_cmds.rs", import.meta.url), "utf8");
  assert.match(close, /pub fn restart_app[\s\S]*request_restart\(window.app_handle\(\)\)/);
  const bootstrap = readFileSync(new URL("../../src/hooks/useShellBootstrap.ts", import.meta.url), "utf8");
  assert.match(bootstrap, /case "quit":\s+void quitApp\(\)/); assert.match(bootstrap, /case "restart":\s+void restartApp\(\)/);
});
