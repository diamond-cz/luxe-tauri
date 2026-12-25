import assert from "node:assert/strict";
import test from "node:test";
import { loadAppLifecycle, sourceTransitionRuntime } from "../helpers/source-transition-runtime.mjs";

const turn = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

function inputControl(runtime) {
  let pending = false;
  const buffer = runtime.input.createSourceInputBuffer(() => ({ value: () => "pending", pending: () => pending, commit: () => false }));
  return { buffer, change() { pending = true; buffer.changed(); }, reset() { pending = false; buffer.reset(); } };
}

test("hide waits for the existing settings queue before issuing the original native command", async () => {
  const runtime = sourceTransitionRuntime(), gate = deferred(), calls = [];
  const lifecycle = loadAppLifecycle(runtime, { call: async command => { calls.push(command); },
    flushStateNow: async () => { calls.push("flush"); await gate.promise; } });
  const hiding = lifecycle.hideMainWindow(); await turn();
  assert.deepEqual(calls, ["flush"]);
  gate.resolve(); await hiding; assert.deepEqual(calls, ["flush", "hide_main_window"]);
  assert.equal(runtime.transitions.sourceTransitionReady(), true, "hide does not seal the app like quit");
});

test("hide refuses composing or rejected input before settings flush", async () => {
  for (const composing of [false, true]) {
    const runtime = sourceTransitionRuntime(), control = inputControl(runtime), calls = [];
    const lifecycle = loadAppLifecycle(runtime, { call: async name => { calls.push(name); }, flushStateNow: async () => { calls.push("flush"); } });
    try {
      if (composing) control.buffer.compositionStart(); else control.change();
      await assert.rejects(lifecycle.hideMainWindow(), error => error.code === "invalid_input");
      assert.deepEqual(calls, []);
      control.reset(); await lifecycle.hideMainWindow(); assert.deepEqual(calls, ["flush", "hide_main_window"]);
    } finally { control.buffer.dispose(); }
  }
});

test("hide revalidates the input epoch after flush even if late input becomes clean", async () => {
  const runtime = sourceTransitionRuntime(), control = inputControl(runtime), gate = deferred(), calls = [];
  const lifecycle = loadAppLifecycle(runtime, { call: async name => { calls.push(name); }, flushStateNow: () => gate.promise });
  try {
    const hiding = lifecycle.hideMainWindow(); await turn(); control.change(); control.reset(); gate.resolve();
    await assert.rejects(hiding, error => error.code === "changed_during_flush"); assert.deepEqual(calls, []);
  } finally { control.buffer.dispose(); }
});

test("hide preserves flush/native errors and can retry without creating a second lifecycle state", async () => {
  for (const failingPort of ["flush", "native"]) {
    const runtime = sourceTransitionRuntime(), calls = [], diagnostic = new Error(`${failingPort}-failed`); let fail = true;
    const lifecycle = loadAppLifecycle(runtime, {
      flushStateNow: async () => { calls.push("flush"); if (fail && failingPort === "flush") throw diagnostic; },
      call: async name => { calls.push(name); if (fail && failingPort === "native") throw diagnostic; },
    });
    await assert.rejects(lifecycle.hideMainWindow(), error => error === diagnostic);
    assert.deepEqual(calls, failingPort === "flush" ? ["flush"] : ["flush", "hide_main_window"]);
    fail = false; await lifecycle.hideMainWindow();
    assert.deepEqual(calls.slice(-2), ["flush", "hide_main_window"]);
  }
});
