import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { sourceTransitionRuntime } from "../helpers/source-transition-runtime.mjs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
function control(r) {
  let value = "1", accepted = "1";
  const buffer = r.input.createSourceInputBuffer(() => ({ value: () => value, pending: () => value !== accepted,
    commit: () => { if (!/^\d+$/.test(value)) return false; accepted = value; return true; } }));
  return { buffer, change(next) { value = next; buffer.changed(); }, cancel() { value = accepted; buffer.reset(); }, get value() { return value; } };
}
function notice(r) {
  let subscribed = false, cleanup;
  const load = tsModuleRuntime({
    react: { useEffect(setup) { if (!subscribed) { subscribed = true; cleanup = setup(); } }, useCallback: fn => fn },
    "@/features/source/inputBuffers": r.input,
    "@/stores/sourceFeedbackStore": { useSourceFeedbackStore: Object.assign(selector => selector(r.feedback.getState()), { getState: r.feedback.getState }) },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "./Toast": { Toast: "Toast" },
  });
  const view = load("src/components/common/SourceInputNotice.tsx").SourceInputNotice;
  return { render: () => view(), dispose() { cleanup?.(); } };
}

test("invalid input blocks navigation with one persistent, dismissible notice and no native dialog", async () => {
  const r = sourceTransitionRuntime(), c = control(r), ui = notice(r); let changed = 0;
  try {
    ui.render(); c.change("20250818是");
    assert.equal(await r.transitions.runSourceNavigation(() => changed++), false);
    assert.equal(changed, 0); assert.equal(r.feedback.getState().notice.reason, "invalid_input");
    assert.deepEqual(r.nativeMessages, []);
    const first = ui.render(); assert.equal(first.type, "Toast"); assert.equal(first.props.duration, 0);
    assert.equal(first.props.dismissLabel, "document.feedback.dismiss");
    assert.equal(first.props.detail, "document.feedback.invalid_input");
    const epoch = r.input.sourceInputEpoch();
    first.props.onClose(); assert.equal(r.feedback.getState().notice, null);
    assert.equal(r.input.sourceInputEpoch(), epoch, "feedback dismissal cannot change the input or its safety receipt");
    assert.equal(await r.transitions.runSourceNavigation(() => changed++), false, "dismissing feedback is not permission to discard input");
    assert.equal(c.value, "20250818是"); assert.equal(changed, 0);
    c.cancel(); assert.equal(r.feedback.getState().notice, null); assert.equal(ui.render(), null);
  } finally { c.buffer.dispose(); ui.dispose(); }
});

test("IME and flush races have different messages, and dirty exit confirmation remains a real native decision", async () => {
  let confirms = 0;
  const r = sourceTransitionRuntime({ confirm: async () => { confirms++; return false; } }), c = control(r);
  try {
    c.buffer.compositionStart();
    assert.equal(await r.transitions.runSourceNavigation(() => assert.fail("must not navigate")), false);
    assert.equal(r.feedback.getState().notice.reason, "composition");
    assert.equal(r.feedback.getState().notice.message, "document.feedback.composition");
    c.cancel(); r.transitions.reportSourceBlocked(new r.input.SourceInputBlocked("changed_during_flush"));
    assert.equal(r.feedback.getState().notice.reason, "changed_during_flush");
    assert.equal(r.feedback.getState().notice.message, "document.feedback.changed_during_flush");
    const store = r.documents.useDocumentStore;
    store.getState().open("D:/A.h", "old", 1); store.getState().edit("D:/A.h", "dirty", 0);
    await assert.rejects(r.transitions.runSourceExit(async () => {}, async () => assert.fail("must not exit")), error => error.code === "unsaved");
    assert.equal(confirms, 1); assert.deepEqual(r.nativeMessages, []);
  } finally { c.buffer.dispose(); }
});

test("guarded async actions wait for a valid ACK while passive clicks bypass only the click guard", async () => {
  const r = sourceTransitionRuntime(), ui = notice(r); let value = "1", accepted = "1", finish, mutations = 0;
  const b = r.input.createSourceInputBuffer(() => ({ value: () => value, pending: () => value !== accepted,
    commit: () => new Promise(resolve => { finish = () => { accepted = value; resolve(true); }; }) }));
  try {
    ui.render(); value = "2"; b.changed();
    const waiting = r.transitions.runSourceNavigation(() => mutations++);
    assert.equal(r.transitions.sourceTransitionReady(), false); assert.equal(r.feedback.getState().notice.reason, "settling");
    assert.equal(ui.render().props.kind, "info");
    let stopped = 0;
    for (const attribute of ["[data-source-input-passive]", "[data-source-input-barrier]"]) {
      r.transitions.protectSourceClick({ target: { closest: selector => selector.includes(attribute) ? {} : null },
        preventDefault() { stopped++; }, stopPropagation() { stopped++; } });
    }
    assert.equal(stopped, 0); assert.equal(mutations, 0);
    finish(); assert.equal(await waiting, true); assert.equal(mutations, 1);
    assert.equal(r.feedback.getState().notice, null); assert.deepEqual(r.nativeMessages, []);
  } finally { b.dispose(); ui.dispose(); }
});

test("one control completing cannot hide another invalid control; completion subscriptions clean up", async () => {
  const r = sourceTransitionRuntime(), a = control(r), b = control(r), ui = notice(r);
  try {
    ui.render(); a.change("bad"); b.change("also bad");
    await r.transitions.runSourceNavigation(() => {}); const id = r.feedback.getState().notice.id;
    a.change("2"); assert.equal(await a.buffer.flush(), true); assert.equal(r.feedback.getState().notice.id, id);
    b.cancel(); assert.equal(r.feedback.getState().notice, null);
    ui.dispose(); r.transitions.reportSourceBlocked(new r.input.SourceInputBlocked("composition"));
    const retained = r.feedback.getState().notice; a.cancel(); assert.equal(r.feedback.getState().notice, retained);
  } finally { a.buffer.dispose(); b.buffer.dispose(); ui.dispose(); }
});

