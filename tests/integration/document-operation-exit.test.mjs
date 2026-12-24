import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";
import { sourceTransitionRuntime, loadSourceModule } from "../helpers/source-transition-runtime.mjs";
const turn = () => new Promise(resolve => setImmediate(resolve));
const gate = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

/** Complete real hook/store/registry/operation queue shared with all host entries. */
function setup(runtime, options = {}) {
  const slots = [], effects = []; let at = 0;
  const react = {
    useState(initial) { const i = at++; if (!(i in slots)) slots[i] = initial;
      return [slots[i], next => { slots[i] = typeof next === "function" ? next(slots[i]) : next; }]; },
    useRef(initial) { return slots[at++] ??= { current: initial }; }, useCallback: fn => fn,
    useEffect(fn, deps) { const i = at++, previous = effects[i];
      if (!previous || deps.some((value, j) => !Object.is(value, previous.deps[j]))) {
        previous?.cleanup?.(); effects[i] = { deps, pending: fn };
      }
    },
  };
  const prepares = [], copies = [], releases = [], saves = [];
  const hook = loadSourceModule("../../src/hooks/useSourceDraft.ts", {
    react, "@/features/source/documentWrites": runtime.writes, "@/features/source/inputBuffers": runtime.input,
    "@/features/source/documentSession": runtime.domain,
    "@/features/source/sourcePatches": loadSourceModule("../../src/features/source/sourcePatches.ts"),
    "@/features/source/latestSourceParser": loadSourceModule("../../src/features/source/latestSourceParser.ts"),
    "@/stores/documentStore": { ...runtime.documents, useDocumentStore: Object.assign(selector => selector(runtime.documents.useDocumentStore.getState()), { getState: runtime.documents.useDocumentStore.getState }) },
    "@/ipc/cppParser": { cppClearCache: async () => { await options.cache?.(); }, releaseSourceSnapshot: async () => {},
      parseSourceSnapshot: async (document_id, session_id, revision) => ({ document_id, session_id, revision, handle: "fixture-parse" }) },
    "@/ipc/text": {
      DocumentFileError: class extends Error { constructor(code) { super(code); this.code = code; } },
      resolveDocumentFile: async path => ({ canonical_path: path }),
      openDocumentFile: async path => ({ canonical_path: path, disk_token: "source", text: "initial", encoding: "Utf8", newline: "lf" }),
      prepareDocumentCopy: async path => { prepares.push(path); await options.prepare?.(); return { canonical_path: path, target_token: "target", exists: false }; },
      saveDocumentCopy: async (source, target, text) => { copies.push({ source, target, text }); await options.copy?.(source, target, text); },
      releaseDocumentFile: async token => { releases.push(token); if (token === "target") await options.cleanup?.(); },
      saveDocumentFile: async (path, token, text) => { saves.push({ path, token, text }); await options.save?.(); return { disk_token: "saved" }; },
    },
  }).useSourceDraft;
  return { prepares, copies, releases, saves,
    render() { at = 0; const view = hook("TEMP/source.cpp", 1);
      effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
      return view;
    }, unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}
function hostEntry(runtime, kind, options = {}) {
  const commands = [];
  const prepare = options.settings ?? (async () => {});
  const commit = async command => { commands.push(command); await options.commit?.(); };
  const shell = loadSourceModule("../../src/ipc/shell.ts", {
    "@/ipc/client": { call: commit }, "./stateIo": { flushStateNow: prepare },
    "@/services/sourceTransitions": runtime.transitions, "@/features/source/inputBuffers": runtime.input,
  });
  const store = loadSourceModule("../../src/stores/updateStore.ts", {
    "@/services/updateCheck": { CURRENT_VERSION: "fixture", GITHUB_RELEASES_URL: "https://example.invalid" },
  }).useUpdateStore;
  store.setState({ status: "available", update: { download: async () => {}, install: () => commit("install"), close: async () => {} } });
  const update = loadSourceModule("../../src/services/installUpdate.ts", {
    "@/stores/updateStore": { useUpdateStore: store }, "@/services/sourceTransitions": runtime.transitions,
    "@/ipc/stateIo": { flushStateNow: prepare },
  });
  return { commands, store, start: () => kind === "quit" ? shell.quitApp() : kind === "restart" ? shell.restartApp() : update.installAvailableUpdate() };
}

test("Save As entire prepare/copy/lease-cleanup drains before quit/restart/install for clean and dirty source", { timeout: 10000 }, async () => {
  for (const kind of ["quit", "restart", "install"]) for (const dirty of [false, true]) {
    const r = sourceTransitionRuntime({ confirm: async () => true });
    const prepare = gate(), copy = gate(), cleanup = gate(), host = gate();
    const app = setup(r, { prepare: () => prepare.promise, copy: () => copy.promise, cleanup: () => cleanup.promise });
    const entry = hostEntry(r, kind, { commit: () => host.promise });
    app.render(); await turn(); let view = app.render();
    if (dirty) { view.onTextChange("copy R"); view = app.render(); }
    let saving, exiting;
    try {
      saving = view.onSaveAs("TEMP/copy.cpp");
      assert.equal(r.writes.documentWriteFence().operations, 1, "registered before the first await");
      await turn(); assert.equal(app.prepares.length, 1);
      exiting = entry.start(); await turn(); assert.equal(entry.commands.length, 0);
      prepare.resolve(); await turn(); assert.equal(app.copies.length, 1); assert.equal(entry.commands.length, 0);
      copy.resolve(); await turn(); assert.equal(app.releases.filter(token => token === "target").length, 1);
      assert.equal(entry.commands.length, 0, "lease cleanup is part of the same operation");
      cleanup.resolve(); await saving; await turn(); assert.equal(entry.commands.length, 1);
      assert.equal(r.writes.documentWriteFence().pending, 0);
      const prepareCalls = app.prepares.length;
      await assert.rejects(app.render().onSaveAs("TEMP/late.cpp"), error => error.code === "input_pending");
      assert.equal(app.prepares.length, prepareCalls); assert.equal(app.copies.length, 1);
      await assert.rejects(r.writes.queueDocumentWrite("TEMP/late.cpp", async () => {}), error => error.code === "operation_blocked");
      host.resolve(); await exiting;
      assert.equal(app.render().draft.text, dirty ? "copy R" : "initial");
      assert.equal(app.render().dirty, dirty, "a copy does not clean the source");
    } finally {
      prepare.resolve(); copy.resolve(); cleanup.resolve(); host.resolve();
      await Promise.allSettled([saving, exiting]); app.unmount();
    }
  }
});

test("ordinary Save is owned before flush and through post-ACK cache cleanup", async () => {
  const r = sourceTransitionRuntime(), save = gate(), cache = gate();
  const app = setup(r, { save: () => save.promise, cache: () => cache.promise }), entry = hostEntry(r, "quit");
  app.render(); await turn(); let view = app.render(); view.onTextChange("R"); view = app.render();
  let saving, exiting;
  try {
    saving = view.onSave(); assert.equal(r.writes.documentWriteFence().operations, 1);
    await turn(); assert.equal(app.saves.length, 1);
    exiting = entry.start(); await turn(); assert.equal(entry.commands.length, 0);
    save.resolve(); await turn(); assert.equal(app.render().dirty, false);
    assert.equal(r.writes.documentWriteFence().operations, 1); assert.equal(entry.commands.length, 0);
    cache.resolve(); await saving; await exiting; assert.equal(entry.commands.length, 1);
  } finally { save.resolve(); cache.resolve(); await Promise.allSettled([saving, exiting]); app.unmount(); }
});

test("copy failure waits for final target cleanup and leaves source history dirty before retry", async () => {
  const r = sourceTransitionRuntime({ confirm: async () => true }), copy = gate(), cleanup = gate(); let fail = true;
  const app = setup(r, { copy: () => fail ? copy.promise : Promise.resolve(), cleanup: () => cleanup.promise }), entry = hostEntry(r, "restart");
  app.render(); await turn(); let view = app.render(); view.onTextChange("retain R"); view = app.render();
  const before = r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"];
  try {
    const saving = view.onSaveAs("TEMP/copy.cpp"); void saving.catch(() => {}); await turn();
    const exiting = entry.start(); void exiting.catch(() => {}); await turn(); copy.reject(new Error("copy-failed-recovery"));
    await turn(); assert.equal(r.writes.documentWriteFence().operations, 1); assert.equal(entry.commands.length, 0);
    cleanup.resolve(); await assert.rejects(saving, /copy-failed-recovery/); await assert.rejects(exiting, /copy-failed-recovery/);
    assert.equal(r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"], before);
    assert.equal(app.releases.filter(token => token === "target").length, 1);
    fail = false; await app.render().onSaveAs("TEMP/retry.cpp"); assert.equal(app.copies.length, 2);
    assert.equal(r.writes.documentWriteFence().pending, 0);
  } finally { copy.resolve(); cleanup.resolve(); app.unmount(); }
});

test("operation capacity failures and completed work do not poison admission or allow stale sealing", async () => {
  const r = sourceTransitionRuntime(), pending = gate();
  const jobs = Array.from({ length: 32 }, () => r.writes.runDocumentOperation(async operation => { operation.reserve(0); await pending.promise; }));
  let called = false;
  await assert.rejects(r.writes.runDocumentOperation(async () => { called = true; }), error => error.code === "capacity");
  assert.equal(called, false); pending.resolve(); await Promise.all(jobs);
  await assert.rejects(r.writes.runDocumentOperation(async operation => { operation.reserve(64 * 1024 * 1024 + 1); }), error => error.code === "capacity");
  assert.equal(r.writes.documentWriteFence().pending, 0);
  const epoch = r.writes.documentWriteFence().epoch;
  await r.writes.runDocumentOperation(async operation => { operation.reserve(4); });
  assert.throws(() => r.writes.sealDocumentWrites(epoch), error => error.code === "operation_blocked");
  const reopen = r.writes.sealDocumentWrites(r.writes.documentWriteFence().epoch);
  await assert.rejects(r.writes.runDocumentOperation(async () => { called = true; }), error => error.code === "operation_blocked");
  assert.equal(called, false); reopen(); reopen();
  await r.writes.runDocumentOperation(async operation => { operation.reserve(4); });
  assert.equal(r.writes.documentWriteFence().pending, 0);
});

test("prepare failure propagates through drain without target leak or poisoned retry", async () => {
  const r = sourceTransitionRuntime({ confirm: async () => true }), prepare = gate(); let first = true;
  const app = setup(r, { prepare: () => first ? prepare.promise : Promise.resolve() }), entry = hostEntry(r, "quit");
  app.render(); await turn(); let view = app.render(); view.onTextChange("retain dirty"); view = app.render();
  try {
    const saving = view.onSaveAs("TEMP/copy.cpp"); void saving.catch(() => {}); await turn();
    const exiting = entry.start(); void exiting.catch(() => {}); await turn();
    prepare.reject(new Error("prepare-failed"));
    await assert.rejects(saving, /prepare-failed/); await assert.rejects(exiting, /prepare-failed/);
    assert.equal(app.copies.length, 0); assert.equal(app.releases.includes("target"), false);
    assert.equal(r.writes.documentWriteFence().pending, 0); assert.equal(entry.commands.length, 0);
    assert.equal(r.transitions.sourceTransitionReady(), true); assert.equal(app.render().dirty, true);
    first = false; await app.render().onSaveAs("TEMP/retry.cpp");
    assert.equal(app.copies.length, 1); assert.equal(app.releases.filter(token => token === "target").length, 1);
  } finally { app.unmount(); }
});

test("exit cancellation leaves operation admission open and native failure reopens it for actual Save As", async () => {
  let allow = false, failHost = true;
  const r = sourceTransitionRuntime({ confirm: async () => allow });
  const app = setup(r), entry = hostEntry(r, "quit", { commit: async () => { if (failHost) throw new Error("host-failed"); } });
  app.render(); await turn(); let view = app.render(); view.onTextChange("dirty"); view = app.render();
  try {
    await view.onSaveAs("TEMP/first.cpp"); await assert.rejects(entry.start(), error => error.code === "unsaved");
    assert.equal(entry.commands.length, 0); await app.render().onSaveAs("TEMP/after-cancel.cpp");
    allow = true; await assert.rejects(entry.start(), /host-failed/);
    assert.equal(r.transitions.sourceTransitionReady(), true); await app.render().onSaveAs("TEMP/after-failure.cpp");
    assert.equal(app.copies.length, 3); assert.equal(app.render().dirty, true);
    failHost = false; await entry.start();
    await assert.rejects(app.render().onSave(), error => error.code === "input_pending");
    assert.equal(app.saves.length, 0);
  } finally { app.unmount(); }
});

test("new whole operation during settings prepare invalidates the exit fence even when it finishes before commit", async () => {
  for (const finishBeforeFence of [false, true]) {
    const r = sourceTransitionRuntime(), settings = gate(), prepare = gate();
    const app = setup(r, { prepare: () => prepare.promise }), entry = hostEntry(r, "quit", { settings: () => settings.promise });
    app.render(); await turn(); let saving;
    try {
      const exiting = entry.start(); void exiting.catch(() => {}); await turn();
      saving = app.render().onSaveAs("TEMP/new-operation.cpp"); await turn();
      if (finishBeforeFence) { prepare.resolve(); await saving; }
      settings.resolve(); await assert.rejects(exiting, error => error.code === "changed_during_flush");
      assert.equal(entry.commands.length, 0); assert.equal(r.transitions.sourceTransitionReady(), true);
      prepare.resolve(); await saving; assert.equal(app.copies.length, 1);
    } finally { settings.resolve(); prepare.resolve(); await Promise.allSettled([saving]); app.unmount(); }
  }
});

test("operation drain includes a newly started prepare and nested path queues without waiting on itself", { timeout: 3000 }, async () => {
  const r = sourceTransitionRuntime(), a = gate(), b = gate(); const order = [];
  const first = r.writes.runDocumentOperation(async operation => {
    operation.reserve(8); await a.promise;
    await r.writes.queueDocumentWrite("TEMP/shared.cpp", async () => { operation.check(); order.push("first"); });
  });
  const draining = r.writes.waitDocumentWrites();
  const second = r.writes.runDocumentOperation(async operation => {
    operation.reserve(8); await b.promise;
    await r.writes.queueDocumentWrite("TEMP/shared.cpp", async () => { operation.check(); order.push("second"); });
  });
  let done = false; void draining.then(() => { done = true; });
  a.resolve(); await first; await turn(); assert.equal(done, false);
  b.resolve(); await second; await draining;
  assert.deepEqual(order, ["first", "second"]); assert.equal(r.writes.documentWriteFence().pending, 0);
});

test("confirmed copy success stays successful when final target release fails; source identity/history stay dirty", async () => {
  const r = sourceTransitionRuntime();
  const app = setup(r, { cleanup: async () => { throw Error("release unavailable"); } });
  const warn = console.warn, warnings = []; console.warn = (...args) => warnings.push(args);
  try {
    app.render(); await turn(); let view = app.render(); view.onTextChange("copy snapshot"); view = app.render();
    const before = r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"];
    await view.onSaveAs("TEMP/copy.cpp");
    assert.equal(app.copies.length, 1); assert.equal(app.copies[0].text, "copy snapshot");
    assert.equal(app.releases.filter(token => token === "target").length, 1);
    assert.equal(warnings.length, 1); assert.equal(warnings[0][0], "release Save As target");
    assert.equal(r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"], before);
    assert.equal(app.render().dirty, true); assert.equal(app.render().undoHistoryRef.current.length, 1);
    assert.equal(app.render().draft.filePath, "TEMP/source.cpp"); assert.equal(r.writes.documentWriteFence().pending, 0);
  } finally { console.warn = warn; app.unmount(); }
});

test("copy recovery error survives cleanup failure unchanged and never clears source dirty or baseline", async () => {
  const r = sourceTransitionRuntime();
  const failure = Object.assign(Error("copy recovery required"), { code: "recovery_required", nativeCode: 1176, recovery: ["TEMP/old.bak", "TEMP/new.tmp"] });
  const app = setup(r, { copy: async () => { throw failure; }, cleanup: async () => { throw Error("release failed"); } });
  const warn = console.warn; console.warn = () => {};
  try {
    app.render(); await turn(); let view = app.render(); view.onTextChange("pending copy"); view = app.render();
    const before = r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"];
    await assert.rejects(view.onSaveAs("TEMP/copy.cpp"), error => error === failure && error.nativeCode === 1176 && error.recovery.length === 2);
    assert.equal(app.releases.filter(token => token === "target").length, 1);
    assert.equal(r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"], before);
    assert.equal(app.render().dirty, true); assert.equal(app.render().undoHistoryRef.current.length, 1);
    assert.equal(r.writes.documentWriteFence().pending, 0);
  } finally { console.warn = warn; app.unmount(); }
});

test("unused prepared target releases only itself after source load replacement, without copying stale content", async () => {
  const r = sourceTransitionRuntime(), prepared = gate();
  const app = setup(r, { prepare: () => prepared.promise });
  let saving;
  try {
    app.render(); await turn();
    saving = app.render().onSaveAs("TEMP/copy.cpp"); void saving.catch(() => {}); await turn();
    assert.equal(app.prepares.length, 1);
    const documents = r.documents.useDocumentStore.getState();
    documents.open("TEMP/source.cpp", "new source load", 2, { canonical_path: "TEMP/source.cpp", disk_token: "new-source-token", encoding: "Utf8", newline: "lf" });
    const winner = r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"];
    prepared.resolve(); await assert.rejects(saving, error => error.code === "stale_projection");
    assert.equal(app.copies.length, 0); assert.equal(app.releases.filter(token => token === "target").length, 1);
    assert.ok(!app.releases.includes("new-source-token"));
    assert.equal(r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"], winner);
    assert.equal(r.documents.documentTextUsage().reservations, 0);
  } finally { prepared.resolve(); await Promise.allSettled([saving]); app.unmount(); }
});

test("typed recovery response reaches the real SaveAs error span and full title without substituting cleanup's native code", async () => {
  const bundles = JSON.parse(readFileSync(new URL("../../src-tauri/resources/translations/en_US.json", import.meta.url), "utf8"));
  for (const nativeCode of [32, null]) for (const priorLookupError of [false, true]) {
    const r = sourceTransitionRuntime(), nativeCalls = [];
    const recovery = ["TEMP/public/.luxe-copy-owned.tmp"];
    const detail = "primary operation failed; copy temporary cleanup failed (cleanup native code Some(5)): access denied";
    const typed = tsModuleRuntime({ "./client": { call: async (command, args) => {
      nativeCalls.push([command, args]);
      return { status: "error", code: "recovery_required", message: detail, native_code: nativeCode, recovery };
    } }, "@/locales/i18n": { i18n: { t: (key, values) => (bundles[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, field) => String(values[field])) } } })("src/ipc/text.ts");
    const app = setup(r, { copy: (...args) => typed.saveDocumentCopy(...args) });
    let index = 0, dialogCalls = 0, effectStarted = false; const slots = [];
    const react = { useState(initial) { const at = index++; if (!(at in slots)) slots[at] = initial;
      return [slots[at], next => { slots[at] = typeof next === "function" ? next(slots[at]) : next; }]; },
      useEffect(run) { if (!effectStarted) { effectStarted = true; run(); } } };
    const domain = r.domain;
    const page = tsModuleRuntime({ react,
      "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": new Proxy({}, { get: (_, key) => String(key) }),
      "@tauri-apps/plugin-dialog": { save: async () => { dialogCalls++; return "TEMP/copy.cpp"; } },
      "@/components/common/HoverTooltip": { HoverTooltip: "Tooltip" }, "@/ipc/cppParser": { cppResolveCardSource: async () => { throw Error("prior card lookup unavailable"); } },
      "../SourceCodeView": { SourceCodeView: "Editor", sourceDraftDirty: domain.sourceDraftDirty, sourceDraftCanRestore: domain.sourceDraftCanRestore },
    })("src/views/mtk/isp6s/ImagePane/ParamMapMode.tsx");
    const nodes = (tree, match) => {
      const found = []; const visit = node => { if (!node || typeof node !== "object") return;
        if (match(node)) found.push(node); [node.props?.children].flat(Infinity).forEach(visit); }; visit(tree); return found;
    };
    try {
      app.render(); await turn(); let view = app.render(); view.onTextChange("recoverable draft"); view = app.render();
      const before = r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"];
      const props = { filePath: "TEMP/source.cpp", resolveFilePath: "TEMP/source.cpp", schema: { card_source: { public: {} } }, activeCard: priorLookupError ? "public" : undefined, draft: view.draft,
        onDraftTextChange: view.onTextChange, onSaveDraft: view.onSave, onSaveDraftAs: view.onSaveAs,
        onRestoreDraft: view.onRestore, onUndoDraft: view.onUndo, onRedoDraft: view.onRedo, canUndoDraft: true, canRedoDraft: false };
      const render = () => { index = 0; return page.ParamMapMode(props); };
      const button = nodes(render(), node => node.type === "Button" && node.props["aria-label"] === "另存为新参数文件")[0];
      assert.ok(button); await turn(); await button.props.onClick();
      const expected = new typed.DocumentFileError("recovery_required", detail, nativeCode, recovery).message;
      const visible = priorLookupError ? "prior card lookup unavailable" : expected;
      const message = nodes(render(), node => node.type === "span" && node.props.children === visible)[0];
      assert.ok(message); assert.equal(message.props.title, priorLookupError ? `${visible}\n${expected}` : expected);
      assert.ok(expected.includes(recovery[0])); assert.ok(expected.includes("Do not retry automatically"));
      assert.ok(expected.includes(nativeCode === null ? "unknown" : "32"));
      assert.ok(!expected.includes("cleanup native code"), "unchanged template does not expose auxiliary detail; do not claim it does");
      assert.equal(dialogCalls, 1); assert.equal(app.prepares.length, 1); assert.equal(nativeCalls.length, 1);
      assert.equal(app.releases.filter(token => token === "target").length, 1);
      assert.equal(r.documents.useDocumentStore.getState().sessions["TEMP/source.cpp"], before);
      await turn(); assert.equal(nativeCalls.length, 1, "no automatic UI retry after failure/finally release");
    } finally { app.unmount(); }
  }
});
