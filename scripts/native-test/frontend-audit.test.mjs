import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { SOURCE_L, SOURCE_TREE, digest, classifyAudit, identifyFile, diskInventory, assertFinalDisk, safeRelative } from "./frontend-audit.mjs";
import { prepareViteArgv } from "./vite-audit-preload.mjs";
import { verifyInstalledIdentity, verifyFiniteAssociations } from "./source-guard.mjs";
import { fileURLToPath } from "node:url";

function valid() {
  const identity = { id: "/source/only.js", kind: "file", sha256: digest("export const a=1;"), bytes: 17 };
  const output = { type: "chunk", fileName: "entry.js", sha256: identity.sha256, bytes: identity.bytes,
    origins: [identity], moduleIds: [identity.id], imports: [], dynamicImports: [],
    contributions: [{ id: identity.id, renderedLength: 17, renderedCodeSha256: identity.sha256 }] };
  return { schema: 1, applicationSource: SOURCE_L, applicationTree: SOURCE_TREE, targetIdentityVerified: true,
    applicationSourceVerified: true, configPreserved: true, moduleGraphComplete: true, finalHooksComplete: true,
    modules: [{ id: identity.id, identity, external: false, imports: [], dynamicImports: [] }], outputs: [output],
    diskFiles: [{ fileName: output.fileName, bytes: output.bytes, sha256: output.sha256 }] };
}
function appendTarget(r, { fileName = "target.js", length = 12, code = "target-code;" } = {}) {
  const identity = { id: "/source/node_modules/html-parse-stringify/dist/module.js", kind: "target", sha256: digest(code), bytes: code.length };
  r.modules.push({ id: identity.id, identity, imports: [], dynamicImports: [] });
  r.outputs.push({ type: "chunk", fileName, bytes: code.length, sha256: digest(code), origins: [identity],
    moduleIds: [identity.id], imports: [], dynamicImports: [], contributions: [{ id: identity.id, renderedLength: length, renderedCodeSha256: code === null ? null : digest(code) }] });
  r.diskFiles.push({ fileName, bytes: code.length, sha256: digest(code) });
  return identity;
}
const unknown = r => assert.equal(classifyAudit(r).state, "indeterminate");

