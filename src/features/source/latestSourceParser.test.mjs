import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../../../tests/helpers/load-pure-ts.mjs";
const { latestSourceParser } = await loadPureTsModule(new URL("./latestSourceParser.ts", import.meta.url));

test("slow parses retain one active and only the newest pending snapshot", async () => {
  const calls = [], gates = [], released = [];
  const queue = latestSourceParser(input => new Promise(resolve => { calls.push(input); gates.push(resolve); }), output => released.push(output));
  const first = queue.load("first");
  const pending = Array.from({ length: 100 }, (_, i) => queue.load(`next-${i}`));
  assert.deepEqual(calls, ["first"]);
  assert.ok((await Promise.all(pending.slice(0, -1))).every(value => value === null));
  gates.shift()("obsolete-handle"); assert.equal(await first, null);
  assert.deepEqual(released, ["obsolete-handle"]); assert.deepEqual(calls, ["first", "next-99"]);
  gates.shift()("latest-handle"); assert.equal(await pending.at(-1), "latest-handle");
});

test("unmount cancellation releases late handles and failures do not poison the next parse", async () => {
  let resolve;
  const released = [];
  const queue = latestSourceParser(() => new Promise(done => { resolve = done; }), output => released.push(output));
  const first = queue.load("source"); queue.cancel(); resolve("late");
  assert.equal(await first, null); assert.deepEqual(released, ["late"]);
  let fails = true;
  const retry = latestSourceParser(async () => { if (fails) throw new Error("parse-error"); return "ok"; }, () => {});
  await assert.rejects(retry.load("broken"), /parse-error/); fails = false;
  assert.equal(await retry.load("valid"), "ok");
});
