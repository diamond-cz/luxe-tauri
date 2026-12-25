import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { BUILD_DIRS, cleanProject, parseArgs } from "./clean.mjs";

// Fixture setup must never stage/commit through a caller's external Git index.
// This only supplies child-process env; it does not change the test process env.
const fixtureGitEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "luxe-clean-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", root], { stdio: "ignore", env: fixtureGitEnv });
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
  execFileSync("git", ["-C", root, "add", ".tmp-proof/keep"], { env: fixtureGitEnv });
  for (const dryRun of [true, false]) {
    assert.throws(() => cleanProject(root, { ...quiet, all: true, dryRun }), /Git 跟踪/);
    assert.equal(existsSync(path.join(root, "dist/output")), true);
  }
});

test("files staged for deletion retain HEAD protection", (t) => {
  const root = fixture(t);
  put(root, ".tmp-proof/keep.txt");
  execFileSync("git", ["-C", root, "add", ".tmp-proof/keep.txt"], { env: fixtureGitEnv });
  execFileSync("git", ["-C", root, "-c", "user.name=Clean Test", "-c", "user.email=clean@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-m", "fixture"], { stdio: "ignore", env: fixtureGitEnv });
  execFileSync("git", ["-C", root, "rm", "--cached", ".tmp-proof/keep.txt"], { env: fixtureGitEnv });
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

function cliFixture(t, directory) {
  const root = directory ?? fixture(t);
  put(root, "scripts/clean.mjs", readFileSync(new URL("./clean.mjs", import.meta.url), "utf8"));
  return { root, script: path.join(root, "scripts/clean.mjs") };
}
function poisonedGitContext(other) {
  return {
    GIT_DIR: path.join(other, ".git"), GIT_WORK_TREE: other, GIT_COMMON_DIR: path.join(other, ".git"),
    GIT_INDEX_FILE: path.join(other, ".git", "alternate-index"),
    GIT_OBJECT_DIRECTORY: path.join(other, ".git", "objects"),
    GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(other, ".git", "objects"),
    GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.worktree", GIT_CONFIG_VALUE_0: other,
  };
}
function fixtureGit(root, args, options = {}) {
  return execFileSync("git", ["--no-replace-objects", "-C", root, ...args], {
    env: fixtureGitEnv, encoding: "utf8", ...options,
  });
}
function gitSafetySnapshot(root) {
  return {
    refs: fixtureGit(root, ["for-each-ref", "--format=%(refname) %(objectname)"]),
    head: readFileSync(path.join(root, ".git/HEAD")),
    index: readFileSync(path.join(root, ".git/index")),
  };
}
function assertSentinels(root, files) {
  for (const [file, content] of files) assert.deepEqual(readFileSync(path.join(root, file)), Buffer.from(content), file);
}
function runCleanCli(script, args, cwd, gitEnv = {}) {
  return spawnSync(process.execPath, [script, ...args], { cwd, env: { ...fixtureGitEnv, ...gitEnv }, encoding: "utf8" });
}

// Real Git objects and the actual CLI are the oracle, not a copied safety algorithm.
for (const mode of ["replace-head", "ordinary-head", "replace-index", "replace-head-polluted"]) {
  for (const setting of [undefined, "1", "0"]) {
    test(`actual CLI replace refs: ${mode}, parent GIT_NO_REPLACE_OBJECTS=${setting ?? "unset"}`, t => {
      const { root, script } = cliFixture(t), other = fixture(t);
      const files = new Map(BUILD_DIRS.map((dir, i) => [`${dir}/before-failure.bin`, `untracked-${i}\r\n` ]));
      files.set(".tmp-proof/untracked.bin", "scratch-must-survive");
      files.set("dist/keep-source", "committed-source\r\n中文\0end");
      for (const [file, content] of files) put(root, file, content);
      put(other, "dist/external-sentinel", "external-unchanged");
      fixtureGit(root, ["add", "dist/keep-source"]);
      fixtureGit(root, ["-c", "user.name=Clean Test", "-c", "user.email=clean@example.invalid",
        "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-m", "real source"], { stdio: "pipe" });
      const head = fixtureGit(root, ["rev-parse", "HEAD"]).trim();
      if (mode !== "ordinary-head") {
        const emptyTree = fixtureGit(root, ["mktree"], { input: "" }).trim();
        const replacement = fixtureGit(root, ["commit-tree", emptyTree, "-m", "empty replacement"], {
          env: { ...fixtureGitEnv, GIT_AUTHOR_NAME: "Clean Test", GIT_AUTHOR_EMAIL: "clean@example.invalid",
            GIT_COMMITTER_NAME: "Clean Test", GIT_COMMITTER_EMAIL: "clean@example.invalid" },
        }).trim();
        fixtureGit(root, ["replace", head, replacement]);
        assert.equal(execFileSync("git", ["-C", root, "ls-tree", "-r", "--name-only", "HEAD"], {
          env: fixtureGitEnv, encoding: "utf8",
        }), "", "the real replacement must hide the original tree before testing the CLI");
      }
      assert.equal(fixtureGit(root, ["ls-tree", "-r", "--name-only", "HEAD"]).trim(), "dist/keep-source");
      if (mode !== "replace-index") fixtureGit(root, ["rm", "--cached", "dist/keep-source"]);
      assert.equal(fixtureGit(root, ["ls-files", "--cached"]).trim(), mode === "replace-index" ? "dist/keep-source" : "");
      const before = gitSafetySnapshot(root);
      const env = mode === "replace-head-polluted" ? poisonedGitContext(other) : {};
      if (setting !== undefined) env.GIT_NO_REPLACE_OBJECTS = setting;
      const result = runCleanCli(script, ["--all"], other, env);
      // Check every byte and Git state even when the parent CLI wrongly reports success.
      assertSentinels(root, files);
      assert.equal(readFileSync(path.join(other, "dist/external-sentinel"), "utf8"), "external-unchanged");
      assert.deepEqual(gitSafetySnapshot(root), before, "cleanup must not rewrite any refs, HEAD or index bytes");
      assert.equal(existsSync(path.join(other, ".git/alternate-index")), false);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /Git 跟踪/);
      assert.equal(result.stdout, "", "all candidates must be preflighted before deletion or success output");
    });
  }
}

test("actual CLI previews and removes untracked outputs with replace refs while leaving real source, refs and index unchanged", t => {
  for (const setting of [undefined, "1", "0"]) {
    const { root, script } = cliFixture(t), other = fixture(t);
    put(root, "src/keep-source", "real-source\r\n");
    fixtureGit(root, ["add", "src/keep-source"]);
    fixtureGit(root, ["-c", "user.name=Clean Test", "-c", "user.email=clean@example.invalid",
      "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-m", "source outside outputs"], { stdio: "pipe" });
    const emptyTree = fixtureGit(root, ["mktree"], { input: "" }).trim();
    const replacement = fixtureGit(root, ["commit-tree", emptyTree, "-m", "empty replacement"], {
      env: { ...fixtureGitEnv, GIT_AUTHOR_NAME: "Clean Test", GIT_AUTHOR_EMAIL: "clean@example.invalid",
        GIT_COMMITTER_NAME: "Clean Test", GIT_COMMITTER_EMAIL: "clean@example.invalid" },
    }).trim();
    fixtureGit(root, ["replace", "HEAD", replacement]);
    const files = new Map([...BUILD_DIRS, ".tmp-proof"].map(dir => [`${dir}/generated.bin`, "generated-only"]));
    for (const [file, content] of files) put(root, file, content);
    const before = gitSafetySnapshot(root), env = setting === undefined ? {} : { GIT_NO_REPLACE_OBJECTS: setting };
    const preview = runCleanCli(script, ["--all", "--dry-run"], other, env);
    assert.equal(preview.status, 0, preview.stderr); assert.match(preview.stdout, /预览，不删除/);
    assert.match(preview.stdout, /可清理 7 个目录/); assertSentinels(root, files);
    const cleaned = runCleanCli(script, ["--all"], other, env);
    assert.equal(cleaned.status, 0, cleaned.stderr); assert.match(cleaned.stdout, /已清理 7 个目录/);
    for (const file of files.keys()) assert.equal(existsSync(path.join(root, file)), false);
    assert.equal(readFileSync(path.join(root, "src/keep-source"), "utf8"), "real-source\r\n");
    assert.equal(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).name, "luxe-tauri");
    assert.deepEqual(gitSafetySnapshot(root), before);
  }
});

