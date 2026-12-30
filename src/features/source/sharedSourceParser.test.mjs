import test from "node:test";
import assert from "node:assert/strict";
import { tsModuleRuntime } from "../../../tests/helpers/ts-module-runtime.mjs";
const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const snapshot = (filePath = "D:/AE.h", version = 1, text = "int x = 1;") => ({ filePath, sessionId: 7, version, text });
function harness() {
  const calls = [], releases = [], waits = [];
  const create = tsModuleRuntime({}, { setTimeout(fn, ms) { waits.push({ fn, ms }); return waits.length; } })("src/features/source/sharedSourceParser.ts").createSharedSourceParser;
  const parser = create(input => new Promise((resolve, reject) => calls.push({ input, resolve, reject })), result => releases.push(result));
  return { parser, calls, releases, waits };
}

test("same immutable canonical revision has one parse and ref-counted ownership, not a completed result cache", async () => {
  const h = harness(), a = h.parser.acquire(snapshot()), b = h.parser.acquire(snapshot());
  assert.equal(h.calls.length, 1); h.calls[0].resolve({ handle: "shared" });
  assert.equal(await a.result, await b.result);
  a.release(); a.release(); assert.deepEqual(h.releases, []);
  b.release(); assert.deepEqual(h.releases, [{ handle: "shared" }]);
  const again = h.parser.acquire(snapshot()); assert.equal(h.calls.length, 2);
  h.calls[1].resolve({ handle: "new" }); await again.result; again.release();
  assert.deepEqual(h.releases, [{ handle: "shared" }, { handle: "new" }]);
});

test("different documents serialize against the one native admission slot and canceled queued revisions never invoke", async () => {
  const h = harness(), a = h.parser.acquire(snapshot("D:/AE.h"));
  const obsolete = h.parser.acquire(snapshot("D:/Tone.h", 1)); obsolete.release(); assert.equal(await obsolete.result, null);
  const b = h.parser.acquire(snapshot("D:/Tone.h", 2));
  assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ handle: "ae" }); await a.result; await tick();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].input.filePath, "D:/Tone.h"); assert.equal(h.calls[1].input.version, 2);
  h.calls[1].resolve({ handle: "tone" }); await b.result; a.release(); b.release();
  assert.deepEqual(h.releases, [{ handle: "ae" }, { handle: "tone" }]);
});

test("last-owner cancellation cannot authorize an old result for a same-key remount or remove its fresh entry", async () => {
  const h = harness(), old = h.parser.acquire(snapshot()); old.release();
  const fresh = h.parser.acquire(snapshot()); assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ handle: "old" }); assert.equal(await old.result, null); await tick();
  assert.deepEqual(h.releases, [{ handle: "old" }]); assert.equal(h.calls.length, 2);
  const peer = h.parser.acquire(snapshot()); assert.equal(h.calls.length, 2);
  h.calls[1].resolve({ handle: "fresh" }); assert.equal(await fresh.result, await peer.result);
  fresh.release(); assert.equal(h.releases.length, 1); peer.release(); assert.equal(h.releases.length, 2);
});

test("one departed reader does not cancel native work required by a surviving reader", async () => {
  const h = harness(), a = h.parser.acquire(snapshot()), b = h.parser.acquire(snapshot());
  a.release(); h.calls[0].resolve({ handle: "survivor" });
  assert.equal((await b.result).handle, "survivor"); assert.deepEqual(h.releases, []);
  await a.result; b.release(); assert.deepEqual(h.releases, [{ handle: "survivor" }]);
});

test("parse failure rejects shared readers without poisoning a later acquisition", async () => {
  const h = harness(), a = h.parser.acquire(snapshot()), b = h.parser.acquire(snapshot());
  const checked = Promise.all([assert.rejects(a.result, /parse failed/), assert.rejects(b.result, /parse failed/)]);
  h.calls[0].reject(Error("parse failed")); await checked; a.release(); b.release();
  const next = h.parser.acquire(snapshot()); assert.equal(h.calls.length, 2);
  h.calls[1].resolve({ handle: "recovered" }); await next.result; next.release(); assert.deepEqual(h.releases, [{ handle: "recovered" }]);
});

test("the 32-entry budget counts canceled native work as well as queued/live owners", async () => {
  const h = harness(), leases = [];
  const running = h.parser.acquire(snapshot("D:/0.h")); running.release();
  for (let i = 1; i < 32; i++) leases.push(h.parser.acquire(snapshot(`D:/${i}.h`)));
  assert.throws(() => h.parser.acquire(snapshot("D:/overflow.h")), /budget/);
  leases.forEach(lease => lease.release()); await Promise.all(leases.map(lease => lease.result));
  h.calls[0].resolve({ handle: "canceled" }); assert.equal(await running.result, null);
  assert.equal(h.calls.length, 1); assert.deepEqual(h.releases, [{ handle: "canceled" }]);
  const recovered = h.parser.acquire(snapshot("D:/new.h")); h.calls[1].resolve({ handle: "new" }); await recovered.result; recovered.release();
});

test("native congestion retry is bounded and a canceled last owner stops further retry invokes", async () => {
  const h = harness(), lease = h.parser.acquire(snapshot());
  h.calls[0].reject(Object.assign(Error("busy"), { code: "parse_busy", retryAfterMs: 120 })); await tick();
  assert.equal(h.waits.length, 1); assert.equal(h.waits[0].ms, 120);
  lease.release(); h.waits[0].fn(); assert.equal(await lease.result, null); assert.equal(h.calls.length, 1);
  assert.deepEqual(h.releases, []);
});
