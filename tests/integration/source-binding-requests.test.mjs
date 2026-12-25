import test from "node:test";
import assert from "node:assert/strict";
import { chartBindingRuntime } from "../helpers/chart-binding-runtime.mjs";
const row = (line = 1, value = "1") => ({ label: "Base", id: "row", path: "base", values: [value], fields: [{ path: "base", line, index: 0, value }] });
function props() {
  return { filePath: "current-read", sourceDraftText: "int value = 1;", onSourceDraftTextChange: () => true,
    rows: [row()], midCurve: { marker: "original-mid" }, b2dCurve: { marker: "original-b2d" },
    b2dCorrCurve: { marker: "original-corr" }, source: { path: "weight", rows: [row()] } };
}
function bindingEntries(kind, name) { return [{ id: kind === "bv" ? "Base" : kind === "mid" ? "midX1" : "weightTable", path: name }]; }
function complete(card, start, name) {
  for (const pending of card.pending.slice(start)) {
    if (pending.name === "bv") pending.resolve([row(name === "old" ? 1 : 2, name)]);
    else if (pending.name === "mtwv") pending.resolve({ path: name, rows: [row(name === "old" ? 1 : 2, name)] });
    else pending.resolve({ marker: `${pending.name}-${name}` });
  }
}
const snapshot = card => {
  const { rows, mid, b2d, corr, source, path, bvPaths, midPaths, loading, message } = card.output;
  return { rows, mid, b2d, corr, source, path, bvPaths, midPaths, loading, message };
};
for (const kind of ["bv", "mid", "mtwv"]) {
  test(`${kind}: no current read capability cannot start a binding loader against an empty path`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render({ ...props(), filePath: "" });
    const setters = card.changes.length;
    await card.output.apply(bindingEntries(kind, "unready"));
    assert.equal(card.pending.length, 0); assert.equal(card.changes.length, setters);
  });
  test(`${kind}: real current-origin binding loader still applies matching source fields`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props());
    const request = card.output.apply(bindingEntries(kind, "selected")); card.render(); assert.equal(card.output.loading, true);
    complete(card, 0, "selected"); await request; card.render();
    assert.equal(card.output.loading, false); assert.ok(card.output.message);
    if (kind === "mid") { assert.equal(card.output.mid.marker, "mid-selected"); assert.equal(card.output.b2d.marker, "b2d-selected"); assert.equal(card.output.corr.marker, "corr-selected"); }
    else assert.equal(card.output.rows[0].values[0], "selected");
  });
  for (const change of ["peer-structural-text", "undo-redo-text", "new-handle", "projection-generation", "published-fields"]) {
    test(`${kind}: ${change} invalidates the actual pending request before it can write any local result/message/loading`, async t => {
      const card = chartBindingRuntime(kind); t.after(() => card.unmount()); let p = props(); card.render(p);
      const request = card.output.apply(bindingEntries(kind, "old")); card.render();
      if (change === "peer-structural-text") p = { ...p, sourceDraftText: "int other = 9;\nint value = 1;" };
      if (change === "undo-redo-text") p = { ...p, sourceDraftText: "restored different revision text" };
      if (change === "new-handle") p = { ...p, filePath: "new-read" };
      if (change === "projection-generation") p = { ...p, onSourceDraftTextChange: () => true };
      if (change === "published-fields") p = { ...p, rows: [row(2)], midCurve: { marker: "fresh-mid" },
        b2dCurve: { marker: "fresh-b2d" }, b2dCorrCurve: { marker: "fresh-corr" }, source: { path: "fresh", rows: [row(2)] } };
      card.render(p); const before = snapshot(card), setters = card.changes.length;
      complete(card, 0, "old"); await request; card.render();
      assert.deepEqual(snapshot(card), before); assert.equal(card.changes.length, setters, "stale resolve/finally must make no setter call");
    });
  }
  for (const outcome of ["resolve", "reject"]) test(`${kind}: closing hides the panel and prevents ${outcome} from adopting an abandoned request`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props());
    card.output.open(); card.render(); const request = card.output.apply(bindingEntries(kind, "old")); card.render();
    card.output.close(); card.render(); const before = snapshot(card), setters = card.changes.length;
    if (outcome === "resolve") complete(card, 0, "old"); else card.pending[0].reject(new Error("old panel error"));
    await request; card.render(); assert.deepEqual(snapshot(card), before); assert.equal(card.changes.length, setters);
  });
  test(`${kind}: two same-source requests resolving in reverse order permit only latest adoption`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props());
    const first = card.output.apply(bindingEntries(kind, "first")); const secondStart = card.pending.length;
    const second = card.output.apply(bindingEntries(kind, "second"));
    complete(card, secondStart, "second"); await second; card.render(); const adopted = snapshot(card), setters = card.changes.length;
    for (const pending of card.pending.slice(0, secondStart)) {
      if (pending.name === "bv") pending.resolve([row(1, "old")]);
      else if (pending.name === "mtwv") pending.resolve({ path: "old", rows: [row(1, "old")] });
      else pending.resolve({ marker: "old" });
    }
    await first; card.render(); assert.deepEqual(snapshot(card), adopted); assert.equal(card.changes.length, setters);
  });
  test(`${kind}: a rejected read from an old projection cannot publish an error or clear the new projection's state`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); const p = props(); card.render(p);
    const old = card.output.apply(bindingEntries(kind, "old"));
    card.render({ ...p, onSourceDraftTextChange: () => true, sourceDraftText: "int other = 9;\nint value = 1;" });
    const before = snapshot(card), setters = card.changes.length;
    card.pending[0].reject(new Error("wrong projection error")); await old; card.render();
    assert.deepEqual(snapshot(card), before); assert.equal(card.changes.length, setters);
  });
  test(`${kind}: close then reopen on the same source accepts only the new panel request`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props()); card.output.open(); card.render();
    const old = card.output.apply(bindingEntries(kind, "old")), oldCount = card.pending.length;
    card.output.close(); card.render(); card.output.open(); card.render();
    const current = card.output.apply(bindingEntries(kind, "current")); complete(card, oldCount, "current"); await current; card.render();
    const before = snapshot(card), setters = card.changes.length;
    for (const p of card.pending.slice(0, oldCount)) p.reject(new Error("abandoned panel")); await old; card.render();
    assert.deepEqual(snapshot(card), before); assert.equal(card.changes.length, setters);
  });
  test(`${kind}: an old rejection/finally cannot clear a newer pending request's loading or message`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props());
    const first = card.output.apply(bindingEntries(kind, "first")); const nextStart = card.pending.length;
    const second = card.output.apply(bindingEntries(kind, "second")); card.render(); assert.equal(card.output.loading, true);
    const setters = card.changes.length; card.pending[0].reject(new Error("obsolete failure")); await first; card.render();
    assert.equal(card.output.loading, true); assert.equal(card.output.message, null); assert.equal(card.changes.length, setters);
    complete(card, nextStart, "second"); await second; card.render(); assert.equal(card.output.loading, false); assert.ok(card.output.message);
  });
  test(`${kind}: current failure is visible and a later matching request can recover`, async t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); card.render(props());
    const first = card.output.apply(bindingEntries(kind, "first")); card.pending[0].reject(new Error("current failure")); await first; card.render();
    assert.equal(card.output.message, "current failure"); assert.equal(card.output.loading, false);
    const start = card.pending.length, next = card.output.apply(bindingEntries(kind, "recovered")); complete(card, start, "recovered"); await next; card.render();
    assert.notEqual(card.output.message, "current failure"); assert.equal(card.output.loading, false);
  });
  for (const outcome of ["resolve", "reject"]) test(`${kind}: unmount rejects ${outcome} before every local setter`, async () => {
    const card = chartBindingRuntime(kind); card.render(props()); const request = card.output.apply(bindingEntries(kind, "old"));
    card.unmount(); const setters = card.changes.length;
    if (outcome === "resolve") complete(card, 0, "old"); else card.pending[0].reject(new Error("unmounted"));
    await request; assert.equal(card.changes.length, setters); assert.equal(card.changes.some(c => c.afterUnmount), false);
  });
  test(`${kind}: an already captured apply callback cannot start another request after source/projection changed`, t => {
    const card = chartBindingRuntime(kind); t.after(() => card.unmount()); const p = props(); card.render(p); const oldApply = card.output.apply;
    card.render({ ...p, filePath: "new-read", onSourceDraftTextChange: () => true }); const setters = card.changes.length;
    void oldApply(bindingEntries(kind, "old")); assert.equal(card.pending.length, 0); assert.equal(card.changes.length, setters);
  });
}

test("MainT BV and MID binding requests share the actual card's latest-request sequence", async t => {
  const card = chartBindingRuntime("bv"); t.after(() => card.unmount()); card.render(props());
  const bv = card.output.applyBv(bindingEntries("bv", "old"));
  const midStart = card.pending.length, mid = card.output.applyMid(bindingEntries("mid", "latest"));
  complete(card, midStart, "latest"); await mid; card.render(); const before = snapshot(card), setters = card.changes.length;
  card.pending[0].resolve([row(1, "old")]); await bv; card.render();
  assert.deepEqual(snapshot(card), before); assert.equal(card.changes.length, setters);
});
