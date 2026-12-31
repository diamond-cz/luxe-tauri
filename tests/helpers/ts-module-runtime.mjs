import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** Load whole production TS/TSX modules, following real local imports.
 * Explicit mocks are only for platform/UI scheduling, never business declarations. */
export function tsModuleRuntime(imports = {}, globals = {}) {
  const root = new URL("../../", import.meta.url), cache = new Map();
  const load = url => {
    const key = url.href;
    if (cache.has(key)) return cache.get(key).exports;
    const module = { exports: {} }; cache.set(key, module);
    const native = createRequire(url);
    const require = id => {
      if (id === "react" && Object.hasOwn(imports, id)) return { memo: native(id).memo, ...imports[id] };
      if (Object.hasOwn(imports, id)) return imports[id];
      if (id.startsWith(".") || id.startsWith("@/")) {
        const base = id.startsWith("@/") ? new URL(`src/${id.slice(2)}`, root) : new URL(id, url);
        const target = [base, new URL(`${base.href}.ts`), new URL(`${base.href}.tsx`)].find(path => existsSync(path));
        if (!target) throw Error(`Missing TS dependency ${id} in ${url.href}`);
        return load(target);
      }
      return native(id);
    };
    const code = ts.transpileModule(readFileSync(url, "utf8"), { fileName: fileURLToPath(url), compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
    } }).outputText;
    new Function("require", "module", "exports", ...Object.keys(globals), code)(require, module, module.exports, ...Object.values(globals));
    return module.exports;
  };
  return relative => load(new URL(relative, root));
}
