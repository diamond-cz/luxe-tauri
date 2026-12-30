import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const canonical = "C:/TEMP/公开/source.cpp", alias = "C:/TEMP/公开/./source.cpp";
function harness(limits) {
  let owner;
  const mounts = [], calls = [], resolutions = [], opens = [], saves = [], parses = [], releases = [], handleReleases = [], prepares = [], copies = [];
  const timers = new Map(); let timerId = 0, tokenId = 0;
  const react = {
    useState(initial) { const at = owner.index++, mount = owner; if (!(at in mount.slots)) mount.slots[at] = typeof initial === "function" ? initial() : initial;
      return [mount.slots[at], next => { mount.slots[at] = typeof next === "function" ? next(mount.slots[at]) : next; }]; },
    useRef(initial) { return owner.slots[owner.index++] ??= { current: initial }; },
    useCallback(fn, deps) { const at = owner.index++, old = owner.slots[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) owner.slots[at] = { deps, fn };
      return owner.slots[at].fn; },
    useEffect(fn, deps) { const at = owner.index++, old = owner.effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) { old?.cleanup?.(); owner.effects[at] = { deps, pending: fn }; } },
  };
  const call = (command, args) => {
    calls.push([command, args]);
    if (command === "resolve_document_file") return new Promise(resolve => resolutions.push({ path: args.path,
      resolve(path = canonical) { resolve({ status: "ok", value: { canonical_path: path } }); },
      fail(code = "io") { resolve({ status: "error", code, message: "fixture resolve failure" }); } }));
    if (command === "open_document_file") return new Promise(resolve => opens.push({ path: args.path,
      resolve(text = "int x = 1;\n", path = canonical) { const disk_token = `token-${++tokenId}`; resolve({ status: "ok", value: { text, canonical_path: path, disk_token, encoding: "Utf8", newline: "lf" } }); return disk_token; } }));
    if (command === "release_document_file") { releases.push(args.diskToken); return Promise.resolve(); }
    if (command === "save_document_file") return new Promise(resolve => saves.push({ ...args, resolve() { resolve({ status: "ok", value: { disk_token: `saved-${++tokenId}` } }); } }));
    if (command === "parse_source_snapshot") return new Promise(resolve => parses.push({ ...args, resolve(handle = "fixture-handle", overrides = {}) { resolve({ status: "ok", value: { document_id: args.documentId, session_id: args.sessionId, revision: args.revision, handle, ...overrides } }); } }));
    if (command === "release_source_snapshot") { handleReleases.push(args.handle); return Promise.resolve(); }
    if (command === "prepare_document_copy") { prepares.push(args.path); return Promise.resolve({ status: "ok", value: { canonical_path: args.path === alias ? canonical : args.path, target_token: "copy-target", exists: args.path === alias } }); }
    if (command === "save_document_copy") { copies.push(args); return Promise.resolve(args.targetToken === "copy-target" && prepares.at(-1) === alias
      ? { status: "error", code: "same_source", message: "use Save" } : { status: "ok", value: null }); }
    if (command === "cpp_clear_cache") return Promise.resolve();
    throw Error("Unmocked native command " + command);
  };
  const imports = { react, "./client": { call }, "@/locales/i18n": { i18n: { t: key => key } } };
  const load = tsModuleRuntime(imports, { setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); } });
  const factory = load("src/stores/documentStore.ts"), store = limits ? factory.createDocumentStore(limits) : factory;
  imports["@/stores/documentStore"] = { ...store, useDocumentStore: Object.assign(selector => selector(store.useDocumentStore.getState()), { getState: store.useDocumentStore.getState }) };
  const { useSourceDraft } = load("src/hooks/useSourceDraft.ts");
  const mount = () => {
    const state = { index: 0, slots: [], effects: [] };
    const api = {
      render(path = canonical, revision = 1) { owner = state; owner.index = 0; const view = useSourceDraft(path, revision);
        state.effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } }); return view; },
      unmount() { state.effects.forEach(effect => effect.cleanup?.()); state.effects = []; state.slots = []; },
    };
    mounts.push(api); return api;
  };
  return { mount, store: store.useDocumentStore, usage: store.documentTextUsage, counts: store.documentSessionResourceCounts,
    retain: store.retainDocument, calls, resolutions, opens, saves, parses, releases, handleReleases, prepares, copies,
    runTimers() { const work = [...timers.values()]; timers.clear(); work.forEach(fn => fn()); },
    dispose() { mounts.forEach(mount => mount.unmount()); },
  };
}
async function open(h, mount, path = canonical, revision = 1, text) {
  mount.render(path, revision); h.resolutions.at(-1).resolve(); await tick(); h.opens.at(-1).resolve(text); await tick(); return mount.render(path, revision);
}

