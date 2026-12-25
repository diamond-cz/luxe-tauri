import { rejectCancelledAuditExecution } from "./tool-policy.mjs";
// Historical preload draft. Activation is rejected before argv or file access.
// Node preload inherited by npm/tsc/Vite, without modifying any tracked L file.
// Only the exact real Vite bin and the original flag-free `vite build` are wrapped.
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertFinalDisk } from "./frontend-audit.mjs";

export function prepareViteArgv(argv, sourceRoot, realpath = realpathSync) {
  if (!argv[1]) return false;
  const expected = path.join(sourceRoot, "node_modules/vite/bin/vite.js");
  let actual;
  try { actual = realpath(argv[1]); } catch { return false; }
  if (actual !== realpath(expected)) return false;
  if (argv.length !== 3 || argv[2] !== "build") throw new Error("Only unchanged original vite build CLI flags are allowed");
  argv.push("--config", fileURLToPath(new URL("./vite-audit-config.mjs", import.meta.url)));
  return true;
}

if (process.env.LUXE_AUDIT_SOURCE_ROOT && process.env.LUXE_AUDIT_REPORT) {
  rejectCancelledAuditExecution();
  const root = realpathSync(process.env.LUXE_AUDIT_SOURCE_ROOT);
  if (prepareViteArgv(process.argv, root)) {
    process.on("exit", code => {
      try {
        const report = JSON.parse(readFileSync(process.env.LUXE_AUDIT_REPORT, "utf8"));
        const decision = assertFinalDisk(report, path.join(root, "dist"));
        if (code === 0 && decision.state !== "excluded") process.exitCode = 1;
      } catch (error) { console.error(`Final frontend audit could not be verified: ${error.message}`); process.exitCode = 1; }
    });
  }
}
