// Tool W only: no Vite/Rollup dependency is imported or executed here.
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_L = "e35e58e60e5446323ba03f8c9185ffff3090ef60";
export const SOURCE_TREE = "376a38fe77ef74157cbe1f20668e3d42f1e8385d";
export const TARGET_SRI = "sha512-KknJ50kTInJ7qIScF3jeaFRpMpE8/lfiTdzf/twXyPBLAGrLRTmkz3AdTnKeh40X8k9L2fdYwEp/42WGXIRGcg==";
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export const safeRelative = name => typeof name === "string" && name.length > 0
  && !/[\\:\x00-\x1f<>|?*]/.test(name) && !path.posix.isAbsolute(name)
  && name.split("/").every(part => part !== "" && part !== "." && part !== ".."
    && !/[. ]$/.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));

// Canonicalize actual existing files; never identify a package by basename,
// substring, casefold, or a guessed suffix stripped from a virtual module ID.
export function identifyFile(id, targetRoot) {
  if (typeof id !== "string" || id.includes("\0") || /[?#]/.test(id)) return { id, kind: "unknown" };
  try {
    const input = id.startsWith("file:") ? fileURLToPath(id) : id;
    if (!path.isAbsolute(input)) return { id, kind: "unknown" };
    const physical = realpathSync(input), target = realpathSync(targetRoot);
    const fileStat = statSync(physical, { bigint: true }), rootStat = statSync(target, { bigint: true });
    if (!fileStat.isFile() || !rootStat.isDirectory() || fileStat.dev === 0n || fileStat.ino === 0n
      || rootStat.dev === 0n || rootStat.ino === 0n) return { id, kind: "unknown" };
    const relative = path.relative(target, physical);
    const within = relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
    const bytes = readFileSync(physical);
    return { id, kind: within ? "target" : "file", physical, sha256: digest(bytes), bytes: bytes.length,
      device: String(fileStat.dev), inode: String(fileStat.ino), targetRoot: target,
      targetDevice: String(rootStat.dev), targetInode: String(rootStat.ino) };
  } catch (error) { return { id, kind: "unknown", error: error.code ?? "UNKNOWN" }; }
}

export function diskInventory(directory) {
  const entries = [];
  function visit(current, relative = "") {
    if (!lstatSync(current).isDirectory() || lstatSync(current).isSymbolicLink()) throw new Error("Output root/directory is not plain");
    for (const name of readdirSync(current).sort()) {
      const next = relative ? `${relative}/${name}` : name;
      if (!safeRelative(next)) throw new Error("Unsafe output path");
      const full = path.join(current, name), stat = lstatSync(full);
      if (stat.isSymbolicLink()) throw new Error("Output links/reparse paths are not attributed");
      if (stat.isDirectory()) visit(full, next);
      else if (stat.isFile()) { const bytes = readFileSync(full); entries.push({ fileName: next, bytes: bytes.length, sha256: digest(bytes) }); }
      else throw new Error("Special output file");
    }
  }
  visit(directory);
  return entries.sort((a, b) => a.fileName.localeCompare(b.fileName));
}

// Three states, never a legal conclusion. Rollup's modules/renderedLength are
// contribution hints, not a complete final-byte provenance map. In particular a
// zero-length or missing final module entry cannot prove that transformed,
// inlined, asset, sourcemap or plugin-emitted target bytes did not escape.
export function classifyAudit(report) {
  const unknown = [], included = [];
  const bad = message => unknown.push(message);
  if (report.schema !== 1 || report.applicationSource !== SOURCE_L || report.applicationTree !== SOURCE_TREE) bad("wrong-or-missing-source-identity");
  if (!report.applicationSourceVerified || !report.targetIdentityVerified || !report.configPreserved || !report.moduleGraphComplete || !report.finalHooksComplete) bad("incomplete-observer-prerequisites");
  if (!Array.isArray(report.modules) || !Array.isArray(report.outputs) || !Array.isArray(report.diskFiles)) return { state: "indeterminate", reasons: [...unknown, "missing-inventory"] };
  const moduleIds = new Map();
  for (const item of report.modules) {
    if (moduleIds.has(item.id)) bad("duplicate-module-id");
    moduleIds.set(item.id, item);
    if (!item.identity || item.identity.kind === "unknown" || item.external) bad(`unresolved-module:${item.id}`);
  }
  for (const item of report.modules) {
    if (!Array.isArray(item.imports) || !Array.isArray(item.dynamicImports)) bad(`missing-module-edges:${item.id}`);
    else for (const id of [...item.imports, ...item.dynamicImports]) if (!moduleIds.has(id)) bad(`missing-graph-module:${id}`);
  }
  const outputNames = new Map(), foldedNames = new Set();
  for (const output of report.outputs) {
    if (!safeRelative(output.fileName) || outputNames.has(output.fileName) || foldedNames.has(output.fileName.toLowerCase())) bad("unsafe-or-duplicate-output");
    outputNames.set(output.fileName, output); foldedNames.add(output.fileName.toLowerCase());
    if (!Number.isSafeInteger(output.bytes) || output.bytes < 0 || !/^[a-f0-9]{64}$/.test(output.sha256 ?? "")) bad("invalid-output-digest");
    if (!Array.isArray(output.origins)) { bad(`missing-origins:${output.fileName}`); continue; }
    for (const origin of output.origins) {
      if (origin.kind === "target" && output.type === "asset" && origin.sha256 === output.sha256) included.push(`target-asset-bytes:${output.fileName}:${origin.id}`);
      else if (origin.kind === "target") bad(`target-origin-needs-contribution-proof:${output.fileName}:${origin.id}`);
      if (origin.kind === "unknown") bad(`unknown-origin:${output.fileName}:${origin.id}`);
    }
    if (output.type === "chunk") {
      if (!Array.isArray(output.moduleIds) || !Array.isArray(output.contributions) || !Array.isArray(output.imports) || !Array.isArray(output.dynamicImports)) {
        bad(`incomplete-chunk:${output.fileName}`); continue;
      }
      const contributionIds = output.contributions.map(item => item.id);
      if (new Set(contributionIds).size !== contributionIds.length || contributionIds.length !== output.moduleIds.length
        || output.moduleIds.some(id => !contributionIds.includes(id))) bad(`incomplete-module-map:${output.fileName}`);
      for (const contribution of output.contributions) {
        const module = moduleIds.get(contribution.id);
        if (!module) bad(`chunk-module-missing:${contribution.id}`);
        // Zero length is NOT exclusion evidence, even if exports disappeared.
        if (module?.identity.kind === "target") {
          if (contribution.renderedCodeSha256 && contribution.renderedCodeSha256 !== digest("")
            && contribution.renderedCodeSha256 === output.sha256) included.push(`exact-target-rendered-output:${output.fileName}:${contribution.id}`);
          else bad(`target-final-contribution-unproved:${output.fileName}:${contribution.id}`);
        }
      }
    } else if (output.type !== "asset") bad(`unknown-output-type:${output.fileName}`);
    // The only exclusion certificate this version can independently verify is
    // byte identity to exactly one non-target physical origin. No trusted boolean
    // claiming "all mappings complete" is accepted from a caller/plugin.
    if (output.origins.length !== 1 || output.origins[0]?.kind !== "file"
      || output.origins[0]?.sha256 !== output.sha256 || output.origins[0]?.bytes !== output.bytes) bad(`final-byte-lineage-unproved:${output.fileName}`);
  }
  for (const output of report.outputs) {
    if (output.type === "chunk") for (const imported of [...(output.imports ?? []), ...(output.dynamicImports ?? [])]) {
      if (!outputNames.has(imported)) bad(`missing-or-external-chunk:${imported}`);
    }
  }
  const actual = new Map();
  for (const file of report.diskFiles) {
    if (actual.has(file.fileName) || !safeRelative(file.fileName)) bad("duplicate-or-unsafe-disk-path");
    actual.set(file.fileName, file);
    const expected = outputNames.get(file.fileName);
    if (!expected || expected.sha256 !== file.sha256 || expected.bytes !== file.bytes) bad(`disk-output-mismatch:${file.fileName}`);
  }
  if (!report.outputs.length || actual.size !== outputNames.size || [...outputNames.keys()].some(name => !actual.has(name))) bad("incomplete-distribution-inventory");
  const targetLoaded = report.modules.some(item => item.identity?.kind === "target");
  if (targetLoaded && !included.length) bad("target-loaded-but-final-contribution-unprovable");
  if (included.length) return { state: "included", reasons: [...new Set([...included, ...unknown])] };
  return { state: unknown.length ? "indeterminate" : "excluded", reasons: [...new Set(unknown)] };
}

export function assertFinalDisk(report, directory) {
  const current = diskInventory(directory);
  const sorted = values => [...values].sort((a, b) => a.fileName.localeCompare(b.fileName));
  if (JSON.stringify(sorted(report.diskFiles)) !== JSON.stringify(current)) throw new Error("Final frontend bytes/file set changed after the observer");
  return classifyAudit({ ...report, diskFiles: current });
}
