import { rejectCancelledAuditExecution } from "./tool-policy.mjs";
// Observer draft retained as cancelled-source evidence, not an executable tool.
// Observer only: no transform/resolve/load/emit or output mutation hooks.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SOURCE_L, SOURCE_TREE, digest, identifyFile, diskInventory, classifyAudit } from "./frontend-audit.mjs";
import { sourceSnapshot, verifyInstalledIdentity } from "./source-guard.mjs";
import { verifyImplementation, verifyResolved, resolveObservedId } from "./locked-contract.mjs";

export function createFrontendObserver({ root, reportPath, originalConfig, resolvedFrom }) {
  rejectCancelledAuditExecution();
  const beforeSource = sourceSnapshot(root), implementation = verifyImplementation(root), targetRoot = path.join(root, "node_modules/html-parse-stringify");
  const targetIdentity = verifyInstalledIdentity(root), targetMembers = JSON.parse(readFileSync(new URL("./html-package-identity.json", import.meta.url), "utf8"));
  const targetHashes = new Set(targetMembers.members.map(x => x.sha256));
  let config, snapshots = 0, contractRecord;
  const data = { schema: 2, applicationSource: SOURCE_L, applicationTree: SOURCE_TREE, target: targetIdentity,
    targetIdentityVerified: true, applicationSourceVerified: false, contractVerified: false,
    configPreserved: false, moduleGraphComplete: false, finalHooksComplete: false, derivedClosureVerified: false, channelsVerified: false,
    modules: [], outputs: [], diskFiles: [], actualBeforeBuildOnly: true };
  const inspect = id => resolveObservedId(id, root, targetRoot, identifyFile, data.contractVerified);
  const save = () => { mkdirSync(path.dirname(reportPath), { recursive: true }); writeFileSync(reportPath, `${JSON.stringify(data, null, 2)}\n`); };
  return {
    name: "luxe-fixed-L-read-only-attribution", enforce: "post",
    configResolved(resolved) {
      config = resolved;
      contractRecord = verifyResolved(resolved, root, originalConfig, implementation);
      data.contractVerified = true; data.configPreserved = true;
      data.config = { ...contractRecord, originalFile: resolvedFrom, wrapperFile: resolved.configFile, argv: [...process.argv] };
    },
    generateBundle: { order: "post", sequential: true, handler(options, bundle) {
      snapshots++;
      // Environment plugins are checked before Vite wraps their hooks; reject
      // unknown factory replacements/options, not only unfamiliar names.
      data.environmentContract = verifyResolved(config, root, originalConfig, implementation, this.environment.plugins);
      const ids = [...this.getModuleIds()], infos = new Map(ids.map(id => [id, this.getModuleInfo(id)]));
      const identities = new Map(ids.map(id => [id, inspect(id)]));
      const targetIds = new Set(ids.filter(id => ["target", "derived"].includes(identities.get(id).kind)));
      const namespaceEscapes = new Set();
      for (const [id, info] of infos) {
        for (const node of info?.ast?.body ?? []) {
          if (node.type === "ImportDeclaration" && node.specifiers.some(s => s.type === "ImportNamespaceSpecifier")) {
            for (const dep of info.importedIds) if (targetIds.has(dep)) namespaceEscapes.add(dep);
          }
          if (info?.isIncluded === true && ["ExportAllDeclaration", "ExportNamedDeclaration"].includes(node.type) && node.source) {
            for (const dep of info.importedIds) if (targetIds.has(dep)) namespaceEscapes.add(dep);
          }
        }
      }
      data.modules = ids.map(id => {
        const info = infos.get(id), identity = identities.get(id);
        let transformPreserved = true;
        if (["target", "derived"].includes(identity.kind)) {
          // Ordinary exact package ESM is not passed through arbitrary transforms.
          // Rollup removes only the exact sourceMappingURL line before ModuleInfo.
          // A CommonJS-derived target is retained in the closure but cannot be
          // trusted as ordinary ESM without a specific derivation proof: deny.
          if (identity.kind === "derived") transformPreserved = false;
          else {
            const raw = readFileSync(identity.physical, "utf8");
            const withoutMap = raw.replace(/^\/\/# sourceMappingURL=[^\r\n]*(?:\r?\n|$)/gm, "");
            transformPreserved = typeof info?.code === "string" && [raw, withoutMap].some(value => value.trim() === info.code.trim());
          }
        }
        return { id, identity, external: !info || info.isExternal, isIncluded: info?.isIncluded ?? null,
          isEntry: info?.isEntry ?? null, syntheticNamedExports: info?.syntheticNamedExports ?? null,
          dynamicImporters: info?.dynamicImporters ?? null, implicitBefore: info?.implicitlyLoadedBefore ?? null,
          implicitAfter: info?.implicitlyLoadedAfterOneOf ?? null, namespaceEscape: namespaceEscapes.has(id), transformPreserved,
          imports: info?.importedIds ?? [], dynamicImports: info?.dynamicallyImportedIds ?? [],
          exportedBindings: info?.exportedBindings ?? null,
          retainedTargetBinding: info?.isIncluded === true && info.importedIds.some(dep => targetIds.has(dep)) && namespaceEscapes.size > 0,
          transformedSha256: typeof info?.code === "string" ? digest(info.code) : null };
      });
      data.derivedClosureVerified = data.modules.every(m => m.identity.kind !== "unknown" && m.identity.kind !== "derived");
      data.moduleGraphComplete = ids.length > 0 && ids.every(id => infos.get(id));
      data.outputs = Object.entries(bundle).map(([name, output]) => {
        const bytes = output.type === "chunk" ? Buffer.from(output.code) : Buffer.from(output.source);
        const originals = output.type === "asset" ? (output.originalFileNames ?? []).map(id => {
          const absolute = path.isAbsolute(id) ? id : path.resolve(root, id); return inspect(absolute);
        }) : [];
        let channelVerified = data.contractVerified && options.sourcemap === false;
        if (output.type === "asset") {
          const html = ["index.html", "column-settings.html"].includes(name) && originals.length === 1
            && ["index.html", "column-settings.html"].some(file => originals[0].physical === path.join(root, file));
          const css = name.endsWith(".css") && originals.every(id => id.kind === "file" && id.physical.endsWith(".css"));
          const trackedAsset = originals.length > 0 && originals.every(id => id.kind === "file" && id.physical.startsWith(path.join(root, "src") + path.sep)
            && /\.(png|svg|jpg|jpeg|webp|woff2?)$/.test(id.physical));
          channelVerified &&= html || css || trackedAsset;
        }
        const targetMap = name.endsWith(".map") || (output.type === "chunk" && Boolean(output.map));
        const item = { type: output.type, fileName: name, bytes: bytes.length, sha256: digest(bytes),
          origins: originals, channelVerified: Boolean(channelVerified && !targetMap), targetMap,
          targetCopied: targetHashes.has(digest(bytes)) || originals.some(x => ["target", "derived"].includes(x.kind)) };
        if (output.type === "chunk") Object.assign(item, { moduleIds: [...output.moduleIds], imports: [...output.imports], dynamicImports: [...output.dynamicImports],
          facadeModuleId: output.facadeModuleId, isEntry: output.isEntry, isDynamicEntry: output.isDynamicEntry,
          retainedBindingIds: Object.keys(output.importedBindings).filter(id => output.importedBindings[id].length),
          contributions: Object.entries(output.modules).map(([id, m]) => ({ id, originalLength: m.originalLength,
            renderedLength: m.renderedLength, renderedExports: m.renderedExports, removedExports: m.removedExports,
            renderedCodeSha256: typeof m.code === "string" ? digest(m.code) : null })) });
        return item;
      });
      data.channelsVerified = data.outputs.every(o => o.channelVerified);
      data.finalHooksComplete = snapshots === 1;
    } },
    closeBundle: { order: "post", sequential: true, handler() {
      try {
        verifyInstalledIdentity(root); verifyImplementation(root);
        data.applicationSourceVerified = JSON.stringify(beforeSource) === JSON.stringify(sourceSnapshot(root));
        data.diskFiles = diskInventory(path.resolve(root, config.build.outDir));
        data.decision = classifyAudit(data); save();
        if (data.decision.state !== "excluded") this.error(`Target attribution ${data.decision.state}; beforeBuild must stop before Rust. ${reportPath}`);
      } catch (error) { data.failure = error.code ?? error.message; data.decision ??= { state: "indeterminate", reasons: ["capture-failure"] }; save(); throw error; }
    } },
  };
}
