import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadPureTsModule } from "../../../../../tests/helpers/load-pure-ts.mjs";
import { tsModuleRuntime } from "../../../../../tests/helpers/ts-module-runtime.mjs";

const expressions = await loadPureTsModule(new URL("./columnExpressions.ts", import.meta.url));
const storage = tsModuleRuntime()("src/features/mtk/isp6s/imageTable/columnStorage.ts");
const fixture = JSON.parse(readFileSync(new URL("../../../../../tests/fixtures/image-column-baseline.json", import.meta.url), "utf8"));

test("complete original module golden: recognition, dependencies and rendered text", () => {
  assert.equal(fixture.base, "0947f22d586b7715dbea1a2fcda55cdb6fc819f2");
  for (const row of fixture.cases) {
    const lookup = key => fixture.values[key] ?? "-";
    assert.deepEqual(expressions.recognizeImageColumnSource(row.source, new Set(["A", "B"]), "delta"), row.recognition, row.source);
    assert.deepEqual(expressions.recognizeImageColumnSource(row.source, new Set(["A", "B"]), "aeGain"), row.aeGainRecognition, row.source);
    assert.deepEqual(expressions.imageColumnSourceKeys(row.source), row.keys, row.source);
    assert.equal(expressions.customImageColumnText(row.source, lookup), row.text, row.source);
    // Syntax is now compiled before lookup. For valid ASTs preserve evaluation
    // order, duplicate lookups and missing-field short circuit, not just the text.
    let compiled;
    try { compiled = expressions.compileImageColumnSource(row.source); } catch { continue; }
    const calls = [];
    assert.equal(expressions.evaluateImageColumnSource(compiled, key => { calls.push(key); return lookup(key); }), row.text, row.source);
    assert.deepEqual(calls, row.calls, row.source);
  }
});

test("AST compilation, evaluation and ordered dependency keys are separate reusable operations", () => {
  for (const source of ["=log2(A/B)+max(A,B)", '=list(join(A,"|",B),A,list(B,A))', "=--A+-B", "A", ""]) {
    const compiled = expressions.compileImageColumnSource(source);
    const before = structuredClone(compiled);
    assert.deepEqual(expressions.compiledImageColumnSourceKeys(compiled), expressions.imageColumnSourceKeys(source));
    assert.equal(expressions.evaluateImageColumnSource(compiled, key => fixture.values[key] ?? "-"), expressions.customImageColumnText(source, key => fixture.values[key] ?? "-"));
    expressions.evaluateImageColumnSource(compiled, () => "3");
    assert.deepEqual(compiled, before);
  }
  // Deliberate old persisted-formula quirks, not grammar extensions.
  assert.equal(expressions.recognizeImageColumnSource("=abs(A,B)", new Set()).recognized, false);
  assert.equal(expressions.evaluateImageColumnSource(expressions.compileImageColumnSource("=abs(A,B)"), key => fixture.values[key]), "8");
  assert.deepEqual(expressions.imageColumnSourceKeys("=A+"), ["A"]);
  assert.throws(() => expressions.compileImageColumnSource("=A+"));
});

test("existing length/token budgets bound nesting without rejecting formerly legal inputs", () => {
  assert.equal(expressions.IMAGE_COLUMN_FORMULA_MAX_LENGTH, 256);
  assert.equal(expressions.IMAGE_COLUMN_FORMULA_MAX_TOKENS, 64);
  const good = ["=A" + " ".repeat(255), "=" + "(".repeat(31) + "A" + ")".repeat(31), "=" + "-".repeat(63) + "A"];
  // Trailing whitespace is trimmed by the public source API, so use internal spaces for the length boundary.
  good.push("=" + " ".repeat(255) + "A");
  for (const source of good) assert.equal(expressions.customImageColumnText(source, () => "8"), source.includes("-".repeat(63)) ? "-8" : "8");
  const nestedList = depth => "=" + "list(".repeat(depth) + "A" + ")".repeat(depth);
  assert.equal(expressions.customImageColumnText(nestedList(21), () => "8"), "[".repeat(21) + "8" + "]".repeat(21));
  assert.deepEqual(expressions.imageColumnSourceKeys(nestedList(21)), ["A"]);
  for (const source of ["=" + " ".repeat(256) + "A", "=" + "(".repeat(32) + "A" + ")".repeat(32), "=" + "-".repeat(64) + "A", nestedList(22)]) {
    assert.throws(() => expressions.compileImageColumnSource(source));
    assert.equal(expressions.customImageColumnText(source, () => "8"), "-");
    assert.equal(expressions.customImageColumnText("=A+B", key => key === "A" ? "8" : "2"), "10");
  }
  assert.equal(expressions.tokenizeImageColumnFormula("A" + " ".repeat(255)).length, 1);
  assert.throws(() => expressions.tokenizeImageColumnFormula("A" + " ".repeat(256)), /formula too long/);
});

