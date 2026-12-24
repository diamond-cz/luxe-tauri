import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { BUILD_DIRS, cleanProject, parseArgs } from "./clean.mjs";

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxe-clean-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", root], { stdio: "ignore" });
  put(root, "package.json", JSON.stringify({ name: "luxe-tauri" }));
  return root;
}
function put(root, file, content = "sentinel") {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}
const quiet = { log() {} };

test("default cleanup removes only allowlisted build output and is repeatable", (t) => {
  const root = fixture(t);
  for (const dir of BUILD_DIRS) put(root, `${dir}/generated.bin`);
  const preserved = [".tmp-proof/check.py", "node_modules/pkg/index.js", "src/main.ts", "Cargo.lock",
    "src-tauri/gen/schemas/desktop.json", "src-tauri/resources/state.toml", ".tauri-updater.key",
    ".tauri-updater.password", ".env.local", ".codex/rules.md", "resources/photo.jpg", "other/target/data"];
  for (const file of preserved) put(root, file);
  assert.deepEqual(cleanProject(root, quiet), [...BUILD_DIRS]);
  for (const dir of BUILD_DIRS) assert.equal(existsSync(path.join(root, dir)), false);
  for (const file of preserved) assert.equal(readFileSync(path.join(root, file), "utf8"), "sentinel");
  assert.deepEqual(cleanProject(root, quiet), []);
});

test("dry run with all lists root scratch directories without changing any content", (t) => {
  const root = fixture(t);
  for (const file of ["dist/index.html", ".tmp-proof/check.py", "src/.tmp-other/data", ".tmp-note"]) put(root, file);
  assert.deepEqual(cleanProject(root, { ...quiet, all: true, dryRun: true }), ["dist", ".tmp-proof"]);
  assert.equal(existsSync(path.join(root, "dist/index.html")), true);
  assert.equal(existsSync(path.join(root, ".tmp-proof/check.py")), true);
  cleanProject(root, { ...quiet, all: true });
  assert.equal(existsSync(path.join(root, ".tmp-proof")), false);
  assert.equal(existsSync(path.join(root, "src/.tmp-other/data")), true);
  assert.equal(existsSync(path.join(root, ".tmp-note")), true);
});

test("Git tracked scratch files abort the whole plan, even during dry run", (t) => {
  const root = fixture(t);
  put(root, "dist/output");
  put(root, ".tmp-proof/keep");
  execFileSync("git", ["-C", root, "add", ".tmp-proof/keep"]);
  for (const dryRun of [true, false]) {
    assert.throws(() => cleanProject(root, { ...quiet, all: true, dryRun }), /Git 跟踪/);
    assert.equal(existsSync(path.join(root, "dist/output")), true);
  }
});

test("files staged for deletion retain HEAD protection", (t) => {
  const root = fixture(t);
  put(root, ".tmp-proof/keep.txt");
  execFileSync("git", ["-C", root, "add", ".tmp-proof/keep.txt"]);
  execFileSync("git", ["-C", root, "-c", "user.name=Clean Test", "-c", "user.email=clean@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-m", "fixture"], { stdio: "ignore" });
  execFileSync("git", ["-C", root, "rm", "--cached", ".tmp-proof/keep.txt"]);
  assert.throws(() => cleanProject(root, { ...quiet, all: true }), /Git 跟踪/);
  assert.equal(existsSync(path.join(root, ".tmp-proof/keep.txt")), true);
});

test("sensitive files are protected even when not tracked by Git", (t) => {
  const root = fixture(t);
  put(root, "dist/.env");
  assert.throws(() => cleanProject(root, quiet), /受保护/);
  assert.equal(existsSync(path.join(root, "dist/.env")), true);
});

test("nested secrets, state, dependency trees and repository markers abort before deletion", (t) => {
  const root = fixture(t);
  put(root, "dist/output");
  for (const name of [".tauri-updater.key", "STATE.TOML", "state.toml.backup", ".env.production", ".git", "node_modules", "Cargo.lock"]) {
    put(root, `.tmp-proof/nested/${name}`);
    assert.throws(() => cleanProject(root, { ...quiet, all: true }), /受保护/);
    assert.equal(existsSync(path.join(root, "dist/output")), true);
    rmSync(path.join(root, ".tmp-proof"), { recursive: true });
  }
});

for (const location of ["dist", "src-tauri", "dist/nested", ".tmp-link"]) {
  test(`refuses symlink/junction at ${location}, preserving external files and other candidates`, (t) => {
    const root = fixture(t);
    const outside = fixture(t);
    put(outside, "keep.txt");
    put(root, "target-codex/output");
    const link = path.join(root, location);
    mkdirSync(path.dirname(link), { recursive: true });
    symlinkSync(outside, link, process.platform === "win32" ? "junction" : "dir");
    assert.throws(() => cleanProject(root, { ...quiet, all: true }), /链接|重定向/);
    assert.equal(readFileSync(path.join(outside, "keep.txt"), "utf8"), "sentinel");
    assert.equal(existsSync(path.join(root, "target-codex/output")), true);
  });
}

test("dangling directory links are refused", (t) => {
  const root = fixture(t);
  const outside = fixture(t);
  const destination = path.join(outside, "gone");
  mkdirSync(destination);
  symlinkSync(destination, path.join(root, "dist"), process.platform === "win32" ? "junction" : "dir");
  rmSync(destination, { recursive: true });
  assert.throws(() => cleanProject(root, quiet), /链接/);
});

test("a file in place of a build directory is never deleted", (t) => {
  const root = fixture(t);
  put(root, "dist");
  assert.throws(() => cleanProject(root, quiet), /非目录/);
  assert.equal(readFileSync(path.join(root, "dist"), "utf8"), "sentinel");
});

test("requires exact Git top level and project identity", (t) => {
  const root = fixture(t);
  const nested = path.join(root, "nested");
  put(root, "nested/package.json", JSON.stringify({ name: "luxe-tauri" }));
  assert.throws(() => cleanProject(nested, quiet), /根目录/);
  put(root, "package.json", JSON.stringify({ name: "unrelated" }));
  assert.throws(() => cleanProject(root, quiet), /不是 LUXE/);
  const noGit = mkdtempSync(path.join(os.tmpdir(), "luxe-clean-no-git-"));
  t.after(() => rmSync(noGit, { recursive: true, force: true }));
  assert.throws(() => cleanProject(noGit, quiet));
});

test("rejects custom paths/unknown options and CLI reports failure without deleting", (t) => {
  assert.deepEqual(parseArgs(["--all", "--dry-run"]), { all: true, dryRun: true, help: false });
  for (const args of [["../"], ["--root=/"], ["--force"], ["--al"], ["--help", "dist"]]) {
    assert.throws(() => parseArgs(args), /不接受自定义路径/);
  }
  const root = fixture(t);
  put(root, "dist/output");
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./clean.mjs", import.meta.url)), "--force"], {
    cwd: root, encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /清理失败/);
  assert.equal(existsSync(path.join(root, "dist/output")), true);
});