test("complete byte-preserving final outputs with no target or unknown origins can be excluded", () => {
  assert.deepEqual(classifyAudit(valid()), { state: "excluded", reasons: [] });
});
test("target code in a static chunk is included", () => { const r = valid(); appendTarget(r); assert.equal(classifyAudit(r).state, "included"); });
test("dynamic chunk traversal finds target code rather than inspecting only the entry", () => {
  const r = valid(); appendTarget(r, { fileName: "dynamic/target.js" }); r.outputs[0].dynamicImports = ["dynamic/target.js"];
  assert.equal(classifyAudit(r).state, "included");
});
test("renderedLength zero cannot hide nonempty emitted target code", () => { const r = valid(); appendTarget(r, { length: 0 }); assert.equal(classifyAudit(r).state, "included"); });
test("positive pre-minifier renderedLength alone does not prove final included bytes", () => {
  const r = valid(); appendTarget(r); r.outputs[1].sha256 = digest("minifier-or-plugin-rewritten");
  r.diskFiles[1].sha256 = r.outputs[1].sha256; unknown(r);
});
test("zero rendered code and removed exports are unknown, not an absence certificate", () => {
  const r = valid(); appendTarget(r, { length: 0, code: "" }); r.outputs[1].contributions[0].removedExports = ["parse", "stringify"]; unknown(r);
});
test("target loaded then absent from rendered modules remains unknown for inlining/side effects/reexports", () => {
  const r = valid(); r.modules.push({ id: "target-loaded", identity: { kind: "target" } }); unknown(r);
});
for (const id of ["\0concatenated:non-target-and-target", "/source/file.js?commonjs-proxy", "virtual:source-wrapper"]) {
  test(`virtual or concatenated module cannot certify provenance: ${JSON.stringify(id)}`, () => {
    const r = valid(); r.modules.push({ id, identity: { kind: "unknown" } }); unknown(r);
  });
}
test("unknown output asset attribution blocks even when all chunks are known", () => {
  const r = valid(); r.outputs.push({ type: "asset", fileName: "asset.dat", bytes: 2, sha256: digest("??"), origins: [] });
  r.diskFiles.push({ fileName: "asset.dat", bytes: 2, sha256: digest("??") }); unknown(r);
});
test("exact target source distributed as an asset or map is included", () => {
  const r = valid(); const i = { id: "target-src", kind: "target", bytes: 4, sha256: digest("code") };
  r.outputs.push({ type: "asset", fileName: "source.js", bytes: 4, sha256: i.sha256, origins: [i] });
  r.diskFiles.push({ fileName: "source.js", bytes: 4, sha256: i.sha256 }); assert.equal(classifyAudit(r).state, "included");
});
test("sourcemap with uncertain source or embedded source content is not excluded", () => {
  const r = valid(); r.outputs.push({ type: "asset", fileName: "entry.js.map", bytes: 2, sha256: digest("{}"), origins: [{ id: "../unknown", kind: "unknown" }] });
  r.diskFiles.push({ fileName: "entry.js.map", bytes: 2, sha256: digest("{}") }); unknown(r);
});
test("minified/rewritten chunk bytes cannot be certified merely by physical module IDs", () => {
  const r = valid(); r.outputs[0].sha256 = digest("different-generated-output"); r.diskFiles[0].sha256 = r.outputs[0].sha256; unknown(r);
});
test("unresolved external import blocks exclusion", () => { const r = valid(); r.modules[0].external = true; unknown(r); });
test("missing dynamic output cannot silently disappear from inventory", () => { const r = valid(); r.outputs[0].dynamicImports.push("missing.js"); unknown(r); });
test("missing static output cannot silently disappear from inventory", () => { const r = valid(); r.outputs[0].imports.push("missing.js"); unknown(r); });
test("incomplete contribution map blocks exclusion", () => { const r = valid(); r.outputs[0].moduleIds.push("lost-module"); unknown(r); });
test("unresolved graph edges cannot be called a complete attribution graph", () => {
  const r = valid(); r.modules[0].dynamicImports.push("unlisted-module"); unknown(r);
});
test("missing final source inventory/empty build never proves absence", () => {
  const r = valid(); r.outputs = []; r.diskFiles = []; unknown(r);
});
test("byte-identical non-target asset has a verifiable exclusion certificate", () => {
  const r = valid(); const identity = { id: "/source/plain.css", kind: "file", bytes: 4, sha256: digest("a{}\n") };
  r.outputs.push({ type: "asset", fileName: "plain.css", bytes: 4, sha256: identity.sha256, origins: [identity] });
  r.diskFiles.push({ fileName: "plain.css", bytes: 4, sha256: identity.sha256 }); assert.equal(classifyAudit(r).state, "excluded");
});
test("duplicate module metadata is unknown", () => { const r = valid(); r.modules.push(r.modules[0]); unknown(r); });
test("duplicate/case-colliding output file names are unknown", () => {
  for (const name of ["entry.js", "ENTRY.JS"]) { const r = valid(); r.outputs.push({ ...r.outputs[0], fileName: name }); unknown(r); }
});
test("unexpected or missing disk output is unknown", () => {
  const r = valid(); r.diskFiles.push({ fileName: "unlisted.js", bytes: 0, sha256: digest("") }); unknown(r);
  const missing = valid(); missing.diskFiles = []; unknown(missing);
});
test("disk bytes changed after generateBundle block", () => { const r = valid(); r.diskFiles[0].sha256 = digest("changed"); unknown(r); });
for (const prerequisite of ["applicationSourceVerified", "targetIdentityVerified", "configPreserved", "moduleGraphComplete", "finalHooksComplete"]) {
  test(`absence requires complete evidence prerequisite ${prerequisite}`, () => { const r = valid(); r[prerequisite] = false; unknown(r); });
}
test("different source identity/tree is unknown", () => { const r = valid(); r.applicationTree = "0".repeat(40); unknown(r); });
test("unsafe relative paths are rejected", () => { for (const name of ["../bad", "/bad", "C:/bad", "a\\bad", "a//bad", "a/./bad", ""]) assert.equal(safeRelative(name), false); });

