import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const native = "plugins/luxe-image-sync/native/";
const schemaNames = ["acl-manifests.json", "capabilities.json", "desktop-schema.json", "windows-schema.json"];

test("ignore policy retains four legacy plugin schema snapshots but ignores new generated files and other local outputs", t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "luxe-ignore-policy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, ".gitignore"), readFileSync(new URL(".gitignore", root)));
  writeFileSync(path.join(dir, "empty-excludes"), "");
  // Child fixture only: no parent repo/index/config selection, no user config edits or real cleanup.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith("GIT_")));
  const git = (args, input) => spawnSync("git", ["--no-replace-objects", "-C", dir, "-c", `core.excludesFile=${path.join(dir, "empty-excludes")}`,
    "-c", "core.bare=false", ...args], { env, encoding: "utf8", input });
  const init = git(["init", "--quiet"]); assert.equal(init.status, 0, init.stderr);
  const tracked = schemaNames.map(name => `${native}gen/schemas/${name}`);
  const ignored = [`${native}gen/new-output.json`, `${native}gen/schemas/new-platform-schema.json`, `${native}gen/schemas/nested/new.json`,
    "src-tauri/gen/schemas/desktop-schema.json", "src-tauri/target/release/app.exe", "node_modules/test.js", ".tauri-updater.key", ".tauri-updater.password"];
  const sources = [`${native}build.rs`, `${native}Cargo.lock`, `${native}capabilities/default.json`, "tests/fixtures/p3-test-relocations.json"];
  const result = git(["check-ignore", "--no-index", "--stdin"], [...tracked, ...ignored, ...sources].join("\n") + "\n");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/).sort(), ignored.sort());
});

test("retained plugin schema is editor metadata, with editable capabilities and build owner unchanged", () => {
  const capability = JSON.parse(readFileSync(new URL(`${native}capabilities/default.json`, root), "utf8"));
  assert.equal(capability.$schema, "../gen/schemas/desktop-schema.json");
  for (const name of schemaNames) JSON.parse(readFileSync(new URL(`${native}gen/schemas/${name}`, root), "utf8"));
  assert.match(readFileSync(new URL(`${native}build.rs`, root), "utf8"), /tauri_build::build\(\)/);
  const packager = readFileSync(new URL("scripts/plugin-package.mjs", root), "utf8");
  assert.match(packager, /\["native", "node_modules", "\.git"\]\.includes\(entry\.name\)/, "native generation is not plugin payload");
});