test("stale dismiss handlers and successful old actions cannot close a newer failure notice", async () => {
  const r = sourceTransitionRuntime(), ui = notice(r);
  try {
    r.transitions.reportSourceBlocked(new Error("first failure")); const old = ui.render();
    r.transitions.reportSourceBlocked(new Error("new failure")); const current = r.feedback.getState().notice;
    old.props.onClose(); assert.equal(r.feedback.getState().notice, current);
    const allowed = await r.transitions.runSourceNavigation(() => r.transitions.reportSourceBlocked(new Error("nested failure")));
    assert.equal(allowed, true); assert.equal(r.feedback.getState().notice.message, "nested failure");
    ui.render().props.onClose(); assert.equal(r.feedback.getState().notice, null);
    let dismissOwn, capturedIgnored = false;
    r.transitions.reportSourceBlocked(new Error("owned save failure"), dismiss => { dismissOwn = dismiss; });
    r.transitions.reportSourceBlocked(new r.input.SourceInputBlocked("invalid_input"), () => { capturedIgnored = true; });
    assert.equal(capturedIgnored, false, "an ignored input notice cannot take ownership of a different file failure");
    r.transitions.reportSourceBlocked(new Error("newer file failure")); dismissOwn();
    assert.equal(r.feedback.getState().notice.message, "newer file failure");
  } finally { ui.dispose(); }
});

test("background selection and ordinary input completion do not hide or replace a file recovery error", async () => {
  const r = sourceTransitionRuntime(), c = control(r), ui = notice(r);
  try {
    ui.render(); r.transitions.reportSourceBlocked(new Error("recovery_required: D:/old.bak\nD:/new.tmp"));
    const error = r.feedback.getState().notice;
    c.change("bad"); assert.equal(r.transitions.sourceTransitionReady({ feedback: false }), false);
    assert.equal(r.feedback.getState().notice, error);
    assert.equal(r.transitions.sourceTransitionReady(), false);
    assert.equal(r.feedback.getState().notice, error, "an input hint cannot replace recovery paths");
    c.cancel(); assert.equal(r.feedback.getState().notice, error, "non-input diagnostics persist until explicit action");
    assert.equal(await r.transitions.runSourceNavigation(() => {}), true);
    assert.equal(r.feedback.getState().notice, error, "an unrelated successful navigation cannot acknowledge a file failure");
    assert.deepEqual(r.nativeMessages, []);
    const source = readFileSync(new URL("../../src/services/imageSyncService.ts", import.meta.url), "utf8");
    assert.match(source, /sourceTransitionReady\(\{ feedback: false \}\)/);
  } finally { c.buffer.dispose(); ui.dispose(); }
});

test("persistent Toast exposes a passive dismiss button without auto-dismiss and cleans up both timed stages when used transiently", () => {
  const effects = [], timers = new Map(), frames = new Map(); let next = 0, closed = 0;
  const load = tsModuleRuntime({ react: { useState: () => [true, () => {}], useEffect: setup => effects.push(setup) },
    "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": { Dismiss16Regular: "Dismiss" } },
    { requestAnimationFrame(fn) { const id = ++next; frames.set(id, fn); return id; }, cancelAnimationFrame: id => frames.delete(id),
      setTimeout(fn) { const id = ++next; timers.set(id, fn); return id; }, clearTimeout: id => timers.delete(id) });
  const Toast = load("src/components/common/Toast.tsx").Toast;
  const tree = Toast({ kind: "error", title: "Input", detail: "Retained", duration: 0, dismissLabel: "Dismiss", onClose: () => closed++ });
  const cleanups = effects.splice(0).map(setup => setup());
  assert.equal(timers.size, 0); assert.equal(tree.props["data-source-input-passive"], true);
  const button = tree.props.children[0].props.children[1]; assert.equal(button.type, "Button"); assert.equal(button.props["aria-label"], "Dismiss");
  button.props.onClick(); assert.equal(closed, 1); cleanups.forEach(cleanup => cleanup?.()); assert.equal(frames.size, 0);
  Toast({ kind: "info", title: "Timed", onClose: () => closed++, duration: 10 });
  const transient = effects.splice(0).map(setup => setup()), [id, expire] = [...timers][0]; timers.delete(id); expire();
  assert.equal(timers.size, 1, "fade-out owns its own bounded cleanup timer"); transient.forEach(cleanup => cleanup?.());
  assert.equal(timers.size, 0); assert.equal(closed, 1);
});

test("all feedback and field messages are localized and interpolate real field labels in all five languages", async () => {
  const { createInstance } = createRequire(import.meta.url)("i18next");
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const bundle = JSON.parse(readFileSync(new URL(`../../src-tauri/resources/translations/${locale}.json`, import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: locale, fallbackLng: false, resources: { [locale]: { translation: bundle } } });
    for (const key of ["feedback.title", "feedback.dismiss", "feedback.invalid_input", "feedback.composition", "feedback.settling", "feedback.changed_during_flush", "input.invalid_number", "input.field_error"]) {
      const name = "document." + key; assert.ok(bundle[name]); assert.notEqual(i18n.t(name), name);
    }
    const field = i18n.t("document.input.invalid_number", { label: "FLOW" }); assert.ok(field.includes("FLOW")); assert.ok(!field.includes("{{"));
  }
});
