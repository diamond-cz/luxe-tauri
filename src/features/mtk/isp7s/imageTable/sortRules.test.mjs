import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadPureTsModule } from "../../../../../tests/helpers/load-pure-ts.mjs";

const rules = await loadPureTsModule(new URL("./sortRules.ts", import.meta.url));
const fixture = JSON.parse(readFileSync(new URL("../../../../../tests/fixtures/image-sort-baseline.json", import.meta.url), "utf8"));
const encode = value => value === null ? "missing" : Number.isNaN(value) ? "NaN" : value === Infinity ? "+Infinity" : value === -Infinity ? "-Infinity" : Object.is(value, -0) ? "-0" : value;
const decode = value => value === "NaN" ? NaN : value === "+Infinity" ? Infinity : value === "-Infinity" ? -Infinity : value === "-0" ? -0 : value;

test("complete original module parser golden preserves compound/extreme/negative-zero behavior", () => {
  assert.equal(fixture.base, "42d6a6983f3acbd1ed421258f433f2c3ae4ec06b");
  for (const row of fixture.parsed) assert.equal(encode(rules.parseImageSortNumber(row.undefined ? undefined : row.input)), row.value, String(row.input));
});

test("original module sorting golden preserves original source indexes after filtering and permutation", () => {
  for (const row of fixture.datasets) {
    const values = Float64Array.from(row.sources, index => rules.parseImageSortNumber(fixture.parsed[index].undefined ? undefined : fixture.parsed[index].input) ?? NaN);
    const original = values.slice();
    for (const direction of ["asc", "desc"]) {
      const rows = row.rows.map(i => ({ i, rowId: `dataset-row-${i}` }));
      const references = new Set(rows);
      const result = rules.sortImageRows(rows, values, direction);
      assert.equal(result, rows, "sort only the caller's new row array in place");
      assert.deepEqual(result.map(row => row.i), row[direction]);
      assert.ok(result.every(row => references.has(row)), "no replacement identities");
      assert.deepEqual(values, original, "scalar snapshot is read-only to comparator");
    }
  }
});

test("nonfinite scalars are missing-last in both directions; zero/subnormal/extreme ties use i", () => {
  const { scalar } = fixture;
  const values = Float64Array.from(scalar.values, decode);
  for (const direction of ["asc", "desc"]) {
    const rows = scalar.rows.map(i => ({ i }));
    assert.deepEqual(rules.sortImageRows(rows, values, direction).map(row => row.i), scalar[direction]);
  }
  const rows = [{ i: 8 }, { i: 1 }, { i: 4 }];
  const missing = new Float64Array(9).fill(NaN);
  assert.deepEqual(rules.sortImageRows(rows, missing, "desc").map(row => row.i), [1, 4, 8]);
});
