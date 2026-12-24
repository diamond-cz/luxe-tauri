import { lstatSync, readdirSync, realpathSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

// Deliberately independent of .gitignore, cwd, Cargo config and environment paths.
export const BUILD_DIRS = Object.freeze([
  "dist", "src-tauri/target", "target-codex", "src-tauri/target-codex",
  "plugins/luxe-image-sync/native/target", "plugins/luxe-image-sync/bin",
]);
const protectedNames = new Set([
  ".git", "node_modules", ".agents", ".archify", ".claude", ".codex", ".skills",
  "state.toml", "cargo.toml", "cargo.lock", "package.json", "package-lock.json",
]);
const key = (value) => process.platform === "win32" ? value.toLowerCase() : value;
const inside = (root, target) => {
  const relative = path.relative(root, target);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};
function statIfPresent(target) {
  try { return lstatSync(target); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
function protectedName(name) {
  const lower = name.toLowerCase();
  return protectedNames.has(lower) || lower === ".env" || lower.startsWith(".env.") ||
    lower.startsWith(".tauri-updater.") || lower === "state.toml.tmp" || lower.startsWith("state.toml.");
}
function git(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
}

export function parseArgs(args) {
  if (args.some((arg) => !["--all", "--dry-run", "--help"].includes(arg))) {
    throw new Error("仅支持 --all、--dry-run、--help；不接受自定义路径。");
  }
  return { all: args.includes("--all"), dryRun: args.includes("--dry-run"), help: args.includes("--help") };
}

// Exported only for isolated fixture tests; the CLI always uses its own script location.
export function cleanProject(projectRoot, { all = false, dryRun = false, log = console.log } = {}) {
  const root = realpathSync(projectRoot);
  const top = realpathSync(git(root, ["rev-parse", "--show-toplevel"]).trim());
  if (key(root) !== key(top)) throw new Error("拒绝清理：脚本根目录不是 Git 工作区根目录。");
  if (JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).name !== "luxe-tauri") {
    throw new Error("拒绝清理：不是 LUXE 项目。");
  }
  const indexed = git(root, ["ls-files", "-z", "--cached"]);
  // Also protect files staged for deletion: the user's staged changes are not
  // permission to destroy their remaining working-tree copies.
  let hasHead = true;
  try {
    git(root, ["rev-parse", "--verify", "--quiet", "HEAD"]);
  } catch (error) {
    if (error.status !== 1) throw error; // Status 1: a new repository has no HEAD.
    hasHead = false;
  }
  const committed = hasHead ? git(root, ["ls-tree", "-r", "--name-only", "-z", "HEAD"]) : "";
  const tracked = `${indexed}\0${committed}`.split("\0").filter(Boolean).map(key);
  const candidates = [...BUILD_DIRS];
  if (all) {
    for (const name of readdirSync(root).sort()) {
      if (name.startsWith(".tmp-") && name.length > 5) {
        const stat = lstatSync(path.join(root, name));
        if (stat.isDirectory() || stat.isSymbolicLink()) candidates.push(name);
      }
    }
  }

  function inspect(relative) {
    const target = path.resolve(root, relative);
    if (!inside(root, target)) throw new Error(`拒绝越界路径：${relative}`);
    let current = root;
    for (const part of relative.split("/")) {
      current = path.join(current, part);
      const stat = statIfPresent(current);
      if (!stat) return false;
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error(`拒绝链接或非目录：${current}`);
      if (key(realpathSync(current)) !== key(current)) throw new Error(`拒绝重定向路径：${current}`);
    }
    const prefix = key(relative);
    if (tracked.some((file) => file === prefix || file.startsWith(`${prefix}/`))) {
      throw new Error(`拒绝删除含 Git 跟踪文件的目录：${relative}`);
    }
    // No following links, including nested Windows junctions. Scan before rmSync.
    const pending = [target];
    while (pending.length) {
      const directory = pending.pop();
      for (const entry of readdirSync(directory)) {
        const child = path.join(directory, entry);
        const stat = lstatSync(child);
        if (protectedName(entry)) throw new Error(`拒绝删除含受保护文件/目录的路径：${child}`);
        if (stat.isSymbolicLink()) throw new Error(`拒绝删除含链接的目录：${child}`);
        if (stat.isDirectory()) {
          if (key(realpathSync(child)) !== key(child)) throw new Error(`拒绝重定向目录：${child}`);
          pending.push(child);
        } else if (!stat.isFile()) throw new Error(`拒绝特殊文件：${child}`);
      }
    }
    return true;
  }

  // Preflight every candidate before deleting anything; any unsafe path aborts all.
  const existing = candidates.filter(inspect);
  log(`${dryRun ? "预览，不删除" : "清理"}：${root}`);
  for (const relative of existing) log(`  ${relative}`);
  if (!dryRun) {
    for (const relative of existing) {
      if (!inspect(relative)) throw new Error(`目录在检查后消失，停止清理：${relative}`);
      // No force or retries: occupied/denied files must produce a failure.
      rmSync(path.join(root, relative), { recursive: true, force: false, maxRetries: 0 });
      log(`已删除：${relative}`);
    }
  }
  log(`${dryRun ? "可清理" : "已清理"} ${existing.length} 个目录。`);
  return existing;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) console.log("用法：npm run clean -- [--all] [--dry-run]\n默认仅构建产物；--all 另含根目录 .tmp-*。请先停止构建、测试和预览进程。");
    else cleanProject(fileURLToPath(new URL("../", import.meta.url)), options);
  } catch (error) {
    console.error(`清理失败：${error.message}\n可能尚未删除或仅部分删除；请停止相关进程，检查上述路径后重试。`);
    process.exitCode = 1;
  }
}
