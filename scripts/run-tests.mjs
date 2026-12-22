import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const TEST_ROOTS = ["scripts", "src", "tests"];

/** Discover only designated source areas; never descend into build/agent folders or symlinks. */
export function discoverTests(root, roots = TEST_ROOTS) {
  const files = [];
  function visit(relative) {
    for (const entry of readdirSync(path.join(root, relative), { withFileTypes: true })) {
      const name = path.posix.join(relative, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!["node_modules", "dist", "target", "gen"].includes(entry.name) && !entry.name.startsWith(".")) visit(name);
      } else if (entry.isFile() && entry.name.endsWith(".test.mjs")) files.push(name);
    }
  }
  roots.forEach(visit);
  return files.sort();
}

export function runTests(root, roots = TEST_ROOTS) {
  const files = discoverTests(root, roots);
  if (!files.length) throw new Error("No Node tests found");
  // No shell/glob expansion: identical discovery and exit status on Windows and CI.
  const env = { ...process.env };
  // A runner invoked by a node:test integration test must start a fresh test
  // process, not inherit the parent's internal worker protocol.
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ["--test", ...files], { cwd: root, stdio: "inherit", env });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--list") console.log(discoverTests(root).join("\n"));
  else if (args.length) {
    console.error("Usage: node scripts/run-tests.mjs [--list]");
    process.exitCode = 1;
  } else process.exitCode = runTests(root);
}