test("complete real hook/store/typed IPC: concurrent absolute/dot/relative aliases resolve before one shared text load", async () => {
  const h = harness(), a = h.mount(), b = h.mount();
  try {
    a.render(canonical); b.render("./source.cpp"); assert.equal(h.opens.length, 0); assert.equal(h.usage().reservations, 2);
    h.resolutions[0].resolve(); h.resolutions[1].resolve(); await tick();
    assert.equal(h.opens.length, 1); assert.equal(h.counts().readers, 2); assert.equal(h.usage().reservations, 1);
    h.opens[0].resolve(); await tick();
    let left = a.render(canonical), right = b.render("./source.cpp");
    assert.equal(h.usage().reservations, 0, "the shared load reservation has settled");
    assert.equal(left.draft, right.draft); assert.equal(right.displayPath, "./source.cpp"); assert.equal(right.draft.filePath, canonical);
    assert.equal(right.chartPath, canonical); assert.equal(right.resolvePath, canonical);
    assert.equal(left.onTextChange("accepted via A"), true); right = b.render("./source.cpp");
    assert.equal(right.draft.text, "accepted via A"); right.onUndo(); left = a.render(canonical); assert.equal(left.dirty, false);
    left.onRedo(); assert.equal(b.render("./source.cpp").draft.text, "accepted via A");
    assert.equal(Object.keys(h.store.getState().sessions).length, 1);
    assert.equal(h.usage().reservations, 1, "mounted dirty parse retains its own snapshot, not a duplicate load");
  } finally { h.dispose(); assert.equal(h.usage().reservations, 0); }
});

test("early resolution/read cancellation cannot starve peers; last departure revokes only its generation and releases its lease", async () => {
  const h = harness(), a = h.mount(), b = h.mount();
  try {
    a.render(alias); b.render(canonical); a.unmount();
    h.resolutions[0].resolve(); h.resolutions[1].resolve(); await tick(); assert.equal(h.opens.length, 1);
    const c = h.mount(); c.render(alias); h.resolutions[2].resolve(); await tick(); b.unmount();
    assert.equal(h.opens.length, 1); h.opens[0].resolve("survivor"); await tick(); assert.equal(c.render(alias).draft.text, "survivor");
    c.render(alias, 2); h.resolutions[3].resolve(); await tick(); c.unmount();
    assert.equal(h.usage().reservations, 1, "canceled read retains its captured source until actual settle");
    const oldToken = h.opens[1].resolve("departed"); await tick(); assert.ok(h.releases.includes(oldToken));
    assert.equal(h.store.getState().sessions[canonical].draft.text, "survivor"); assert.deepEqual(h.counts(), { readers: 0, loads: 0 });
    const d = h.mount(); const fresh = await open(h, d, alias, 3, "fresh"); assert.equal(fresh.draft.text, "fresh");
    assert.equal(h.usage().reservations, 0);
  } finally { h.dispose(); }
});

test("changing display alias revokes an unresolved route and never publishes the old reply under the new alias", async () => {
  const h = harness(), a = h.mount();
  try {
    a.render(alias); assert.equal(a.render("TEMP/new-alias.cpp").draft, null);
    h.resolutions[0].resolve(); h.resolutions[1].resolve("TEMP/new-target.cpp"); await tick();
    assert.equal(h.opens.length, 1); assert.equal(h.opens[0].path, "TEMP/new-alias.cpp");
    h.opens[0].resolve("new target", "TEMP/new-target.cpp"); await tick();
    const view = a.render("TEMP/new-alias.cpp"); assert.equal(view.draft.filePath, "TEMP/new-target.cpp");
    assert.equal(view.displayPath, "TEMP/new-alias.cpp"); assert.equal(h.store.getState().sessions[canonical], undefined);
  } finally { h.dispose(); }
});

test("resolve/open canonical mismatch rejects adoption and releases only the produced lease; next explicit import recovers", async () => {
  const h = harness(), a = h.mount();
  try {
    a.render(alias); h.resolutions[0].resolve(); await tick(); const token = h.opens[0].resolve("wrong target", "TEMP/other.cpp"); await tick();
    assert.equal(a.render(alias).draft, null); assert.match(a.render(alias).error, /conflict/); assert.deepEqual(h.releases, [token]); assert.equal(h.usage().reservations, 0);
    const recovered = await open(h, a, alias, 2, "correct"); assert.equal(recovered.draft.filePath, canonical); assert.equal(h.opens.length, 2);
  } finally { h.dispose(); }
});

