import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../../../tests/helpers/load-pure-ts.mjs";
const input = await loadPureTsModule(new URL("./inputBuffers.ts", import.meta.url));

function control(commit) {
  const state = { value: "old", accepted: "old", commits: 0 };
  const buffer = input.createSourceInputBuffer(() => ({
    value: () => state.value,
    pending: () => state.value !== state.accepted,
    commit: () => { state.commits++; return commit ? commit(state) : (state.accepted = state.value, true); },
  }));
  return { state, buffer, change(value) { state.value = value; buffer.changed(); } };
}
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

test("registry observes uncommitted input even when the accepted document is clean", async () => {
  const c = control();
  try {
    c.change("new");
    assert.equal(c.state.accepted, "old");
    assert.equal(input.sourceInputBufferCount(), 1);
    await input.flushSourceInputs();
    assert.equal(c.state.accepted, "new");
    assert.equal(c.state.commits, 1);
    await input.flushSourceInputs();
    assert.equal(c.state.commits, 1);
  } finally { c.buffer.dispose(); }
  assert.equal(input.sourceInputBufferCount(), 0);
});

test("any unfinished IME composition refuses the entire barrier without partial commits", async () => {
  const a = control(), b = control();
  try {
    a.change("a"); b.buffer.compositionStart(); b.change("中文");
    await assert.rejects(input.flushSourceInputs(), error => error.code === "composition");
    assert.equal(a.state.commits + b.state.commits, 0);
    assert.equal(b.state.value, "中文");
    b.buffer.compositionEnd();
    await input.flushSourceInputs();
    assert.equal(b.state.accepted, "中文");
  } finally { a.buffer.dispose(); b.buffer.dispose(); }
});

test("Enter, blur and barrier share one asynchronous ACK; Escape cannot re-commit", async () => {
  const ack = deferred(); const c = control(() => ack.promise);
  try {
    c.change("new");
    const enter = c.buffer.flush(); const blur = c.buffer.flush(); const barrier = input.flushSourceInputs();
    assert.equal(enter, blur);
    assert.equal(c.state.commits, 1);
    ack.resolve(true);
    assert.equal(await enter, true); await barrier;
    c.state.value = c.state.accepted; c.buffer.reset();
    assert.equal(await c.buffer.flush(), true);
    assert.equal(c.state.commits, 1);
  } finally { c.buffer.dispose(); }
});

test("changed input during ACK is retained and prevents navigation", async () => {
  const ack = deferred(); const c = control(() => ack.promise);
  try {
    c.change("submitted");
    const barrier = input.flushSourceInputs();
    c.change("newer");
    ack.resolve(true);
    await assert.rejects(barrier, error => error.code === "invalid_input");
    assert.equal(c.state.value, "newer");
    assert.equal(c.state.accepted, "old");
  } finally { c.buffer.dispose(); }
});

test("late ACK after Escape/dispose does not authorize a transition", async () => {
  const ack = deferred(); const c = control(() => ack.promise);
  c.change("submitted"); const barrier = input.flushSourceInputs();
  c.state.value = "old"; c.buffer.reset(); c.buffer.dispose(); ack.resolve(true);
  await assert.rejects(barrier, error => error.code === "invalid_input");
  assert.equal(input.sourceInputBufferCount(), 0);
});

test("invalid input and thrown/rejected commits fail closed without dropping the value", async () => {
  for (const commit of [() => false, () => { throw Error("stale"); }, () => Promise.reject(Error("stale"))]) {
    const c = control(commit);
    try {
      c.change("invalid");
      await assert.rejects(input.flushSourceInputs(), error => error.code === "invalid_input");
      assert.equal(c.state.value, "invalid");
      assert.equal(c.state.accepted, "old");
    } finally { c.buffer.dispose(); }
  }
});

test("a new registration during an awaited ACK invalidates the barrier", async () => {
  const ack = deferred(); const a = control(() => ack.promise), b = control();
  try {
    a.change("a"); const barrier = input.flushSourceInputs();
    b.change("b"); ack.resolve(true);
    await assert.rejects(barrier, error => error.code === "changed_during_flush");
    assert.equal(b.state.commits, 0);
  } finally { a.buffer.dispose(); b.buffer.dispose(); }
});

test("UI action receipts fence no-op/resolved ACKs after dispose, reset, input, or source projection replacement", async () => {
  let callback = () => {}, projection = ["1", callback];
  const buffer = input.createSourceInputBuffer(() => ({ value: () => "1", pending: () => false, commit: () => true, projection }));
  for (const invalidate of [() => buffer.dispose(), () => buffer.reset(), () => buffer.changed(),
    () => { projection = ["4", callback]; }, () => { callback = () => {}; projection = ["4", callback]; }]) {
    const currentAction = buffer.actionReceipt(); const ack = buffer.flush(); invalidate();
    assert.equal(await ack, true); assert.equal(currentAction(), false);
  }
  const a = buffer.actionReceipt(), b = buffer.actionReceipt();
  assert.equal(a(), true); assert.equal(b(), true);
  buffer.dispose(); assert.equal(a(), false); assert.equal(b(), false);
});

test("a void callback is not an acceptance receipt", async () => {
  const c = control(() => undefined);
  try {
    c.change("unaccepted");
    await assert.rejects(input.flushSourceInputs(), error => error.code === "invalid_input");
    assert.equal(c.state.value, "unaccepted"); assert.equal(c.state.accepted, "old");
  } finally { c.buffer.dispose(); }
});

test("flush invokes commit before another input event and supports explicit edits after undo", async () => {
  const c = control();
  try {
    c.change("first"); const first = c.buffer.flush();
    assert.equal(c.state.accepted, "first");
    await first;
    // The control receives an undo projection, then a fresh user edit of the same text.
    c.state.accepted = "old"; c.state.value = "old"; c.buffer.reset();
    c.change("first"); await input.flushSourceInputs();
    assert.equal(c.state.accepted, "first");
    assert.equal(c.state.commits, 2);
  } finally { c.buffer.dispose(); }
});
