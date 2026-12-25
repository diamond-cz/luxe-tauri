// W2 own pure proof logic. No npm/bundler code executes in this module.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const SOURCE_L = "e35e58e60e5446323ba03f8c9185ffff3090ef60";
export const SOURCE_TREE = "376a38fe77ef74157cbe1f20668e3d42f1e8385d";
export const TARGET_SRI = "sha512-KknJ50kTInJ7qIScF3jeaFRpMpE8/lfiTdzf/twXyPBLAGrLRTmkz3AdTnKeh40X8k9L2fdYwEp/42WGXIRGcg==";
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export const safeRelative = name => typeof name === "string" && name.length > 0 && !/[\\:\x00-\x1f<>|?*]/.test(name)
  && !path.posix.isAbsolute(name) && name.split("/").every(p => p && p !== "." && p !== ".."
    && !/[. ]$/.test(p) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p));
export function identifyFile(id, targetRoot) {
  if (typeof id !== "string" || id.includes("\0") || /[?#]/.test(id)) return { id, kind: "unknown" };
  try {
    const input = id.startsWith("file:") ? fileURLToPath(id) : id;
    if (!path.isAbsolute(input)) return { id, kind: "unknown" };
    const physical = realpathSync(input), target = realpathSync(targetRoot), stat = statSync(physical, { bigint: true });
    if (!stat.isFile() || stat.dev === 0n || stat.ino === 0n) return { id, kind: "unknown" };
    const relative = path.relative(target, physical);
    const within = relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
    const bytes = readFileSync(physical);
    return { id, kind: within ? "target" : "file", physical, bytes: bytes.length, sha256: digest(bytes), device: String(stat.dev), inode: String(stat.ino) };
  } catch (error) { return { id, kind: "unknown", error: error.code ?? "UNKNOWN" }; }
}
export function diskInventory(directory) {
  const files = [];
  function visit(base, prefix = "") {
    const root = lstatSync(base); if (!root.isDirectory() || root.isSymbolicLink()) throw new Error("Nonplain output directory");
    for (const name of readdirSync(base).sort()) {
      const relative = prefix ? `${prefix}/${name}` : name, full = path.join(base, name), stat = lstatSync(full);
      if (!safeRelative(relative) || stat.isSymbolicLink()) throw new Error("Unsafe output/link");
      if (stat.isDirectory()) visit(full, relative);
      else if (stat.isFile()) { const bytes = readFileSync(full); files.push({ fileName: relative, bytes: bytes.length, sha256: digest(bytes) }); }
      else throw new Error("Special output file");
    }
  }
  visit(directory); return files.sort((a, b) => a.fileName.localeCompare(b.fileName));
}
export function classifyAudit(r) {
  const reasons = [], included = [];
  if (r.schema !== 2 || r.applicationSource !== SOURCE_L || r.applicationTree !== SOURCE_TREE) reasons.push("source-identity");
  for (const k of ["applicationSourceVerified", "targetIdentityVerified", "contractVerified", "configPreserved", "moduleGraphComplete", "finalHooksComplete", "channelsVerified", "derivedClosureVerified"]) if (r[k] !== true) reasons.push(`missing:${k}`);
  if (![r.modules, r.outputs, r.diskFiles].every(Array.isArray)) return { state: "indeterminate", reasons: [...reasons, "inventory-missing"] };
  const graph = new Map();
  for (const m of r.modules) {
    if (graph.has(m.id) || !["file", "target", "derived", "builtin", "source-proxy"].includes(m.identity?.kind) || m.external) reasons.push(`unknown-module:${m.id}`);
    graph.set(m.id, m);
  }
  const closure = new Set(r.modules.filter(m => ["target", "derived"].includes(m.identity?.kind)).map(m => m.id));
  for (const m of r.modules) {
    if (![m.imports, m.dynamicImports].every(Array.isArray)) { reasons.push(`edges-missing:${m.id}`); continue; }
    for (const id of [...m.imports, ...m.dynamicImports]) if (!graph.has(id)) reasons.push(`edge-missing:${id}`);
    if (closure.has(m.id)) {
      if (m.isIncluded !== false) reasons.push(`generation-not-explicitly-excluded:${m.id}`);
      if (m.isEntry !== false || m.syntheticNamedExports !== false || !Array.isArray(m.dynamicImporters) || m.dynamicImporters.length
        || !Array.isArray(m.implicitBefore) || m.implicitBefore.length || !Array.isArray(m.implicitAfter) || m.implicitAfter.length
        || m.namespaceEscape !== false || m.transformPreserved !== true) reasons.push(`target-escape-or-transform:${m.id}`);
    }
    if (m.isIncluded === true && m.retainedTargetBinding === true) reasons.push(`retained-binding:${m.id}`);
  }
  const names = new Map(), folded = new Set();
  for (const o of r.outputs) {
    if (!safeRelative(o.fileName) || names.has(o.fileName) || folded.has(o.fileName.toLowerCase())) reasons.push("output-path-duplicate");
    names.set(o.fileName, o); folded.add(o.fileName.toLowerCase());
    if (!/^[a-f0-9]{64}$/.test(o.sha256 ?? "") || !Number.isSafeInteger(o.bytes)) reasons.push("output-hash");
    if (o.targetCopied === true || o.targetMap === true) included.push(`target-output-copy:${o.fileName}`);
    if (o.channelVerified !== true) reasons.push(`output-channel:${o.fileName}`);
    if (o.type === "chunk") {
      if (![o.moduleIds, o.contributions, o.imports, o.dynamicImports, o.retainedBindingIds].every(Array.isArray)) { reasons.push("chunk-incomplete"); continue; }
      if (o.facadeModuleId && closure.has(o.facadeModuleId)) reasons.push(`target-facade:${o.fileName}`);
      for (const id of o.retainedBindingIds) if (closure.has(id)) reasons.push(`retained-chunk-binding:${id}`);
      if (new Set(o.moduleIds).size !== o.moduleIds.length || o.moduleIds.length !== o.contributions.length || o.moduleIds.some(id => !o.contributions.some(c => c.id === id))) reasons.push("contribution-map");
      for (const c of o.contributions) {
        if (!graph.has(c.id)) reasons.push(`unknown-contribution:${c.id}`);
        if (closure.has(c.id) && (c.renderedLength !== 0 || ![null, digest("")].includes(c.renderedCodeSha256) || !Array.isArray(c.renderedExports) || c.renderedExports.length)) reasons.push(`nonempty-target-render-input:${c.id}`);
      }
      for (const id of [...o.imports, ...o.dynamicImports]) if (!names.has(id) && !r.outputs.some(x => x.fileName === id)) reasons.push(`chunk-missing:${id}`);
    } else if (o.type !== "asset") reasons.push("output-type");
  }
  const actual = new Set();
  for (const f of r.diskFiles) {
    const o = names.get(f.fileName); if (actual.has(f.fileName) || !o || o.sha256 !== f.sha256 || o.bytes !== f.bytes) reasons.push(`disk-mismatch:${f.fileName}`);
    actual.add(f.fileName);
  }
  if (!names.size || names.size !== actual.size) reasons.push("disk-set-incomplete");
  if (included.length) return { state: "included", reasons: [...new Set([...included, ...reasons])] };
  return { state: reasons.length ? "indeterminate" : "excluded", reasons: [...new Set(reasons)] };
}
export function assertFinalDisk(report, directory) {
  const diskFiles = diskInventory(directory);
  if (JSON.stringify(diskFiles) !== JSON.stringify(report.diskFiles)) throw new Error("Audited dist file set/bytes changed");
  return classifyAudit({ ...report, diskFiles });
}