test("alias is re-resolved on remount/reimport; mounted retarget/missing source preserve its original dirty session and disk binding", async () => {
  const h = harness(), a = h.mount();
  try {
    let view = await open(h, a, alias); view.onTextChange("dirty"); view = a.render(alias);
    const session = h.store.getState().sessions[canonical];
    a.render(alias, 2); h.resolutions.at(-1).resolve("TEMP/redirected.cpp"); await tick();
    assert.equal(a.render(alias, 2).draft, session.draft); assert.match(a.render(alias, 2).error, /conflict/); assert.equal(h.opens.length, 1);
    a.render(alias, 3); h.resolutions.at(-1).fail(); await tick(); assert.equal(a.render(alias, 3).draft, session.draft); assert.match(a.render(alias, 3).error, /io/);
    const saving = a.render(alias, 3).onSave(); await tick(); assert.equal(h.saves[0].path, canonical); h.saves[0].resolve(); await saving;
    a.unmount(); a.render(alias, 4); h.resolutions.at(-1).resolve("TEMP/redirected.cpp"); await tick();
    assert.equal(h.opens.at(-1).path, alias); h.opens.at(-1).resolve("new target", "TEMP/redirected.cpp"); await tick();
    assert.equal(a.render(alias, 4).draft.filePath, "TEMP/redirected.cpp"); assert.ok(h.store.getState().sessions[canonical]);
  } finally { h.dispose(); }
});

test("dirty alias reimport shares history; save R ACK cannot clean peer R+1; stale patch provenance is rejected", async () => {
  const h = harness(), a = h.mount(), b = h.mount();
  try {
    let left = await open(h, a); left.onTextChange("R"); left = a.render();
    b.render(alias, 900); h.resolutions.at(-1).resolve(); await tick(); let right = b.render(alias, 900);
    assert.equal(h.opens.length, 1); assert.equal(right.draft.sessionId, left.draft.sessionId);
    const old = { sessionId: left.draft.sessionId, revision: left.draft.version, patches: [{ startUtf8: 0, endUtf8: 1, expectedText: "R", text: "old" }] };
    const saving = left.onSave(); await tick(); assert.equal(h.saves[0].contents, "R"); right.onTextChange("R+1");
    h.saves[0].resolve(); await saving; right = b.render(alias, 900);
    assert.equal(right.draft.text, "R+1"); assert.equal(right.draft.savedText, "R"); assert.equal(right.dirty, true); assert.equal(right.undoHistoryRef.current.length, 2);
    assert.equal(right.onPatch(old), false); assert.equal(a.render().draft.text, "R+1");
  } finally { h.dispose(); }
});

test("AE chart and independent bcompare readers share one dirty snapshot and one native parse lease", async () => {
  const h = harness(), chart = h.mount(), comparison = h.mount();
  try {
    const first = await open(h, chart, canonical);
    comparison.render(alias); h.resolutions.at(-1).resolve(); await tick(); comparison.render(alias);
    assert.equal(first.onTextChange("int x = 27;\n"), true);
    chart.render(canonical); comparison.render(alias); h.runTimers();
    assert.equal(h.parses.length, 1, "the process-wide native parser admits only one complete source, so duplicate owners must coalesce");
    h.parses[0].resolve("shared-dirty-handle"); await tick();
    assert.equal(chart.render(canonical).chartPath, "shared-dirty-handle");
    assert.equal(comparison.render(alias).chartPath, "shared-dirty-handle");
    comparison.unmount();
    assert.deepEqual(h.handleReleases, [], "one reader cannot revoke the chart's handle");
    assert.equal(chart.render(canonical).chartPath, "shared-dirty-handle");
    const saving = chart.render(canonical).onSave(); await tick();
    assert.equal(h.saves[0].contents, "int x = 27;\n");
    h.saves[0].resolve(); await saving; chart.render(canonical); await tick();
    assert.deepEqual(h.handleReleases, ["shared-dirty-handle"]);
    assert.equal(chart.render(canonical).chartPath, canonical);
  } finally { h.dispose(); }
});

