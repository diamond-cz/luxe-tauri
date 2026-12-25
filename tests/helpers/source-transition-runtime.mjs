import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { loadSourceInputRuntime } from "./source-input-runtime.mjs";
const require = createRequire(import.meta.url);
export function loadSourceModule(relative, imports = {}) {
  const code = ts.transpileModule(readFileSync(new URL(relative, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => Object.hasOwn(imports, id) ? imports[id] : require(id), module, module.exports);
  return module.exports;
}

/** Load the real service and transport together; substitute only native call/flush ports. */
export function loadAppLifecycle(runtime, { call = async () => {}, flushStateNow = async () => {} } = {}) {
  const transport = loadSourceModule("../../src/ipc/shell.ts", {
    "@/ipc/client": { call }, "./stateIo": { flushStateNow },
  });
  return loadSourceModule("../../src/services/appLifecycle.ts", {
    "@/ipc/shell": transport, "@/ipc/stateIo": { flushStateNow },
    "./sourceTransitions": runtime.transitions, "@/features/source/inputBuffers": runtime.input,
  });
}

/** All input/write/barrier/service/store logic is real; only native dialog ports vary. */
export function sourceTransitionRuntime(options = {}) {
  const input = loadSourceInputRuntime({}).input;
  const writes = loadSourceModule("../../src/features/source/documentWrites.ts");
  const domain = loadSourceModule("../../src/features/source/documentSession.ts");
  const patches = loadSourceModule("../../src/features/source/sourcePatches.ts");
  const documents = options.documents ?? loadSourceModule("../../src/stores/documentStore.ts", {
    "@/features/source/documentSession": domain, "@/features/source/sourcePatches": patches,
  });
  const barrier = loadSourceModule("../../src/features/source/transitionBarrier.ts", {
    "./inputBuffers": input, "./documentWrites": writes,
  });
  const notices = [];
  const transitions = loadSourceModule("../../src/services/sourceTransitions.ts", {
    "@/features/source/inputBuffers": input, "@/features/source/transitionBarrier": barrier,
    "@/features/source/documentSession": domain, "@/stores/documentStore": documents,
    "@/locales/i18n": { i18n: { t: key => key } },
    "@tauri-apps/plugin-dialog": { confirm: options.confirm ?? (async () => false), message: async text => { notices.push(text); } },
  });
  return { input, writes, domain, documents, barrier, transitions, notices };
}
