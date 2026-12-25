import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function toolchainErrors({ nodeVersion, npmNodeVersion, userAgent, pinnedNode, manifest }) {
  const errors = [];
  const manager = /^npm@(\d+\.\d+\.\d+)$/.exec(manifest.packageManager ?? "");
  if (!manager) errors.push("packageManager must pin an exact npm version");
  if (manifest.engines?.node !== pinnedNode) errors.push("engines.node must match .node-version");
  if (manager && manifest.engines?.npm !== manager[1]) errors.push("engines.npm must match packageManager");
  if (nodeVersion !== pinnedNode) errors.push(`Expected Node.js ${pinnedNode}, received ${nodeVersion}`);
  if (npmNodeVersion !== pinnedNode) errors.push(`npm itself must run on Node.js ${pinnedNode}, received ${npmNodeVersion ?? "unknown"}; check PATH/npm launcher`);
  const npmVersion = /^npm\/(\S+)(?:\s|$)/.exec(userAgent ?? "")?.[1];
  if (manager && npmVersion !== manager[1]) errors.push(`Run with npm ${manager[1]} (npm run toolchain:check)`);
  return errors;
}

export function checkToolchain() {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const pinnedNode = readFileSync(new URL("../.node-version", import.meta.url), "utf8").trim();
  const npmNodeVersion = process.env.npm_node_execpath
    ? execFileSync(process.env.npm_node_execpath, ["--version"], { encoding: "utf8", timeout: 10000 }).trim().replace(/^v/, "")
    : undefined;
  const errors = toolchainErrors({ nodeVersion: process.versions.node, npmNodeVersion,
    userAgent: process.env.npm_config_user_agent, pinnedNode, manifest });
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(`Toolchain OK: Node.js ${pinnedNode}, ${manifest.packageManager}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { checkToolchain(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
