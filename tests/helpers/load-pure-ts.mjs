import { readFileSync } from "node:fs";
import ts from "typescript";

/** Import a complete, runtime-dependency-free TS module using the locked compiler. */
export async function loadPureTsModule(url) {
  const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    fileName: url.pathname,
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
