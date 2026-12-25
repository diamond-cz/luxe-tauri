import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { discoverTests, selectTests } from "../../scripts/run-tests.mjs";
import { TEST_SUITES } from "../../scripts/test-suites.mjs";

const root = new URL("../../", import.meta.url);
const fixture = JSON.parse(readFileSync(new URL("tests/fixtures/p3-test-relocations.json", root), "utf8"));

test("P3 test relocation changes only the real source URL, with no old shim or duplicate discovery", () => {
  assert.equal(fixture.base, "7f18155");
  const discovered = discoverTests(fileURLToPath(root));
  for (const move of fixture.moves) {
    assert.equal(existsSync(new URL(move.from, root)), false, `${move.from}: no duplicate shim`);
    assert.equal(discovered.filter(file => file === move.to).length, 1);
    const current = readFileSync(new URL(move.to, root), "utf8").replaceAll("\r\n", "\n");
    assert.equal(current.split(move.newUrl).length, 2, "exactly one relocated source URL");
    const restored = current.replace(move.newUrl, move.oldUrl);
    assert.equal(createHash("sha256").update(restored).digest("hex"), move.sha256, `${move.to}: keep original assertions and harness`);
  }
});

test("all compatibility npm fast commands use the same discovered suite definitions and never replace full npm test", () => {
  const manifest = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
  assert.equal(manifest.scripts.test, "node scripts/run-tests.mjs");
  for (const name of Object.keys(TEST_SUITES)) {
    assert.equal(manifest.scripts[`${name}:test`], `node scripts/run-tests.mjs --suite ${name}`);
    const selected = selectTests(fileURLToPath(root), undefined, name);
    assert.deepEqual(selected, TEST_SUITES[name].files);
    assert.equal(new Set(selected).size, selected.length);
  }
  assert.ok(TEST_SUITES.release.files.includes("tests/integration/update-check.test.mjs"));
  const workflow = readFileSync(new URL(".github/workflows/plugin.yml", root), "utf8");
  for (const block of [workflow.split("  pull_request:")[0], workflow.split("  pull_request:")[1].split("  workflow_dispatch:")[0]]) {
    for (const file of ["scripts/test-suites.mjs", "scripts/run-tests.mjs", "scripts/run-tests.test.mjs"]) {
      assert.ok(block.includes(`      - "${file}"`), `plugin push/PR filters must follow the centralized runner: ${file}`);
    }
  }
});
