import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../../../tests/helpers/load-pure-ts.mjs";
const m = await loadPureTsModule(new URL("./documentSession.ts", import.meta.url));

test("revision is monotonic through field transactions and undo back to the saved baseline", () => {
  let s = m.openDocument("AE.cpp", "int x = 1;\r\n", 1);
  s = m.editDocument(s, "int x = 2;\n", 0);
  assert.equal(s.draft.version, 1);
  assert.ok(m.sourceDraftDirty(s.draft));
  s = m.travelDocument(s, "undo");
  assert.equal(s.draft.version, 2);
  assert.equal(m.sourceDraftDirty(s.draft), false);
  s = m.travelDocument(s, "redo");
  assert.equal(s.draft.version, 3);
  assert.equal(m.serializeSourceText(s.draft), "int x = 2;\r\n");
  assert.throws(() => m.editDocument(s, "obsolete", 1), /stale/);
});

test("reimport keeps dirty text and history; clean reload advances revision", () => {
  const opened = m.openDocument("AE.cpp", "a", 1);
  const edited = m.editDocument(opened, "b", 0);
  assert.equal(m.openDocument("AE.cpp", "disk", 2, edited), edited);
  const saved = m.acknowledgeDocumentSave(edited, edited.draft);
  const reloaded = m.openDocument("AE.cpp", "disk", 2, saved);
  assert.equal(reloaded.draft.text, "disk");
  assert.ok(reloaded.draft.version > saved.draft.version);
});

test("save R acknowledges only R while R+1 stays dirty; old-load replies are ignored", () => {
  let s = m.editDocument(m.openDocument("AE.cpp", "a", 1), "b", 0);
  const writing = s.draft;
  s = m.editDocument(s, "c", 1);
  s = m.acknowledgeDocumentSave(s, writing);
  assert.equal(s.draft.text, "c");
  assert.equal(s.draft.savedText, "b");
  assert.ok(m.sourceDraftDirty(s.draft));
  assert.equal(m.acknowledgeDocumentSave(s, { ...writing, loadVersion: 99 }), s);
});

test("save acknowledgements cannot cross an evicted and reopened session incarnation", () => {
  const old = m.openDocument("AE.cpp", "old", 1);
  const reopened = m.openDocument("AE.cpp", "new", 1);
  assert.notEqual(old.draft.sessionId, reopened.draft.sessionId);
  assert.equal(m.acknowledgeDocumentSave(reopened, old.draft, "old-token"), reopened);
});

test("history is bounded and edits retain UTF-16 text without rewriting it", () => {
  let s = m.openDocument("Tone.cpp", "中文😀", 1);
  for (let i = 0; i < 150; i++) s = m.editDocument(s, `中文😀${i}`, s.draft.version);
  assert.equal(s.past.length, m.DOCUMENT_HISTORY_STEPS);
  assert.equal(s.draft.text, "中文😀149");
  s = m.editDocument(s, "x".repeat(m.DOCUMENT_HISTORY_BYTES), s.draft.version);
  s = m.editDocument(s, "small", s.draft.version);
  assert.equal(s.past.length, 0);
});