test("lookup errors, missing values, NaN/Infinity and no executable syntax retain their boundaries", () => {
  const fail = () => { throw Error("lookup failure"); };
  assert.throws(() => expressions.customImageColumnText("A", fail), /lookup failure/);
  assert.equal(expressions.customImageColumnText("=A", fail), "-");
  assert.equal(expressions.customImageColumnText("=join(A,B)", fail), "-");
  for (const source of ["=globalThis.process.exit()", "=A[0]", "=A=>B", "=fetch(A)", "=Math.abs(A)", "=A**2"]) {
    assert.equal(expressions.customImageColumnText(source, () => "8"), "-");
    assert.equal(expressions.recognizeImageColumnSource(source, new Set()).recognized, false);
  }
});

test("complete original storage golden preserves malformed schema filtering quirks", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    for (const row of fixture.storage) {
      globalThis.localStorage = { getItem: () => row.raw };
      assert.deepEqual(storage.readImageTableColumnOverrides("key"), row.overrides, row.raw);
      assert.deepEqual(storage.readUserImageColumns("key"), row.custom, row.raw);
      assert.deepEqual(storage.readLegacyColumnMode("isp6s"), row.legacy, row.raw);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous); else delete globalThis.localStorage;
  }
});

test("legacy adapter preserves both mode keys, independent snapshots, no writes, missing/throwing storage and recovery", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const empty = () => { delete globalThis.localStorage; return storage.readLegacyColumnMode("isp6s"); };
  try {
    const expectedEmpty = empty();
    assert.deepEqual(storage.readUserImageColumns("key"), []);
    assert.deepEqual(storage.readImageTableColumnOverrides("key"), {});
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw Error("denied"); } });
    assert.deepEqual(storage.readLegacyColumnMode("isp6s"), expectedEmpty);
    assert.deepEqual(storage.readUserImageColumns("key"), []);
    assert.deepEqual(storage.readImageTableColumnOverrides("key"), {});
    delete globalThis.localStorage;
    for (const mode of ["isp6s", "tone"]) {
      const keys = [], base = mode === "tone" ? "luxe:isp6s:tone-image-table-" : "luxe:isp6s:image-table-";
      globalThis.localStorage = { getItem: key => { keys.push(key); if (key.endsWith("column-edits")) return '{"x":{"label":"X"}}'; return '["x",null,1]'; }, setItem() { assert.fail("legacy read wrote storage"); }, removeItem() { assert.fail("legacy read removed storage"); } };
      const result = storage.readLegacyColumnMode(mode);
      assert.deepEqual(keys, ["column-edits", "custom-columns", "column-order", "pinned-columns", "column-visibility", "deleted-columns"].map(key => base + key));
      result.face.hidden.push("y"); result.face.edits.x.label = "face";
      assert.deepEqual(result.normal.hidden, ["x"]);
      assert.equal(result.all.edits.x.label, "X");
      globalThis.localStorage.getItem = () => { throw Error("read denied"); };
      assert.deepEqual(storage.readLegacyColumnMode(mode), expectedEmpty);
      globalThis.localStorage.getItem = () => '["restored"]';
      assert.deepEqual(storage.readLegacyColumnMode(mode).all.order, ["restored"]);
    }
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous); else delete globalThis.localStorage;
  }
});
