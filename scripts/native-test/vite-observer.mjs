// Read-only Rollup output observer. Does not resolve/load/transform/render code,
// emit assets, rewrite maps, mutate bundle/options/config, or enable sourcemaps.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SOURCE_L, SOURCE_TREE, TARGET_SRI, digest, identifyFile, diskInventory, classifyAudit } from "./frontend-audit.mjs";
import { verifyInstalledIdentity, sourceSnapshot } from "./source-guard.mjs";

export function createFrontendObserver({ root, reportPath, originalConfig, resolvedFrom }) {
  const beforeSource = sourceSnapshot(root);
  const targetRoot = path.join(root, "node_modules/html-parse-stringify");
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  const target = JSON.parse(readFileSync(path.join(targetRoot, "package.json"), "utf8"));
  const expected = lock.packages["node_modules/html-parse-stringify"];
  if (target.name !== "html-parse-stringify" || target.version !== "3.0.1" || expected.version !== "3.0.1" || expected.integrity !== TARGET_SRI) throw new Error("Wrong exact target package/lock");
  let config, observed, graphCount = 0, configPreserved = false, snapshots = 0;
  const inspect = id => identifyFile(id, targetRoot);
  const data = { schema: 1, applicationSource: SOURCE_L, applicationTree: SOURCE_TREE, target: {
    name: target.name, version: target.version, sri: expected.integrity, physicalRoot: realpathSync(targetRoot),
    packageJsonSha256: digest(readFileSync(path.join(targetRoot, "package.json"))),
  }, targetIdentityVerified: false, configPreserved: false, moduleGraphComplete: false, finalHooksComplete: false,
  modules: [], outputs: [], diskFiles: [], limitations: [
    "Rollup public output metadata is not a complete final-byte attribution certificate.",
    "Virtual/concatenated/generated/minified outputs and unproven asset/map origins remain indeterminate.",
    "A target module loaded then removed is not proved absent from every output by renderedLength=0 or absence from modules.",
    "No Rust or packaging is authorized by this diagnostic-only W, even on an excluded result.",
  ] };
  function save() { mkdirSync(path.dirname(reportPath), { recursive: true }); writeFileSync(reportPath, `${JSON.stringify(data, null, 2)}\n`); }
  return {
    name: "luxe-fixed-L-read-only-attribution", enforce: "post",
    configResolved(resolved) {
      config = resolved;
      configPreserved = realpathSync(resolved.root) === realpathSync(root)
        && resolved.command === "build" && resolved.mode === "production"
        && resolved.build.minify === originalConfig.build.minify
        && resolved.build.sourcemap === originalConfig.build.sourcemap
        && resolved.build.target === originalConfig.build.target
        && resolved.build.rollupOptions.output.manualChunks === originalConfig.build.rollupOptions.output.manualChunks;
      if (!configPreserved) throw new Error("Resolved Vite build semantics differ from original L config");
      data.config = { originalConfigFile: resolvedFrom, wrapperConfigFile: resolved.configFile,
        mode: resolved.mode, target: resolved.build.target, minify: resolved.build.minify,
        sourcemap: resolved.build.sourcemap, outDir: resolved.build.outDir,
        originalPluginNames: originalConfig.plugins.flat(Infinity).filter(Boolean).map(item => item.name),
        resolvedPluginNames: resolved.plugins.map(item => item.name), argv: [...process.argv],
        originalConfigSha256: digest(readFileSync(resolvedFrom)) };
    },
    generateBundle: { order: "post", sequential: true, handler(options, bundle) {
      snapshots++;
      const ids = [...this.getModuleIds()]; graphCount = ids.length;
      data.modules = ids.map(id => {
        const info = this.getModuleInfo(id);
        return { id, identity: inspect(id), external: !info || info.isExternal,
          imports: info?.importedIds ?? [], dynamicImports: info?.dynamicallyImportedIds ?? [],
          transformedCodeSha256: typeof info?.code === "string" ? digest(info.code) : null };
      });
      data.outputs = Object.entries(bundle).map(([name, output]) => {
        const bytes = output.type === "chunk" ? Buffer.from(output.code) : typeof output.source === "string" ? Buffer.from(output.source) : Buffer.from(output.source);
        const origins = output.type === "chunk" ? Object.keys(output.modules).map(inspect)
          : (output.originalFileNames ?? []).map(inspect);
        // Distributed maps are outputs too; follow every source ID if resolvable.
        // Inline maps/data URLs have no trustworthy physical identity here.
        if (name.endsWith(".map")) {
          try { const map = JSON.parse(bytes.toString("utf8"));
            for (const id of map.sources ?? []) origins.push(inspect(path.isAbsolute(id) ? id : path.resolve(config.build.outDir, path.dirname(name), id)));
            if (!Array.isArray(map.sources) || !Array.isArray(map.sourcesContent)) origins.push({ id: "map-missing-content-or-sources", kind: "unknown" });
          } catch { origins.push({ id: "unparsed-map", kind: "unknown" }); }
        }
        if (output.type === "chunk" && output.map) for (const id of output.map.sources) origins.push(inspect(id));
        return { type: output.type, fileName: name, bytes: bytes.length, sha256: digest(bytes), origins,
          ...(output.type === "chunk" ? { moduleIds: [...output.moduleIds], imports: [...output.imports],
            dynamicImports: [...output.dynamicImports], contributions: Object.entries(output.modules).map(([id, m]) => ({
              id, originalLength: m.originalLength, renderedLength: m.renderedLength,
              renderedExports: m.renderedExports, removedExports: m.removedExports,
              renderedCodeSha256: typeof m.code === "string" ? digest(m.code) : null,
            })) } : {}) };
      });
      observed = true;
      data.outputOptions = { format: options.format, sourcemap: options.sourcemap };
    } },
    closeBundle: { order: "post", sequential: true, handler() {
      data.configPreserved = configPreserved;
      data.moduleGraphComplete = Boolean(observed && graphCount && snapshots === 1);
      data.finalHooksComplete = Boolean(observed && snapshots === 1);
      // Immutable package identity is checked against the exact archive member
      // hashes fixed in W, not merely a matching package.json/version string.
      try {
        data.exactInstalledTarget = verifyInstalledIdentity(root);
        data.targetIdentityVerified = true;
        const afterSource = sourceSnapshot(root);
        data.applicationSourceVerified = JSON.stringify(beforeSource) === JSON.stringify(afterSource);
        data.diskFiles = diskInventory(path.resolve(root, config.build.outDir));
      } catch (error) { data.captureError = error.code ?? error.message; }
      data.decision = classifyAudit(data);
      data.rustAuthorized = false; // Qualification W only; no package workflow yet.
      save();
      if (data.decision.state !== "excluded") this.error(`Frontend attribution ${data.decision.state}; Rust/ZIP forbidden. See attribution diagnostic ${reportPath}`);
    } },
  };
}
