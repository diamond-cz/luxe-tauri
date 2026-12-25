// 中断的有限静态契约草稿，仅存档；检查函数不授予observer或构建执行权限。
// No plugin-name-only trust is intended; real bundler qualification is unverified.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { digest } from "./frontend-audit.mjs";

const hooks = ["options", "buildStart", "resolveId", "load", "transform", "moduleParsed", "buildEnd", "outputOptions", "renderStart", "renderChunk", "augmentChunkHash", "renderError", "generateBundle", "writeBundle", "closeBundle", "transformIndexHtml"];
export function verifyImplementation(root) {
  const contract = JSON.parse(readFileSync(new URL("./locked-contract.json", import.meta.url), "utf8"));
  const sources = [];
  for (const entry of contract.sources) {
    const raw = readFileSync(path.join(root, entry.path));
    assert.equal(digest(raw.toString("utf8").replaceAll("\r\n", "\n")), entry.lfSha256, `Locked implementation/config changed: ${entry.path}`);
    if (entry.hookSource) sources.push(raw.toString("utf8").replaceAll("\r\n", "\n"));
  }
  const lock = JSON.parse(readFileSync(path.join(root, "package-lock.json"), "utf8"));
  for (const [name, version] of Object.entries(contract.versions)) assert.equal(lock.packages[`node_modules/${name}`].version, version);
  return { contract, sources };
}
export function verifyResolved(config, root, original, implementation, plugins = config.plugins) {
  assert.equal(realpathSync(config.root), realpathSync(root)); assert.equal(config.command, "build"); assert.equal(config.mode, "production");
  assert.equal(config.isProduction, true); assert.equal(config.build.target, "chrome105");
  assert.equal(config.build.minify, "esbuild"); assert.equal(config.build.sourcemap, false);
  assert.equal(config.build.lib, false); assert.equal(Boolean(config.build.ssr), false); assert.equal(Boolean(config.isWorker), false);
  assert.ok(config.build.rollupOptions.treeshake === undefined || config.build.rollupOptions.treeshake === true);
  assert.equal(config.build.rollupOptions.external, undefined); assert.equal(config.build.rollupOptions.plugins, undefined);
  assert.equal(config.build.rollupOptions.output.manualChunks, original.build.rollupOptions.output.manualChunks);
  for (const name of ["banner", "footer", "intro", "outro", "plugins"]) assert.equal(config.build.rollupOptions.output[name], undefined);
  assert.equal(config.build.rollupOptions.output.preserveModules, undefined);
  assert.deepEqual(Object.keys(original.build.rollupOptions.input).sort(), ["columnSettings", "main"]);
  for (const file of Object.values(original.build.rollupOptions.input)) assert.ok(["index.html", "column-settings.html"].some(name => realpathSync(file) === realpathSync(path.join(root, name))));
  // The exact project config/React defaults are source-hashed; extra plugins,
  // hooks supplied by a config file or runtime closure not present in those
  // implementations cannot be blessed merely by taking a familiar name.
  const signatures = [];
  for (const plugin of plugins) {
    if (plugin.name === "luxe-fixed-L-read-only-attribution") continue;
    const record = { name: plugin.name, hooks: [] };
    for (const name of hooks) {
      const hook = plugin[name]; if (!hook) continue;
      const fn = typeof hook === "function" ? hook : hook.handler;
      assert.equal(typeof fn, "function", `Nonfunction hook ${plugin.name}/${name}`);
      const source = Function.prototype.toString.call(fn).replaceAll("\r\n", "\n");
      assert.ok(implementation.sources.some(text => text.includes(source)), `Unknown plugin hook implementation: ${plugin.name}/${name}`);
      record.hooks.push({ hook: name, sha256: digest(source) });
    }
    signatures.push(record);
  }
  const publicRoot = config.publicDir;
  if (publicRoot && existsSync(publicRoot)) assert.deepEqual(readdirSync(publicRoot), [], "Unexpected actual public files, even if untracked");
  return { stage: "locked-L-production-target-specific-v2", pluginHooks: signatures, target: config.build.target,
    minify: config.build.minify, sourcemap: config.build.sourcemap, treeshake: config.build.rollupOptions.treeshake ?? "default",
    inputs: original.build.rollupOptions.input, publicDirectoryEmpty: true, originalConfigUnchanged: true };
}
export function resolveObservedId(id, root, targetRoot, identify, contractVerified) {
  const physical = identify(id, targetRoot);
  if (physical.kind !== "unknown") return physical;
  if (!contractVerified) return physical;
  // Only these three fixed built-in generators have reviewed, target-independent
  // inputs in the exact source-hashed implementation. All other virtual channels
  // require a separately verified physical CommonJS proxy relationship.
  if (["\0vite/modulepreload-polyfill.js", "\0vite/preload-helper.js", "\0commonjsHelpers.js"].includes(id)) return { id, kind: "builtin", generatorContract: "locked-L-production-target-specific-v2" };
  const suffixes = ["?commonjs-proxy", "?commonjs-es-import", "?commonjs-exports", "?commonjs-module", "?commonjs-entry"];
  const suffix = suffixes.find(value => id.endsWith(value));
  if (suffix) {
    const base = id.slice(id.startsWith("\0") ? 1 : 0, -suffix.length), original = identify(base, targetRoot);
    if (["file", "target"].includes(original.kind)) return { ...original, id, kind: original.kind === "target" ? "derived" : "source-proxy", derivedFrom: base, proxyKind: suffix };
  }
  return physical;
}
