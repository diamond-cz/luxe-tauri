import assert from "node:assert/strict";
import test from "node:test";
import { loadPureTsModule } from "../../../tests/helpers/load-pure-ts.mjs";
const m = await loadPureTsModule(new URL("./sourcePatches.ts", import.meta.url));

test("batch patches apply atomically to exact UTF-8 ranges and retain Chinese/emoji text", () => {
  const text = "中文😀 a=1; b=2;\r\n";
  const bytes = prefix => new TextEncoder().encode(prefix).length;
  const one = bytes(text.slice(0, text.indexOf("1"))), two = bytes(text.slice(0, text.indexOf("2")));
  const transaction = { sessionId: 9, revision: 12, patches: [
    { startUtf8: two, endUtf8: two + 1, expectedText: "2", text: "200" },
    { startUtf8: one, endUtf8: one + 1, expectedText: "1", text: "100" },
  ] };
  assert.equal(m.applySourcePatches(text, transaction, 9, 12), "中文😀 a=100; b=200;\r\n");
  transaction.patches[0].expectedText = "wrong";
  assert.throws(() => m.applySourcePatches(text, transaction, 9, 12), /token-mismatch/);
  assert.equal(text, "中文😀 a=1; b=2;\r\n");
});

test("stale identity/revision, overlapping ranges and split UTF-8 characters fail before any change", () => {
  const transaction = { sessionId: 1, revision: 2, patches: [{ startUtf8: 0, endUtf8: 3, expectedText: "中", text: "x" }] };
  assert.throws(() => m.applySourcePatches("中文", transaction, 2, 2), /stale/);
  assert.throws(() => m.applySourcePatches("中文", transaction, 1, 3), /stale/);
  assert.throws(() => m.applySourcePatches("中文", { ...transaction, patches: [{ ...transaction.patches[0], endUtf8: 1 }] }, 1, 2), /boundary/);
  assert.throws(() => m.applySourcePatches("中文", { ...transaction, patches: [...transaction.patches, ...transaction.patches] }, 1, 2), /range/);
});

test("legacy full-text field adapters preserve origin identity and surrogate boundaries", () => {
  for (const [before, after] of [["中文😀=1", "中文😀=2"], ["a😀b", "a😁b"], ["a😁b", "a😁xyzb"], ["abc", "abc"], ["", "😀"]]) {
    const transaction = m.sourceTextTransaction(before, after, 4, 8);
    assert.equal(m.applySourcePatches(before, transaction, 4, 8), after);
  }
});
