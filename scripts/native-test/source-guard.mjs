import { rejectCancelledAuditExecution } from "./tool-policy.mjs";
// Pure local Git/filesystem guard; never invokes a bundler or Cargo.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCE_L, SOURCE_TREE, TARGET_SRI, digest, diskInventory } from "./frontend-audit.mjs";

const localGitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
function git(root, args) { return execFileSync("git", ["--no-replace-objects", "-C", root, ...args], { env: localGitEnv, encoding: "utf8" }); }
export function sourceSnapshot(root) {
  assert.equal(git(root, ["rev-parse", "HEAD"]).trim(), SOURCE_L);
  assert.equal(git(root, ["rev-parse", "HEAD^{tree}"]).trim(), SOURCE_TREE);
  assert.equal(git(root, ["status", "--porcelain=v1", "--untracked-files=no"]), "");
  const files = git(root, ["ls-files", "-z"]).split("\0").filter(Boolean).map(name => ({ name, sha256: digest(readFileSync(path.join(root, name))) }));
  const config = JSON.parse(readFileSync(path.join(root, "src-tauri/tauri.conf.json"), "utf8"));
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  assert.equal(config.version, "0.2.20"); assert.equal(pkg.version, "0.2.20");
  assert.equal(pkg.scripts.build, "tsc --noEmit && vite build");
  assert.equal(pkg.scripts.prebuild, "npm run version:sync");
  assert.equal(config.build.beforeBuildCommand, "npm run build");
  for (const [name, version] of [["vite", "6.4.3"], ["rollup", "4.59.0"], ["@vitejs/plugin-react", "5.2.0"], ["html-parse-stringify", "3.0.1"]]) assert.equal(lock.packages[`node_modules/${name}`].version, version);
  assert.equal(lock.packages["node_modules/html-parse-stringify"].integrity, TARGET_SRI);
  return { applicationSource: SOURCE_L, applicationTree: SOURCE_TREE, version: config.version, files };
}
export function verifyFiniteAssociations(root) {
  const evidence = JSON.parse(readFileSync(new URL("./finite-notice-associations.json", import.meta.url), "utf8"));
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  const cargo = readFileSync(path.join(root, "src-tauri/Cargo.lock"), "utf8").split("[[package]]");
  assert.equal(evidence.cargo.length, 6); assert.equal(evidence.npm.length, 4);
  for (const proof of evidence.cargo) {
    const blocks = cargo.filter(block => block.includes(`\nname = "${proof.name}"`)
      && block.includes(`\nversion = "${proof.version}"`));
    assert.equal(blocks.length, 1); assert.ok(blocks[0].includes(`checksum = "${proof.crate_sha256}"`));
  }
  for (const proof of evidence.npm) {
    const entry = lock.packages[`node_modules/${proof.name}`];
    assert.equal(entry.version, proof.version); assert.equal(entry.integrity, proof.integrity);
  }
  for (const document of Object.values(evidence.documents)) assert.equal(digest(Buffer.from(document.base64, "base64")), document.sha256);
  return { cargo: 6, npm: 4, primaryDocumentHashes: Object.keys(evidence.documents).length,
    scope: "Previously reviewed exact-source associations matched to L locks, not an all-dependency notice clearance", htmlPendingFrontendAttribution: true };
}

export function verifyInstalledIdentity(root) {
  const expected = JSON.parse(readFileSync(new URL("./html-package-identity.json", import.meta.url), "utf8"));
  const target = realpathSync(path.join(root, "node_modules/html-parse-stringify"));
  const actual = diskInventory(target);
  const normalized = expected.members.map(item => ({ fileName: item.path, bytes: item.bytes, sha256: item.sha256 })).sort((a, b) => a.fileName.localeCompare(b.fileName));
  assert.deepEqual(actual, normalized, "Installed target differs from the exact archived package bytes/member set");
  return { packageRoot: target, archive: expected.archiveUrl, archiveSha256: expected.archiveSha256, sri: expected.sri, memberCount: actual.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  rejectCancelledAuditExecution();
  const [phase, source, snapshot, tool] = process.argv.slice(2);
  const current = sourceSnapshot(realpathSync(source));
  if (phase === "before") {
    const changed = git(tool, ["diff", "--name-only", SOURCE_L, "HEAD"]).trim().split("\n").filter(Boolean);
    assert.ok(changed.length > 0 && changed.every(name => name === ".github/workflows/l-frontend-audit.yml" || name.startsWith("scripts/native-test/")), "W may only add the bounded audit tools");
    git(tool, ["merge-base", "--is-ancestor", SOURCE_L, "HEAD"]);
    current.finiteNoticeAssociations = verifyFiniteAssociations(source);
    current.toolW = git(tool, ["rev-parse", "HEAD"]).trim();
    assert.equal(current.toolW, process.env.GITHUB_SHA);
    current.toolBlobs = changed.map(name => ({ name, blob: git(tool, ["rev-parse", `HEAD:${name}`]).trim() }));
    writeFileSync(snapshot, `${JSON.stringify(current, null, 2)}\n`);
  } else if (phase === "installed") {
    console.log(JSON.stringify(verifyInstalledIdentity(source)));
  } else if (phase === "after") {
    const before = JSON.parse(readFileSync(snapshot, "utf8"));
    assert.deepEqual(current.files, before.files, "Tracked L bytes changed during frontend build");
  } else throw new Error("Use before/installed/after only");
}