test("every real safety Git query explicitly disables replace objects without mutating the parent environment", t => {
  const { root, script } = cliFixture(t), other = fixture(t);
  put(root, "src/committed.txt"); put(root, "dist/generated", "preview-only");
  fixtureGit(root, ["add", "src/committed.txt"]);
  fixtureGit(root, ["-c", "user.name=Clean Test", "-c", "user.email=clean@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", "commit", "-m", "query coverage"], { stdio: "pipe" });
  const before = gitSafetySnapshot(root);
  const probe = path.join(other, "record-real-git.mjs"), capture = path.join(other, "queries.json");
  writeFileSync(probe, `import cp from "node:child_process"; import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
const original = cp.execFileSync, before = { ...process.env }, queries = [];
cp.execFileSync = (command, args, options) => {
  if (command === "git") queries.push({ args,
    injectedPresent: ${JSON.stringify(Object.keys(poisonedGitContext(other)))}.filter(name => name in options.env),
    noReplacePresent: "GIT_NO_REPLACE_OBJECTS" in options.env,
    ordinaryEnvironmentPreserved: Object.entries(before).filter(([name]) => !/^GIT_/i.test(name)).every(([name, value]) => options.env[name] === value),
  });
  return original(command, args, options);
};
syncBuiltinESMExports();
process.on("exit", () => fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify({ queries, parentUnchanged: JSON.stringify(before) === JSON.stringify(process.env) })));
`);
  const env = { ...fixtureGitEnv, ...poisonedGitContext(other), GIT_NO_REPLACE_OBJECTS: "0" };
  const result = spawnSync(process.execPath, ["--import", pathToFileURL(probe).href, script, "--dry-run"], { cwd: other, env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /预览，不删除/);
  const observed = JSON.parse(readFileSync(capture, "utf8"));
  assert.equal(observed.parentUnchanged, true);
  assert.deepEqual(observed.queries.map(({ args }) => args.slice(3)), [
    ["rev-parse", "--show-toplevel"], ["ls-files", "-z", "--cached"],
    ["rev-parse", "--verify", "--quiet", "HEAD"], ["ls-tree", "-r", "--name-only", "-z", "HEAD"],
  ]);
  for (const query of observed.queries) {
    assert.deepEqual(query.args.slice(0, 3), ["--no-replace-objects", "-C", root]);
    assert.deepEqual(query.injectedPresent, []);
    assert.equal(query.noReplacePresent, false, "the explicit Git option, not caller env, enforces real objects");
    assert.equal(query.ordinaryEnvironmentPreserved, true);
  }
  assert.equal(readFileSync(path.join(root, "dist/generated"), "utf8"), "preview-only");
  assert.deepEqual(gitSafetySnapshot(root), before);
});

test("actual CLI ignores external repository/worktree and command-config selectors without cleaning the other repository", t => {
  for (const kind of ["worktree", "gitdir", "inline-config", "config-parameters", "all"]) {
    const { root, script } = cliFixture(t), other = fixture(t);
    put(root, "dist/own-output"); put(other, "dist/external-sentinel");
    const all = poisonedGitContext(other);
    const injected = kind === "worktree" ? { GIT_WORK_TREE: other }
      : kind === "gitdir" ? { GIT_DIR: all.GIT_DIR, GIT_WORK_TREE: other }
        : kind === "inline-config" ? { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.worktree", GIT_CONFIG_VALUE_0: other }
          : kind === "config-parameters" ? { GIT_CONFIG_PARAMETERS: `'core.worktree'='${other.replaceAll("\\", "/")}'` } : all;
    const result = runCleanCli(script, [], other, injected);
    assert.equal(result.status, 0, `${kind}: ${result.stderr}`);
    assert.equal(existsSync(path.join(root, "dist")), false, `${kind}: script-owned TEMP output should be removed`);
    assert.equal(readFileSync(path.join(other, "dist/external-sentinel"), "utf8"), "sentinel");
  }
});

test("actual CLI cannot hide tracked source with an inherited alternate index or object/config selectors", t => {
  for (const kind of ["index", "all"]) {
    const { root, script } = cliFixture(t), other = fixture(t);
    put(root, "dist/keep-tracked"); put(root, "target-codex/keep-before-failure");
    execFileSync("git", ["-C", root, "add", "dist/keep-tracked"], { env: fixtureGitEnv });
    const env = kind === "index" ? { GIT_INDEX_FILE: path.join(other, ".git", "alternate-index") } : poisonedGitContext(other);
    const result = runCleanCli(script, [], other, env);
    assert.equal(result.status, 1); assert.match(result.stderr, /Git 跟踪/);
    assert.equal(existsSync(path.join(root, "dist/keep-tracked")), true);
    assert.equal(existsSync(path.join(root, "target-codex/keep-before-failure")), true);
    assert.equal(existsSync(path.join(other, ".git/alternate-index")), false, "safety queries must not create an external index");
  }
});

test("actual CLI still rejects nested roots and wrong project identity despite an environment claiming that root", t => {
  const parent = fixture(t), nested = path.join(parent, "nested"), other = fixture(t);
  put(parent, "nested/package.json", JSON.stringify({ name: "luxe-tauri" }));
  put(parent, "nested/dist/keep"); const { script } = cliFixture(t, nested);
  const result = runCleanCli(script, [], other, { GIT_WORK_TREE: nested, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.worktree", GIT_CONFIG_VALUE_0: nested });
  assert.equal(result.status, 1); assert.match(result.stderr, /不是 Git 工作区根目录/);
  assert.ok(result.stderr.includes('"root":')); assert.ok(result.stderr.includes('"reportedTop":'));
  assert.ok(result.stderr.includes('"ignoredGitContext":')); assert.equal(existsSync(path.join(nested, "dist/keep")), true);
  const wrong = cliFixture(t); put(wrong.root, "package.json", JSON.stringify({ name: "not-luxe" })); put(wrong.root, "dist/keep");
  const rejected = runCleanCli(wrong.script, [], other, poisonedGitContext(other));
  assert.equal(rejected.status, 1); assert.match(rejected.stderr, /不是 LUXE/); assert.equal(existsSync(path.join(wrong.root, "dist/keep")), true);
});

test("actual CLI preserves protected files and junction sentinels under polluted Git context", t => {
  for (const kind of ["protected", "junction"]) {
    const { root, script } = cliFixture(t), other = fixture(t);
    put(root, "target-codex/output"); put(other, "external-sentinel");
    if (kind === "protected") put(root, "dist/state.toml.backup");
    else symlinkSync(other, path.join(root, "dist"), process.platform === "win32" ? "junction" : "dir");
    const result = runCleanCli(script, [], other, poisonedGitContext(other));
    assert.equal(result.status, 1); assert.match(result.stderr, kind === "protected" ? /受保护/ : /链接|重定向/);
    assert.equal(existsSync(path.join(root, "target-codex/output")), true);
    assert.equal(readFileSync(path.join(other, "external-sentinel"), "utf8"), "sentinel");
  }
});

test("normal Git config-file settings are preserved and invalid configuration fails closed", t => {
  const { root, script } = cliFixture(t), other = fixture(t);
  put(root, "dist/keep");
  const config = path.join(other, "normal.gitconfig");
  writeFileSync(config, "[core]\n\tquotePath = false\n");
  const ordinary = runCleanCli(script, ["--dry-run"], other, { GIT_CONFIG_GLOBAL: config });
  assert.equal(ordinary.status, 0, ordinary.stderr); assert.equal(existsSync(path.join(root, "dist/keep")), true);
  writeFileSync(config, "[core]\n\tquotePath = not-a-boolean\n");
  const rejected = runCleanCli(script, [], other, { GIT_CONFIG_GLOBAL: config });
  assert.equal(rejected.status, 1); assert.match(rejected.stderr, /bad boolean|bad config|invalid boolean/i);
  assert.equal(existsSync(path.join(root, "dist/keep")), true, "normal configuration is preserved, not silently replaced to make cleanup pass");
});

test("actual root junction is accepted by the exported function only with matching nonzero OS directory identity", t => {
  const { root, script } = cliFixture(t), holder = fixture(t);
  const alias = path.join(holder, "root-alias");
  symlinkSync(root, alias, process.platform === "win32" ? "junction" : "dir");
  const physical = statSync(root, { bigint: true }), viaAlias = statSync(alias, { bigint: true });
  assert.equal(physical.isDirectory(), true); assert.equal(viaAlias.isDirectory(), true);
  assert.notEqual(physical.dev, 0n); assert.notEqual(physical.ino, 0n);
  assert.equal(viaAlias.dev, physical.dev); assert.equal(viaAlias.ino, physical.ino);
  put(root, "dist/generated"); put(holder, "outside-sentinel");
  const logs = [];
  assert.deepEqual(cleanProject(alias, { dryRun: true, log: line => logs.push(line) }), ["dist"]);
  assert.ok(logs.some(line => line.startsWith("预览，不删除："))); assert.equal(logs.at(-1), "可清理 1 个目录。");
  assert.equal(readFileSync(path.join(root, "dist/generated"), "utf8"), "sentinel");
  assert.deepEqual(cleanProject(alias, quiet), ["dist"]); assert.equal(existsSync(path.join(root, "dist")), false);
  // Alias argv may not match the module's realpath entry guard: exit 0 alone is
  // not execution evidence. Keep that product entry behavior outside this fix.
  put(root, "dist/generated");
  const byReal = runCleanCli(script, [], holder);
  assert.equal(byReal.status, 0, byReal.stderr); assert.match(byReal.stdout, /已删除：dist/);
  assert.match(byReal.stdout, /已清理 1 个目录/); assert.equal(existsSync(path.join(root, "dist")), false);
  assert.equal(readFileSync(path.join(holder, "outside-sentinel"), "utf8"), "sentinel");
});

test("same-basename different repositories are rejected by physical directory IDs despite valid project names", t => {
  const holder = fixture(t), left = path.join(holder, "left/same-name"), right = path.join(holder, "right/same-name");
  for (const directory of [left, right]) {
    mkdirSync(directory, { recursive: true });
    execFileSync("git", ["init", directory], { stdio: "ignore", env: fixtureGitEnv });
    put(directory, "package.json", JSON.stringify({ name: "luxe-tauri" }));
    put(directory, "dist/keep");
  }
  const a = statSync(left, { bigint: true }), b = statSync(right, { bigint: true });
  assert.ok(a.dev !== b.dev || a.ino !== b.ino, "two actual directories, not different path spellings for one directory");
  const { script } = cliFixture(t, left);
  execFileSync("git", ["-C", left, "config", "core.worktree", right], { env: fixtureGitEnv });
  const gitTop = execFileSync("git", ["-C", left, "rev-parse", "--show-toplevel"], { env: fixtureGitEnv, encoding: "utf8" }).trim();
  const gitIdentity = statSync(gitTop, { bigint: true });
  assert.equal(gitIdentity.ino, b.ino); assert.equal(gitIdentity.dev, b.dev);
  const rejected = runCleanCli(script, [], holder);
  assert.equal(rejected.status, 1); assert.match(rejected.stderr, /不是 Git 工作区根目录/);
  assert.ok(rejected.stderr.includes('"rootIdentity":')); assert.ok(rejected.stderr.includes('"topIdentity":'));
  assert.equal(existsSync(path.join(left, "dist/keep")), true); assert.equal(existsSync(path.join(right, "dist/keep")), true);
});

test("a real nested repository inside build output stays protected with the physical-root check", t => {
  const { root, script } = cliFixture(t), nested = path.join(root, "dist/nested-repository");
  mkdirSync(nested, { recursive: true });
  execFileSync("git", ["init", nested], { stdio: "ignore", env: fixtureGitEnv });
  put(nested, "keep-source"); put(root, "target-codex/keep-before-failure");
  const rejected = runCleanCli(script, [], root);
  assert.equal(rejected.status, 1); assert.match(rejected.stderr, /受保护/);
  assert.equal(readFileSync(path.join(nested, "keep-source"), "utf8"), "sentinel");
  assert.equal(existsSync(path.join(root, "target-codex/keep-before-failure")), true);
});

test("Git query isolation leaves the caller process environment unchanged", t => {
  const root = fixture(t), before = { ...process.env };
  cleanProject(root, { ...quiet, dryRun: true });
  assert.deepEqual({ ...process.env }, before);
});