test("parse uses canonical document/session/revision and obsolete alias handle is released after its reservation settles", async () => {
  const h = harness(), a = h.mount();
  try {
    let view = await open(h, a, alias); view.onTextChange("dirty"); view = a.render(alias); h.runTimers();
    assert.equal(h.parses[0].documentId, canonical); assert.equal(h.parses[0].sessionId, view.draft.sessionId); assert.equal(h.usage().reservations, 1);
    a.unmount(); assert.equal(h.usage().reservations, 1); h.parses[0].resolve("late-alias-handle"); await tick();
    assert.ok(h.handleReleases.includes("late-alias-handle")); assert.equal(h.usage().reservations, 0);
    a.render(alias); h.resolutions.at(-1).resolve(); await tick(); a.render(alias); h.runTimers();
    h.parses[1].resolve("wrong-document", { document_id: alias }); await tick();
    assert.equal(a.render(alias).tempReady, false); assert.ok(h.handleReleases.includes("wrong-document"));
    a.render(alias).onTextChange("new revision"); a.render(alias); h.runTimers();
    h.parses[2].resolve("valid-canonical-handle"); await tick(); assert.equal(a.render(alias).chartPath, "valid-canonical-handle");
  } finally { h.dispose(); }
});

test("pre-existing split dirty records are preserved rather than rekeyed, merged or choosing a winner", async () => {
  const h = harness(), a = h.mount();
  try {
    h.store.getState().open(alias, "old", 1, { canonical_path: canonical, disk_token: "legacy", encoding: "Utf8", newline: "lf" });
    h.store.getState().edit(alias, "legacy dirty", 0); h.store.getState().open(canonical, "canonical", 1); h.store.getState().edit(canonical, "canonical dirty", 0);
    const before = h.store.getState().sessions;
    a.render(alias); h.resolutions[0].resolve(); await tick();
    assert.equal(a.render(alias).draft, null); assert.match(a.render(alias).error, /conflict/); assert.equal(h.store.getState().sessions, before); assert.equal(h.opens.length, 0);
  } finally { h.dispose(); }
});

test("capacity rejection preserves protected dirty/history, releases unadopted baseline and never falls back to raw-key sessions", async () => {
  const h = harness({ sessions: 1 }), a = h.mount();
  try {
    h.store.getState().open("TEMP/protected.cpp", "before", 1); h.store.getState().edit("TEMP/protected.cpp", "protected dirty", 0);
    const before = h.store.getState().sessions;
    a.render(alias); h.resolutions[0].resolve(); await tick(); const token = h.opens[0].resolve(); await tick();
    assert.equal(h.store.getState().sessions, before); assert.match(a.render(alias).error, /capacity/); assert.deepEqual(h.releases, [token]); assert.equal(h.usage().reservations, 0);
  } finally { h.dispose(); }
});

test("unresolved requests use bounded reservations until actual resolution settles even after cancellation", async () => {
  const h = harness();
  try {
    for (let i = 0; i < 65; i++) { const mount = h.mount(); mount.render(`TEMP/${i}.cpp`); mount.unmount(); }
    assert.equal(h.resolutions.length, 64); assert.equal(h.usage().reservations, 64); assert.equal(h.opens.length, 0);
    h.resolutions.forEach(request => request.resolve()); await tick(); assert.equal(h.usage().reservations, 0); assert.deepEqual(h.counts(), { readers: 0, loads: 0 });
  } finally { h.dispose(); }
});

test("typed SaveAs passes canonical source lease, preserves same-source rejection and never retargets or cleans source", async () => {
  const h = harness(), a = h.mount();
  try {
    let view = await open(h, a, alias); view.onTextChange("copy dirty"); view = a.render(alias); const before = h.store.getState().sessions[canonical];
    await assert.rejects(view.onSaveAs(alias), error => error.code === "same_source"); assert.ok(h.releases.includes("copy-target"));
    await view.onSaveAs("TEMP/new-copy.cpp");
    assert.equal(h.copies.at(-1).sourceToken, before.baseline.disk_token); assert.equal(h.copies.at(-1).contents, "copy dirty");
    assert.equal(h.store.getState().sessions[canonical], before); assert.equal(a.render(alias).draft.filePath, canonical); assert.equal(a.render(alias).dirty, true);
  } finally { h.dispose(); }
});

