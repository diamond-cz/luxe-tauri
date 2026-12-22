import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { discoverTests } from "./run-tests.mjs";

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxe-test-runner-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src/feature", "tests/integration", "src/node_modules/pkg", "src/.scratch"]) {
    mkdirSync(path.join(root, folder), { recursive: true });
  }
  return root;
}

function run(root, roots) {
  return spawnSync(process.execPath, ["--input-type=module", "--eval",
    `import { runTests } from ${JSON.stringify(new URL("./run-tests.mjs", import.meta.url).href)}; process.exitCode = runTests(${JSON.stringify(root)}, ${JSON.stringify(roots)});`,
  ], { encoding: "utf8" });
}

test("discovers colocated and integration tests deterministically, excluding artifacts and PowerShell", (t) => {
  const root = fixture(t);
  for (const file of ["src/feature/z.test.mjs", "scripts/a.test.mjs", "tests/integration/b.test.mjs",
    "src/node_modules/pkg/skip.test.mjs", "src/.scratch/skip.test.mjs", "scripts/native.test.ps1", "scripts/helper.mjs"]) {
    writeFileSync(path.join(root, file), "");
  }
  assert.deepEqual(discoverTests(root), ["scripts/a.test.mjs", "src/feature/z.test.mjs", "tests/integration/b.test.mjs"]);
});

test("new nested tests are included without changing the runner or CI list", (t) => {
  const root = fixture(t);
  assert.deepEqual(discoverTests(root), []);
  writeFileSync(path.join(root, "src/feature/new.test.mjs"), "import test from 'node:test'; test('new', () => {});");
  assert.deepEqual(discoverTests(root), ["src/feature/new.test.mjs"]);
  assert.equal(run(root).status, 0);
});

test("test failures, missing roots and empty discovery never produce success", (t) => {
  const root = fixture(t);
  assert.notEqual(run(root).status, 0);
  assert.notEqual(run(root, ["missing"]).status, 0);
  writeFileSync(path.join(root, "scripts/fail.test.mjs"), "import test from 'node:test'; test('failure', () => { throw Error('sentinel'); });");
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /sentinel/);
});