function fixture(t) { const root = mkdtempSync(path.join(os.tmpdir(), "luxe-W-synthetic-")); t.after(() => rmSync(root, { force: true, recursive: true })); return root; }
test("realpath package boundary follows a real alias, not a same-basename sibling", t => {
  const root = fixture(t), target = path.join(root, "target"), sibling = path.join(root, "target-other"), alias = path.join(root, "alias");
  mkdirSync(target); mkdirSync(sibling); writeFileSync(path.join(target, "module.js"), "own fixture only"); writeFileSync(path.join(sibling, "module.js"), "other fixture");
  symlinkSync(target, alias, process.platform === "win32" ? "junction" : "dir");
  const actual = identifyFile(path.join(alias, "module.js"), target);
  assert.equal(actual.kind, "target"); assert.equal(actual.physical, realpathSync(path.join(target, "module.js")));
  assert.equal(identifyFile(path.join(sibling, "module.js"), target).kind, "file");
  if (process.platform === "win32") assert.equal(identifyFile(path.join(target, "MODULE.JS"), target).inode, actual.inode);
  for (const id of ["\0" + path.join(target, "module.js"), path.join(target, "module.js") + "?proxy", path.join(target, "missing")]) assert.equal(identifyFile(id, target).kind, "unknown");
});
test("post-observer file set and byte changes are detected without running any code", t => {
  const root = fixture(t); writeFileSync(path.join(root, "entry.js"), "export const a=1;");
  const r = valid(); r.diskFiles = diskInventory(root);
  r.outputs[0].bytes = r.diskFiles[0].bytes; r.outputs[0].sha256 = r.diskFiles[0].sha256;
  r.outputs[0].origins[0].bytes = r.diskFiles[0].bytes;
  assert.equal(assertFinalDisk(r, root).state, "excluded");
  writeFileSync(path.join(root, "entry.js"), "changed"); assert.throws(() => assertFinalDisk(r, root), /changed/);
});
test("preloader changes only exact flag-free Vite build argv, not npm/tsc or product flags", () => {
  const root = path.resolve("synthetic-root"), bin = path.join(root, "node_modules/vite/bin/vite.js");
  const same = value => value; const args = ["node", bin, "build"];
  assert.equal(prepareViteArgv(args, root, same), true); assert.deepEqual(args.slice(2, 4), ["build", "--config"]);
  assert.equal(prepareViteArgv(["node", path.join(root, "tsc.js"), "--noEmit"], root, same), false);
  assert.throws(() => prepareViteArgv(["node", bin, "build", "--sourcemap"], root, same), /unchanged/);
});
test("previously reviewed six Cargo/four npm exact-source notice associations still match L locks", () => {
  const result = verifyFiniteAssociations(fileURLToPath(new URL("../../", import.meta.url)));
  assert.equal(result.cargo, 6); assert.equal(result.npm, 4); assert.equal(result.primaryDocumentHashes, 5);
  assert.equal(result.htmlPendingFrontendAttribution, true);
});
test("exact locked archive member set and bytes, not a matching version label, establish target identity", t => {
  const root = fixture(t), target = path.join(root, "node_modules/html-parse-stringify");
  const identity = JSON.parse(readFileSync(new URL("./html-package-identity.json", import.meta.url), "utf8"));
  for (const member of identity.members) {
    const destination = path.join(target, member.path); mkdirSync(path.dirname(destination), { recursive: true });
    const source = new URL(`../../node_modules/html-parse-stringify/${member.path}`, import.meta.url);
    writeFileSync(destination, readFileSync(source));
  }
  assert.equal(verifyInstalledIdentity(root).memberCount, 10);
  writeFileSync(path.join(target, "injected.js"), "own fixture, never executed");
  assert.throws(() => verifyInstalledIdentity(root), /member set/);
  rmSync(path.join(target, "injected.js"));
  writeFileSync(path.join(target, "dist/html-parse-stringify.js"), "own changed fixture");
  assert.throws(() => verifyInstalledIdentity(root), /member set/);
});
test("observer has no output-mutating hooks and workflow is manual-only audit qualification, not packaging", () => {
  const observer = readFileSync(new URL("./vite-observer.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(observer, /\b(?:transform|load|resolveId|renderChunk|options|outputOptions)\s*\(/);
  assert.doesNotMatch(observer, /this\.emitFile|delete bundle|bundle\[[^\]]+\]\s*=/);
  const wrapper = readFileSync(new URL("./vite-audit-config.mjs", import.meta.url), "utf8");
  assert.match(wrapper, /\{ \.\.\.original, plugins:/); assert.match(wrapper, /observed\[key\] !== original\[key\]/);
  const workflow = readFileSync(new URL("../../.github/workflows/l-frontend-audit.yml", import.meta.url), "utf8");
  assert.match(workflow, /workflow_dispatch:/); assert.doesNotMatch(workflow, /^  (?:push|pull_request|schedule):/m);
  assert.match(workflow, /contents: read/); assert.doesNotMatch(workflow, /secrets\.|contents: write|cargo\s|tauri\s|gh release|signer|--no-bundle/);
  assert.match(workflow, /npm run build/); assert.match(workflow, /rustAuthorized = \$false/);
});