test("C1-P2 fresh remount can enter a new resolved target for both canonical-equal and dot display paths", async () => {
  const next = "C:/TEMP/公开/new-target.cpp";
  for (const requested of [canonical, alias]) {
    const h = harness(), oldReader = h.mount(), fresh = h.mount();
    try {
      let view = await open(h, oldReader, requested, 1, "old target");
      assert.equal(view.onTextChange("old dirty"), true); oldReader.render(requested);
      const retained = h.store.getState().sessions[canonical];
      const oldToken = retained.baseline.disk_token;
      assert.deepEqual(retained.past, ["old target"]);
      oldReader.unmount();
      fresh.render(requested); h.resolutions.at(-1).resolve(next); await tick();
      assert.equal(h.opens.length, 2, `${requested}: a self-bound old canonical session is not a raw split`);
      assert.equal(fresh.render(requested).error, null);
      const nextToken = h.opens[1].resolve("new target", next); await tick();
      view = fresh.render(requested);
      assert.equal(view.draft.filePath, next); assert.equal(view.draft.text, "new target");
      assert.notEqual(view.draft.sessionId, retained.draft.sessionId);
      assert.equal(h.store.getState().sessions[canonical], retained, "old dirty/history/baseline object is not merged or replaced");
      assert.equal(retained.baseline.disk_token, oldToken); assert.deepEqual(retained.past, ["old target"]);
      assert.equal(h.store.getState().sessions[next].baseline.disk_token, nextToken);
      assert.ok(!h.releases.includes(oldToken)); assert.ok(!h.releases.includes(nextToken));
      assert.equal(h.usage().reservations, 0);
    } finally { h.dispose(); assert.deepEqual(h.counts(), { readers: 0, loads: 0 }); }
  }
});

test("C1-P2 fresh readers share the new target while the mounted old canonical reader still rejects retarget", async () => {
  const h = harness(), mounted = h.mount(), a = h.mount(), b = h.mount();
  const next = "C:/TEMP/公开/new-target.cpp";
  try {
    let view = await open(h, mounted, canonical, 1, "old target");
    view.onTextChange("old dirty"); mounted.render(canonical);
    const old = h.store.getState().sessions[canonical], oldToken = old.baseline.disk_token;
    a.render(canonical); b.render(alias);
    h.resolutions.at(-1).resolve(next); h.resolutions.at(-2).resolve(next); await tick();
    assert.equal(h.opens.length, 2, "two fresh routes join one in-flight read for B");
    assert.equal(a.render(canonical).error, null); assert.equal(b.render(alias).error, null);
    assert.equal(h.counts().readers, 3, "both fresh readers join B without releasing the mounted A reader");
    mounted.render(canonical, 2); h.resolutions.at(-1).resolve(next); await tick();
    assert.match(mounted.render(canonical, 2).error, /conflict/);
    assert.equal(mounted.render(canonical, 2).draft, old.draft);
    a.unmount(); const token = h.opens[1].resolve("new target", next); await tick();
    view = b.render(alias); assert.equal(view.draft.filePath, next); assert.equal(view.draft.text, "new target");
    assert.equal(h.store.getState().sessions[canonical], old); assert.ok(!h.releases.includes(oldToken)); assert.ok(!h.releases.includes(token));
    const saving = mounted.render(canonical, 2).onSave(); await tick();
    assert.equal(h.saves[0].path, canonical); assert.equal(h.saves[0].expectedDiskToken, oldToken);
    assert.equal(h.saves[0].contents, "old dirty"); h.saves[0].resolve(); await saving;
    assert.equal(h.store.getState().sessions[next].baseline.disk_token, token);
    assert.deepEqual(h.store.getState().sessions[canonical].past, ["old target"]);
  } finally { h.dispose(); assert.equal(h.usage().reservations, 0); }
});

test("C1-P2 real legacy split and unproven raw records still block without dropping either dirty history", async () => {
  const next = "C:/TEMP/公开/new-target.cpp";
  for (const baselinePath of [next, undefined, "C:/TEMP/公开/unrelated.cpp"]) {
    const h = harness(), reader = h.mount();
    try {
      const baseline = baselinePath ? { canonical_path: baselinePath, disk_token: "legacy-token", encoding: "Utf8", newline: "lf" } : undefined;
      h.store.getState().open(canonical, "raw initial", 1, baseline);
      h.store.getState().edit(canonical, "raw dirty", 0);
      h.store.getState().open(next, "next initial", 1, { canonical_path: next, disk_token: "next-token", encoding: "Utf8", newline: "lf" });
      h.store.getState().edit(next, "next dirty", 0);
      const before = h.store.getState().sessions;
      reader.render(canonical); h.resolutions.at(-1).resolve(next); await tick();
      assert.match(reader.render(canonical).error, /conflict/);
      assert.equal(reader.render(canonical).draft, null); assert.equal(h.opens.length, 0);
      assert.equal(h.store.getState().sessions, before);
      assert.deepEqual(before[canonical].past, ["raw initial"]); assert.deepEqual(before[next].past, ["next initial"]);
      assert.deepEqual(h.releases, []); assert.equal(h.usage().reservations, 0);
    } finally { h.dispose(); }
  }
});

