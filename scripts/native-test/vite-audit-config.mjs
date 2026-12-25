import { rejectCancelledAuditExecution } from "./tool-policy.mjs";
// 历史config草稿：取消门禁先于任何Vite加载；没有可激活的运行入口。
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createFrontendObserver } from "./vite-observer.mjs";

export default async function auditConfig(environment) {
  rejectCancelledAuditExecution();
  const root = realpathSync(process.env.LUXE_AUDIT_SOURCE_ROOT);
  if (realpathSync(process.cwd()) !== root || environment.command !== "build" || environment.mode !== "production") throw new Error("Only original production build in exact source cwd is supported");
  const viteRoot = path.join(root, "node_modules/vite");
  const vitePackage = JSON.parse(readFileSync(path.join(viteRoot, "package.json"), "utf8"));
  const rollupPackage = JSON.parse(readFileSync(path.join(root, "node_modules/rollup/package.json"), "utf8"));
  if (vitePackage.version !== "6.4.3" || rollupPackage.version !== "4.59.0") throw new Error("Unreviewed bundler API version");
  const { loadConfigFromFile } = await import(pathToFileURL(path.join(viteRoot, "dist/node/index.js")).href);
  const originalFile = path.join(root, "vite.config.ts");
  // Same default bundle loader and original filename/root: original __dirname,
  // command/mode/env branches and React/manualChunks closures are preserved.
  const loaded = await loadConfigFromFile(environment, originalFile, root);
  if (!loaded || loaded.path !== originalFile.replaceAll("\\", "/")) throw new Error("Unexpected original config resolution");
  const original = loaded.config;
  const observed = { ...original, plugins: [...(original.plugins ?? []), createFrontendObserver({
    root, reportPath: process.env.LUXE_AUDIT_REPORT, originalConfig: original, resolvedFrom: originalFile,
  })] };
  for (const key of Object.keys(original)) if (key !== "plugins" && observed[key] !== original[key]) throw new Error("Tool attempted to modify original Vite config");
  return observed;
}
