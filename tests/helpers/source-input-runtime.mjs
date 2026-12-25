import { readFileSync } from "node:fs";
import ts from "typescript";

function load(relative, imports = {}) {
  const code = ts.transpileModule(readFileSync(new URL(relative, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => {
    if (!(id in imports)) throw new Error(`Missing real input runtime dependency: ${id}`);
    return imports[id];
  }, module, module.exports);
  return module.exports;
}

/** Actual production state machine and hook; isolated registry per mounted fixture. */
export function loadSourceInputRuntime(react) {
  const input = load("../../src/features/source/inputBuffers.ts");
  const hook = load("../../src/hooks/useSourceInputBuffer.ts", {
    react, "@/features/source/inputBuffers": input,
  });
  return { input, ...hook };
}
