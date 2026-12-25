import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { toolchainErrors } from "./check-toolchain.mjs";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const pinnedNode = readFileSync(new URL(".node-version", root), "utf8").trim();
const input = () => ({ manifest, pinnedNode, nodeVersion: pinnedNode, npmNodeVersion: pinnedNode,
  userAgent: `npm/${manifest.engines.npm} node/v${pinnedNode} win32 x64` });

test("toolchain accepts the pinned Node and npm, rejects old Node, split launchers, wrong npm and other managers", () => {
  assert.deepEqual(toolchainErrors(input()), []);
  for (const patch of [{ nodeVersion: "22.23.5" }, { npmNodeVersion: "24.14.1" },
    { userAgent: "npm/11.11.0 node/v24.15.0" }, { userAgent: "pnpm/10.0.0 npm/? node/v24.15.0" },
    { userAgent: undefined }, { npmNodeVersion: undefined }]) {
    assert.ok(toolchainErrors({ ...input(), ...patch }).length > 0, JSON.stringify(patch));
  }
  assert.ok(toolchainErrors({ ...input(), manifest: { ...manifest, engines: { node: "22", npm: "10" } } }).length >= 2);
});

test("toolchain CLI fails visibly for wrong npm and succeeds under the actual pinned Node", () => {
  const run = userAgent => spawnSync(process.execPath, [fileURLToPath(new URL("check-toolchain.mjs", import.meta.url))], {
    cwd: fileURLToPath(root), encoding: "utf8", env: { ...process.env, npm_config_user_agent: userAgent, npm_node_execpath: process.execPath },
  });
  const good = run(input().userAgent);
  assert.equal(good.status, 0, good.stderr); assert.match(good.stdout, /Toolchain OK/);
  const bad = run("npm/0.0.0");
  assert.equal(bad.status, 1); assert.match(bad.stderr, /Run with npm/);
});

test("lock root, Node typings and all workflows follow the same toolchain", () => {
  const lock = JSON.parse(readFileSync(new URL("package-lock.json", root), "utf8"));
  assert.equal(pinnedNode, "24.15.0");
  assert.deepEqual(lock.packages[""].engines, manifest.engines);
  assert.match(manifest.devDependencies["@types/node"], /^\^24\./);
  assert.match(lock.packages["node_modules/@types/node"].version, /^24\./);
  const workflows = new URL(".github/workflows/", root);
  for (const file of readdirSync(workflows).filter(name => /\.ya?ml$/.test(name))) {
    const text = readFileSync(new URL(file, workflows), "utf8");
    assert.match(text, /node-version-file: (?:workflow-tool\/)?\.node-version/, file);
    assert.doesNotMatch(text, /node-version:\s*["']?22/, file);
    assert.ok(text.includes(`npm install --global ${manifest.packageManager}`), `${file}: npm is not pinned`);
    assert.match(text, /npm run toolchain:check/, file);
    assert.ok(text.indexOf("npm run toolchain:check") < text.indexOf("npm ci"), `${file}: check before install`);
  }
});
