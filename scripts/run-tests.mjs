import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { TEST_SUITES } from "./test-suites.mjs";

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

export function selectTests(root, roots = TEST_ROOTS, suite) {
  const files = discoverTests(root, roots);
  if (suite === undefined) return files;
  if (!Object.hasOwn(TEST_SUITES, suite)) throw new Error(`Unknown test suite: ${suite}`);
  const requested = TEST_SUITES[suite].files;
  if (!requested.length || new Set(requested).size !== requested.length) throw new Error(`Empty or duplicate suite: ${suite}`);
  const available = new Set(files);
  for (const file of requested) {
    if (!available.has(file)) throw new Error(`${suite}: test is missing or outside discovery: ${file}`);
  }
  return [...requested]; // Preserve the existing fast-command order, never a second test implementation.
}

export function runTests(root, roots = TEST_ROOTS, suite) {
  const files = selectTests(root, roots, suite);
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
  try {
    let list = false, suites = false, suite;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--list" && !list) list = true;
      else if (args[i] === "--suites" && !suites) suites = true;
      else if (args[i] === "--suite" && suite === undefined && args[i + 1] && !args[i + 1].startsWith("--")) suite = args[++i];
      else throw new Error("Usage: node scripts/run-tests.mjs [--list] [--suite <name>] | --suites");
    }
    if (suites) {
      if (list || suite !== undefined) throw new Error("--suites cannot be combined with --list or --suite");
      // Listing must also detect stale subset paths, rather than print misleading counts.
      for (const [name, definition] of Object.entries(TEST_SUITES)) {
        console.log(`${name}\t${selectTests(root, TEST_ROOTS, name).length} files\t${definition.description}`);
      }
    } else if (list) console.log(selectTests(root, TEST_ROOTS, suite).join("\n"));
    else process.exitCode = runTests(root, TEST_ROOTS, suite);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
