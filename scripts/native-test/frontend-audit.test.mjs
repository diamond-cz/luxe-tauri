import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync, symlinkSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCE_L, SOURCE_TREE, digest, classifyAudit, identifyFile, diskInventory, assertFinalDisk, safeRelative } from "./frontend-audit.mjs";
import { prepareViteArgv } from "./vite-audit-preload.mjs";
import { verifyInstalledIdentity, verifyFiniteAssociations } from "./source-guard.mjs";
import { AUDIT_TOOL_STATUS, AUDIT_CANCELLATION_CODE, rejectCancelledAuditExecution } from "./tool-policy.mjs";
import auditConfig from "./vite-audit-config.mjs";
import { createFrontendObserver } from "./vite-observer.mjs";
import { resolveObservedId, verifyImplementation } from "./locked-contract.mjs";

// Synthetic metadata only. These true flags are fixture prerequisites, not
// evidence that a real bundle, plugin contract or distribution was reviewed.
function valid() {
  const identity = { id: "/source/only.js", kind: "file" };
  const output = { type: "chunk", fileName: "entry.js", sha256: digest("export const a=1;"), bytes: 17,
    channelVerified: true, targetCopied: false, targetMap: false, moduleIds: [identity.id],
    imports: [], dynamicImports: [], retainedBindingIds: [], facadeModuleId: null,
    contributions: [{ id: identity.id, renderedLength: 17, renderedCodeSha256: digest("export const a=1;"), renderedExports: ["a"] }] };
  return { schema: 2, applicationSource: SOURCE_L, applicationTree: SOURCE_TREE, targetIdentityVerified: true,
    applicationSourceVerified: true, contractVerified: true, configPreserved: true, moduleGraphComplete: true,
    finalHooksComplete: true, channelsVerified: true, derivedClosureVerified: true,
    modules: [{ id: identity.id, identity, external: false, imports: [], dynamicImports: [], isIncluded: true }], outputs: [output],
    diskFiles: [{ fileName: output.fileName, bytes: output.bytes, sha256: output.sha256 }] };
}
function appendTarget(r, changes = {}) {
  const id = "/source/node_modules/html-parse-stringify/dist/module.js";
  const module = { id, identity: { kind: "target" }, external: false, imports: [], dynamicImports: [],
    isIncluded: false, isEntry: false, syntheticNamedExports: false, dynamicImporters: [],
    implicitBefore: [], implicitAfter: [], namespaceEscape: false, transformPreserved: true, ...changes };
  r.modules.push(module); r.outputs[0].moduleIds.push(id);
  r.outputs[0].contributions.push({ id, renderedLength: 0, renderedCodeSha256: null, renderedExports: [] });
  return module;
}
const unknown = r => assert.equal(classifyAudit(r).state, "indeterminate");
function addAsset(r, fileName, changes = {}) {
  const output = { type: "asset", fileName, bytes: 4, sha256: digest("data"), channelVerified: true, ...changes };
  r.outputs.push(output); r.diskFiles.push({ fileName, bytes: output.bytes, sha256: output.sha256 }); return output;
}

