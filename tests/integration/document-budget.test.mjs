import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
import { loadSourceModule } from "../helpers/source-transition-runtime.mjs";
const domain = await loadPureTsModule(new URL("../../src/features/source/documentSession.ts", import.meta.url));
const patches = await loadPureTsModule(new URL("../../src/features/source/sourcePatches.ts", import.meta.url));
const module = loadSourceModule("../../src/stores/documentStore.ts", {
  "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches,
});
const create = limits => module.createDocumentStore(limits);
const baseline = disk_token => ({ canonical_path: disk_token, disk_token, encoding: "Utf8", newline: "lf" });

test("logical budget charges all current/saved/initial/past/future values once, not each aliasing holder", () => {
  const r = create(), state = () => r.useDocumentStore.getState();
  state().open("A", "aa", 1); state().open("B", "aa", 1);
  assert.equal(r.documentTextUsage().bytes, 4);
  state().edit("A", "bb", 0); const snapshot = state().sessions.A.draft;
  state().saved("A", snapshot); state().edit("A", "ccc", 1);
  assert.equal(r.documentTextUsage().bytes, 14);
  state().travel("A", "undo"); assert.equal(r.documentTextUsage().bytes, 14);
  const release = r.retainDocumentSnapshot(snapshot);
  assert.equal(r.documentTextUsage().bytes, 14); release(); release();
  assert.equal(r.documentTextUsage().reservations, 0);
  // This deliberately measures content-deduplicated logical payload, not allocation identity/heap.
  assert.equal(domain.retainedDocumentTextBytes([state().sessions.A], [["aa", "bb", "ccc"]]), 14);
});

test("over-budget expansion is atomic; only a successful fit evicts clean unmounted state and releases its token", () => {
  const r = create({ textBytes: 12 }), retired = [], state = () => r.useDocumentStore.getState();
  r.configureDocumentReleases(token => retired.push(token));
  state().open("A", "aa", 1, baseline("A")); const reader = r.retainDocument("A");
  state().edit("A", "bb", 0); state().open("B", "cc", 1, baseline("B"));
  const before = state().sessions;
  assert.throws(() => state().edit("A", "dddd", 1), error => error.code === "capacity");
  assert.equal(state().sessions, before); assert.deepEqual(retired, []);
  state().edit("A", "ee", 1);
  assert.equal(state().sessions.B, undefined); assert.deepEqual(retired, ["B"]);
  assert.equal(r.documentTextUsage().bytes, 12); assert.equal(state().sessions.A.past.length, 2);
  assert.throws(() => state().open("C", "ff", 1), error => error.code === "capacity");
  assert.equal(state().sessions.A.draft.text, "ee"); reader();
  assert.throws(() => state().open("C", "ff", 1), error => error.code === "capacity");
});

test("mounted clean sessions are protected; rejected replacements do not retire their disk baseline", () => {
  const r = create({ textBytes: 8 }), retired = [], state = () => r.useDocumentStore.getState();
  r.configureDocumentReleases(token => retired.push(token));
  state().open("A", "aa", 1, baseline("A")); state().open("B", "bb", 1, baseline("B"));
  const reader = r.retainDocument("A"); state().open("C", "cc", 1, baseline("C"));
  assert.ok(state().sessions.A); assert.equal(state().sessions.B, undefined); assert.deepEqual(retired, ["B"]);
  const before = state().sessions;
  assert.throws(() => state().edit("A", "dddd", 0), error => error.code === "capacity");
  assert.equal(state().sessions, before); assert.deepEqual(retired, ["B"]); reader();
});

test("single-text limit rejects field patches before joining the replacement and preserves the complete prior session", () => {
  const r = create({ textBytes: 100, singleTextBytes: 6 }), state = () => r.useDocumentStore.getState();
  state().open("A", "abc", 1); const before = state().sessions.A;
  const transaction = { sessionId: before.draft.sessionId, revision: 0,
    patches: [{ startUtf8: 0, endUtf8: 1, expectedText: "a", text: "1234" }] };
  assert.throws(() => state().patch("A", transaction), error => error.code === "capacity");
  assert.equal(state().sessions.A, before);
  assert.throws(() => state().edit("A", "abcd", 0), error => error.code === "capacity");
  assert.equal(state().sessions.A, before);
});

test("reserved save snapshots survive redo pruning without double charge and make later ACK admission safe", () => {
  const r = create({ textBytes: 12 }), state = () => r.useDocumentStore.getState();
  state().open("A", "a", 1); state().edit("A", "bb", 0); const writing = state().sessions.A.draft;
  const release = r.retainDocumentSnapshot(writing);
  state().travel("A", "undo"); state().edit("A", "ccc", 2);
  assert.deepEqual(state().sessions.A.future, []); assert.equal(r.documentTextUsage().bytes, 12);
  assert.throws(() => state().edit("A", "dddd", 3), error => error.code === "capacity");
  state().saved("A", writing); release();
  assert.equal(state().sessions.A.draft.text, "ccc"); assert.equal(state().sessions.A.draft.savedText, "bb");
  assert.equal(domain.sourceDraftDirty(state().sessions.A.draft), true); assert.equal(r.documentTextUsage().bytes, 12);
});

test("snapshot/load leases protect clean owners until actual settle, not merely reader cleanup", () => {
  const r = create({ sessions: 1 }), state = () => r.useDocumentStore.getState();
  state().open("A", "a", 1); const reader = r.retainDocument("A"), ticket = state().beginLoad("A");
  reader(); assert.equal(r.documentSessionResourceCounts().loads, 0); assert.equal(r.documentTextUsage().reservations, 1);
  assert.throws(() => state().open("B", "b", 1), /session-limit/);
  state().settleLoad("A", ticket.generation); assert.equal(r.documentTextUsage().reservations, 0);
  const release = r.retainDocumentSnapshot(state().sessions.A.draft);
  assert.throws(() => state().open("B", "b", 1), /session-limit/);
  release(); state().open("B", "b", 1); assert.equal(state().sessions.A, undefined);
});

test("reservation admission is bounded and all idempotent releases restore capacity", () => {
  const r = create(), state = r.useDocumentStore.getState(); state.open("A", "a", 1);
  const releases = Array.from({ length: 64 }, () => r.retainDocumentSnapshot(r.useDocumentStore.getState().sessions.A.draft));
  assert.throws(() => r.retainDocumentSnapshot(r.useDocumentStore.getState().sessions.A.draft), error => error.code === "capacity");
  assert.equal(r.documentTextUsage().bytes, 2); releases.forEach(release => { release(); release(); });
  assert.equal(r.documentTextUsage().reservations, 0);
});
