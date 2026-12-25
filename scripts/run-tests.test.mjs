import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { discoverTests, selectTests } from "./run-tests.mjs";
import { TEST_SUITES } from "./test-suites.mjs";

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxe-test-runner-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src/feature", "tests/integration", "src/node_modules/pkg", "src/.scratch"]) {
    mkdirSync(path.join(root, folder), { recursive: true });
  }
  return root;
}

function run(root, roots, suite) {
  return spawnSync(process.execPath, ["--input-type=module", "--eval",
    `import { runTests } from ${JSON.stringify(new URL("./run-tests.mjs", import.meta.url).href)}; process.exitCode = runTests(${JSON.stringify(root)}, ${JSON.stringify(roots)}, ${JSON.stringify(suite)});`,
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

test("named suites fail closed on missing paths and preserve failure propagation without discovering unrelated tests", t => {
  const root = fixture(t);
  assert.throws(() => selectTests(root, undefined, "release"), /missing or outside/);
  assert.throws(() => selectTests(root, undefined, "toString"), /Unknown test suite/);
  const requested = TEST_SUITES.release.files;
  for (const file of requested) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), "import test from 'node:test'; test('selected', () => {});");
  }
  writeFileSync(path.join(root, "src/feature/unrelated.test.mjs"), "throw Error('must not run');");
  assert.deepEqual(selectTests(root, undefined, "release"), requested);
  assert.equal(run(root, undefined, "release").status, 0);
  writeFileSync(path.join(root, requested[0]), "import test from 'node:test'; test('suite failure', () => { throw Error('suite-sentinel'); });");
  const failed = run(root, undefined, "release");
  assert.equal(failed.status, 1); assert.match(failed.stdout, /suite-sentinel/);
});

test("named suite definitions reject empty, duplicate and out-of-discovery targets", t => {
  const root = fixture(t);
  writeFileSync(path.join(root, "scripts/sample.test.mjs"), "");
  TEST_SUITES.fixture = { description: "test only", files: [] };
  try {
    assert.throws(() => selectTests(root, undefined, "fixture"), /Empty or duplicate/);
    TEST_SUITES.fixture.files = ["scripts/sample.test.mjs", "scripts/sample.test.mjs"];
    assert.throws(() => selectTests(root, undefined, "fixture"), /Empty or duplicate/);
    TEST_SUITES.fixture.files = ["../outside.test.mjs"];
    assert.throws(() => selectTests(root, undefined, "fixture"), /missing or outside/);
  } finally { delete TEST_SUITES.fixture; }
});

test("CLI lists complete fast subsets and rejects typos or incomplete options", () => {
  const root = new URL("../", import.meta.url);
  const script = new URL("./run-tests.mjs", import.meta.url);
  const cli = args => spawnSync(process.execPath, [fileURLToPath(script), ...args], { cwd: root, encoding: "utf8" });
  const list = cli(["--list", "--suite", "release"]);
  assert.equal(list.status, 0, list.stderr);
  assert.deepEqual(list.stdout.trim().split(/\r?\n/), TEST_SUITES.release.files);
  const names = cli(["--suites"]);
  assert.equal(names.status, 0, names.stderr);
  for (const name of Object.keys(TEST_SUITES)) assert.match(names.stdout, new RegExp(`^${name}\\t`, "m"));
  for (const args of [["--suite"], ["--suite", "typo"], ["--list", "--list"], ["--suites", "--list"], ["--unknown"]]) {
    assert.equal(cli(args).status, 1, JSON.stringify(args));
  }
});