test("saved schema2 classifier accepts a complete synthetic non-target graph, never authorizes execution", () => {
  assert.deepEqual(classifyAudit(valid()), { state: "excluded", reasons: [] });
  assert.equal(AUDIT_TOOL_STATUS, "cancelled-source-archive");
});
test("loaded target requires explicit GENERATE false and empty contributions under all contract prerequisites", () => {
  const r = valid(); appendTarget(r); assert.equal(classifyAudit(r).state, "excluded");
});
for (const value of [null, undefined, true]) test(`missing/null/true generation inclusion stays blocked: ${String(value)}`, () => {
  const r = valid(); appendTarget(r, { isIncluded: value }); unknown(r);
});
for (const [field, value] of [["isEntry", true], ["syntheticNamedExports", "exports"], ["dynamicImporters", ["entry"]],
  ["implicitBefore", ["entry"]], ["implicitAfter", ["entry"]], ["namespaceEscape", true], ["transformPreserved", false]]) {
  test(`target escape/transform flag blocks exclusion: ${field}`, () => { const r = valid(); appendTarget(r, { [field]: value }); unknown(r); });
}
test("renderedLength zero alone is not proof when target rendered code/exports still contribute", () => {
  const r = valid(); appendTarget(r); r.outputs[0].contributions[1].renderedCodeSha256 = digest("target code"); unknown(r);
  r.outputs[0].contributions[1].renderedCodeSha256 = null; r.outputs[0].contributions[1].renderedExports = ["parse"]; unknown(r);
});
test("nonzero target contribution blocks even if a later minifier might remove it", () => {
  const r = valid(); appendTarget(r); r.outputs[0].contributions[1].renderedLength = 2; unknown(r);
});
test("target dynamic facade and retained binding cannot escape the closure", () => {
  const r = valid(); const m = appendTarget(r); r.outputs[0].facadeModuleId = m.id; unknown(r);
  r.outputs[0].facadeModuleId = null; r.outputs[0].retainedBindingIds = [m.id]; unknown(r);
});
test("a target-derived proxy without a verified derivation closure remains blocked", () => {
  const r = valid(); appendTarget(r, { identity: { kind: "derived" } }); r.derivedClosureVerified = false; unknown(r);
});
for (const id of ["\0unknown-concatenation", "/source/file.js?unknown-proxy", "virtual:unproved"]) {
  test(`unknown ID remains failclosed: ${JSON.stringify(id)}`, () => {
    const r = valid(); r.modules.push({ id, identity: { kind: "unknown" }, imports: [], dynamicImports: [] }); unknown(r);
  });
}
test("known synthetic helper and generated HTML do not demand unrelated byte-preserving output", () => {
  const r = valid(); r.modules.push({ id: "fixed-helper", identity: { kind: "builtin" }, imports: [], dynamicImports: [] });
  addAsset(r, "index.html"); assert.equal(classifyAudit(r).state, "excluded");
});
test("unknown output channels still block under the synthetic target-specific contract", () => {
  const r = valid(); addAsset(r, "unknown.dat", { channelVerified: false }); unknown(r);
});
for (const flag of ["targetCopied", "targetMap"]) test(`actual target copy/map report is included and blocked: ${flag}`, () => {
  const r = valid(); addAsset(r, "source.dat", { [flag]: true }); assert.equal(classifyAudit(r).state, "included");
});
for (const prerequisite of ["applicationSourceVerified", "targetIdentityVerified", "contractVerified", "configPreserved",
  "moduleGraphComplete", "finalHooksComplete", "channelsVerified", "derivedClosureVerified"]) {
  test(`synthetic exclusion requires ${prerequisite}`, () => { const r = valid(); r[prerequisite] = false; unknown(r); });
}
test("wrong schema/source/tree and missing inventories are unknown", () => {
  for (const change of [{ schema: 1 }, { applicationSource: "wrong" }, { applicationTree: "wrong" }, { outputs: null }]) unknown({ ...valid(), ...change });
});
test("static/dynamic missing chunks, graph edges and external modules cannot disappear", () => {
  for (const dynamic of [false, true]) { const r = valid(); r.outputs[0][dynamic ? "dynamicImports" : "imports"].push("missing.js"); unknown(r); }
  const missing = valid(); missing.modules[0].imports.push("unlisted"); unknown(missing);
  const external = valid(); external.modules[0].external = true; unknown(external);
});
test("duplicate module/contribution/output and case-colliding names are rejected", () => {
  const m = valid(); m.modules.push(m.modules[0]); unknown(m);
  const c = valid(); c.outputs[0].moduleIds.push("lost"); unknown(c);
  for (const name of ["entry.js", "ENTRY.JS"]) { const r = valid(); r.outputs.push({ ...r.outputs[0], fileName: name }); unknown(r); }
});
test("disk file set and hashes must exactly match observed outputs", () => {
  for (const mutate of [r => { r.diskFiles = []; }, r => { r.diskFiles.push({ fileName: "unlisted", bytes: 0, sha256: digest("") }); },
    r => { r.diskFiles[0].sha256 = digest("changed"); }]) { const r = valid(); mutate(r); unknown(r); }
});
test("unsafe relative Windows paths are not valid output names", () => {
  for (const name of ["../bad", "/bad", "C:/bad", "a\\bad", "a//bad", "a/./bad", "nul", "dir/trailing.", ""]) assert.equal(safeRelative(name), false);
});
function fixture(t) { const root = mkdtempSync(path.join(os.tmpdir(), "luxe-archive-test-")); t.after(() => rmSync(root, { force: true, recursive: true })); return root; }
test("actual file identity follows a physical alias without confusing a same-basename sibling", t => {
  const root = fixture(t), target = path.join(root, "target"), sibling = path.join(root, "target-other"), alias = path.join(root, "alias");
  mkdirSync(target); mkdirSync(sibling); writeFileSync(path.join(target, "module.js"), "own fixture"); writeFileSync(path.join(sibling, "module.js"), "other fixture");
  symlinkSync(target, alias, process.platform === "win32" ? "junction" : "dir");
  const actual = identifyFile(path.join(alias, "module.js"), target); assert.equal(actual.kind, "target");
  assert.equal(actual.physical, realpathSync(path.join(target, "module.js")));
  assert.equal(identifyFile(path.join(sibling, "module.js"), target).kind, "file");
  if (process.platform === "win32") assert.equal(identifyFile(path.join(target, "MODULE.JS"), target).inode, actual.inode);
  for (const id of ["\0" + path.join(target, "module.js"), path.join(target, "module.js") + "?proxy", path.join(target, "missing")]) assert.equal(identifyFile(id, target).kind, "unknown");
});
test("post-observer byte/file changes fail closed without executing output code", t => {
  const root = fixture(t); writeFileSync(path.join(root, "entry.js"), "export const a=1;"); const r = valid();
  r.diskFiles = diskInventory(root); r.outputs[0].bytes = r.diskFiles[0].bytes;
  assert.equal(assertFinalDisk(r, root).state, "excluded");
  writeFileSync(path.join(root, "entry.js"), "changed"); assert.throws(() => assertFinalDisk(r, root), /changed/);
});
test("archived argv helper is pure and accepts only exact original Vite build flags", () => {
  const root = path.resolve("synthetic-root"), bin = path.join(root, "node_modules/vite/bin/vite.js"), same = value => value;
  const args = ["node", bin, "build"]; assert.equal(prepareViteArgv(args, root, same), true); assert.deepEqual(args.slice(2, 4), ["build", "--config"]);
  assert.equal(prepareViteArgv(["node", path.join(root, "tsc.js"), "--noEmit"], root, same), false);
  assert.throws(() => prepareViteArgv(["node", bin, "build", "--sourcemap"], root, same), /unchanged/);
});
test("finite six Cargo/four npm old-source associations remain data, not renewed distribution clearance", () => {
  const r = verifyFiniteAssociations(fileURLToPath(new URL("../../", import.meta.url)));
  assert.equal(r.cargo, 6); assert.equal(r.npm, 4); assert.equal(r.primaryDocumentHashes, 5); assert.equal(r.htmlPendingFrontendAttribution, true);
});
test("exact target member set and bytes are checked without executing package code", t => {
  const root = fixture(t), target = path.join(root, "node_modules/html-parse-stringify");
  const identity = JSON.parse(readFileSync(new URL("./html-package-identity.json", import.meta.url), "utf8"));
  for (const member of identity.members) { const destination = path.join(target, member.path); mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, readFileSync(new URL(`../../node_modules/html-parse-stringify/${member.path}`, import.meta.url))); }
  assert.equal(verifyInstalledIdentity(root).memberCount, 10);
  writeFileSync(path.join(target, "injected.js"), "own fixture"); assert.throws(() => verifyInstalledIdentity(root), /member set/); rmSync(path.join(target, "injected.js"));
  writeFileSync(path.join(target, "dist/html-parse-stringify.js"), "changed"); assert.throws(() => verifyInstalledIdentity(root), /member set/);
});
test("locked contract is statically readable data; unknown IDs are not trusted without a verified contract", () => {
  const root = fileURLToPath(new URL("../../", import.meta.url)); const r = verifyImplementation(root);
  assert.equal(r.contract.versions.vite, "6.4.3"); assert.equal(r.contract.versions.rollup, "4.59.0");
  assert.equal(resolveObservedId("\0vite/preload-helper.js", root, root, () => ({ kind: "unknown" }), false).kind, "unknown");
  assert.equal(resolveObservedId("\0unrecognized-helper", root, root, () => ({ kind: "unknown" }), true).kind, "unknown");
});
test("cancelled observer and config entrypoints reject before filesystem or target bundler loading", async () => {
  assert.throws(rejectCancelledAuditExecution, { code: AUDIT_CANCELLATION_CODE });
  assert.throws(() => createFrontendObserver({}), { code: AUDIT_CANCELLATION_CODE });
  await assert.rejects(auditConfig({}), { code: AUDIT_CANCELLATION_CODE });
});
test("cancelled CLI and activated preload reject before a caller program can execute", t => {
  const root = fixture(t), marker = path.join(root, "must-not-exist");
  const env = { ...process.env, LUXE_AUDIT_SOURCE_ROOT: "does-not-exist", LUXE_AUDIT_REPORT: "does-not-exist" };
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL("./source-guard.mjs", import.meta.url)), "before", "missing"], { encoding: "utf8" });
  assert.notEqual(cli.status, 0); assert.match(cli.stderr, /ERR_LUXE_AUDIT_CANCELLED/);
  const preload = spawnSync(process.execPath, ["--import", new URL("./vite-audit-preload.mjs", import.meta.url).href,
    "--input-type=module", "-e", `import fs from 'node:fs';fs.writeFileSync(${JSON.stringify(marker)},'unexpected');`], { env, encoding: "utf8" });
  assert.notEqual(preload.status, 0); assert.match(preload.stderr, /ERR_LUXE_AUDIT_CANCELLED/); assert.equal(existsSync(marker), false);
});
test("manual-only workflow and observed-code hooks were not broadened or made a package entry", () => {
  const observer = readFileSync(new URL("./vite-observer.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(observer, /\b(?:transform|load|resolveId|renderChunk|options|outputOptions)\s*\(/);
  assert.doesNotMatch(observer, /this\.emitFile|delete bundle|bundle\[[^\]]+\]\s*=/);
  const workflow = readFileSync(new URL("../../.github/workflows/l-frontend-audit.yml", import.meta.url), "utf8");
  assert.match(workflow, /workflow_dispatch:/); assert.doesNotMatch(workflow, /^  (?:push|pull_request|schedule):/m);
  assert.match(workflow, /contents: read/); assert.doesNotMatch(workflow, /secrets\.|contents: write|cargo\s|tauri\s|gh release|signer|--no-bundle/);
  assert.match(workflow, /source-guard\.mjs before/); assert.match(workflow, /rustAuthorized = \$false/);
});