test("C1-P2 fresh retarget still checks actual open binding and a split that appears during the shared read", async () => {
  const next = "C:/TEMP/公开/new-target.cpp";
  for (const failure of ["mismatch", "split"]) {
    const h = harness(), oldReader = h.mount(), fresh = h.mount();
    try {
      let view = await open(h, oldReader, canonical, 1, "old initial");
      view.onTextChange("old dirty"); oldReader.render(canonical);
      const old = h.store.getState().sessions[canonical]; oldReader.unmount();
      fresh.render(canonical); h.resolutions.at(-1).resolve(next); await tick();
      assert.equal(h.opens.length, 2);
      if (failure === "split") {
        h.store.getState().open(alias, "split initial", 1, { canonical_path: next, disk_token: "split-token", encoding: "Utf8", newline: "lf" });
        h.store.getState().edit(alias, "split dirty", 0);
      }
      const before = h.store.getState().sessions;
      const unused = h.opens[1].resolve("unadopted", failure === "mismatch" ? "C:/TEMP/wrong.cpp" : next); await tick();
      assert.match(fresh.render(canonical).error, /conflict/); assert.equal(fresh.render(canonical).draft, null);
      assert.equal(h.store.getState().sessions, before); assert.equal(before[canonical], old);
      assert.ok(h.releases.includes(unused)); assert.ok(!h.releases.includes(old.baseline.disk_token));
      assert.equal(h.usage().reservations, 0); assert.equal(h.counts().loads, 0);
    } finally { h.dispose(); }
  }
});

test("case-distinct canonical paths and hard-link-like different paths are not guessed equivalent", async () => {
  const h = harness(), a = h.mount(), b = h.mount();
  try {
    a.render("TEMP/A.cpp"); b.render("TEMP/a.cpp"); h.resolutions[0].resolve("TEMP/A.cpp"); h.resolutions[1].resolve("TEMP/a.cpp"); await tick();
    h.opens[0].resolve("same bytes", "TEMP/A.cpp"); h.opens[1].resolve("same bytes", "TEMP/a.cpp"); await tick();
    assert.notEqual(a.render("TEMP/A.cpp").draft.sessionId, b.render("TEMP/a.cpp").draft.sessionId); assert.equal(Object.keys(h.store.getState().sessions).length, 2);
  } finally { h.dispose(); }
});

test("actual ImagePane binding effect keeps display alias separate from resolved disk and immutable parse identity", async () => {
  const text = readFileSync(new URL("../../src/views/mtk/isp6s/ImagePane/ImagePane.tsx", import.meta.url), "utf8");
  const ast = ts.createSourceFile("ImagePane.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let effect;
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0].getText(ast).includes("onSourceEditorBindingChange?.(toneSource.draft")) effect = node.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(ast); assert.ok(effect);
  const code = ts.transpileModule(`return (${effect.getText(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const h = harness(), a = h.mount();
  const bind = toneSource => {
    let result;
    const globals = { toneSource, filePath: alias, importRevision: 1, toneMode: true,
      onSourceEditorBindingChange: binding => { result = binding; }, handleToneSourceJump() {}, handleSourceJump() {} };
    new Function(...Object.keys(globals), code)(...Object.values(globals))(); return result;
  };
  try {
    assert.equal(bind(a.render(alias)), null); h.resolutions[0].resolve(); await tick(); h.opens[0].resolve(); await tick();
    let binding = bind(a.render(alias)); assert.equal(binding.filePath, alias); assert.equal(binding.resolveFilePath, canonical);
    assert.equal(binding.onTextChange("edited through actual binding"), true);
    binding = bind(a.render(alias)); assert.equal(binding.resolveFilePath, null); h.runTimers();
    h.parses[0].resolve("actual-binding-handle"); await tick(); binding = bind(a.render(alias));
    assert.equal(binding.resolveFilePath, "actual-binding-handle"); assert.equal(binding.text, "edited through actual binding");
    assert.equal(h.store.getState().sessions[canonical].draft.sessionId, binding.sessionId);
  } finally { h.dispose(); }
});
