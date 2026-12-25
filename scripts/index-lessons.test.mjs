import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ledgerHeadings, renderLessonIndex } from "./index-lessons.mjs";

const root = new URL("../", import.meta.url);

test("ledger headings ignore fenced samples and produce stable duplicate/Chinese/inline-code anchors", () => {
  const text = ["# Title", "### 示例 `Node.js`：归档", "### 示例 `Node.js`：归档", "### 示例 `Node.js`：归档-1",
    "```md", "### hidden", "~~~", "```", "~~~md", "### also hidden", "~~~", "## Visible"].join("\n");
  assert.deepEqual(ledgerHeadings(text).map(item => item.slug), ["title", "示例-nodejs归档", "示例-nodejs归档-1", "示例-nodejs归档-1-1", "visible"]);
});

test("lesson navigation groups real entries by month without reordering or indexing the template", () => {
  const source = ["# Ledger", "### 2026-11-03：Older [source]", "### YYYY-MM-DD：模板", "### 2026-12-01：New",
    "### 2026-11-02：Earlier", "### 2026-11-03：Older [source]"].join("\n");
  const index = renderLessonIndex(source);
  assert.match(index, /共 4 条/); assert.doesNotMatch(index, /YYYY-MM-DD/);
  assert.ok(index.indexOf("## 2026-12") < index.indexOf("## 2026-11"));
  assert.ok(index.indexOf("Older \\[source\\]") < index.indexOf("Earlier"));
  assert.match(index, /#2026-11-03older-source-1/);
  assert.throws(() => renderLessonIndex("# Empty"), /No dated/);
});

test("index CLI detects stale navigation without editing the ledger and regenerates only its fixed target", t => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "luxe-lesson-index-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"));
  mkdirSync(path.join(dir, "docs/engineering"), { recursive: true });
  const script = path.join(dir, "scripts/index-lessons.mjs");
  writeFileSync(script, readFileSync(new URL("index-lessons.mjs", import.meta.url)));
  const ledger = path.join(dir, "docs/engineering/IMPLEMENTATION_LESSONS.md");
  const target = path.join(dir, "docs/engineering/LESSONS_INDEX.md");
  const source = "# Ledger\n### 2026-12-25：fixture\n";
  writeFileSync(ledger, source); writeFileSync(target, "stale sentinel\n");
  const run = args => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", cwd: os.tmpdir() });
  const stale = run(["--check"]);
  assert.equal(stale.status, 1); assert.match(stale.stderr, /stale/);
  assert.equal(readFileSync(target, "utf8"), "stale sentinel\n");
  assert.equal(run([]).status, 0);
  assert.equal(readFileSync(target, "utf8"), renderLessonIndex(source));
  assert.equal(readFileSync(ledger, "utf8"), source);
  assert.equal(run(["--check"]).status, 0);
});

test("committed lesson index is current and every fragment belongs to an actual heading", () => {
  const source = readFileSync(new URL("docs/engineering/IMPLEMENTATION_LESSONS.md", root), "utf8");
  const index = readFileSync(new URL("docs/engineering/LESSONS_INDEX.md", root), "utf8").replaceAll("\r\n", "\n");
  assert.equal(index, renderLessonIndex(source), "run npm run docs:index after adding lessons");
  const anchors = new Set(ledgerHeadings(source).map(item => item.slug));
  for (const match of index.matchAll(/\]\(IMPLEMENTATION_LESSONS\.md#([^)]+)\)/g)) assert.ok(anchors.has(match[1]), match[1]);
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL("index-lessons.mjs", import.meta.url)), "--check"], { encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stderr);
  const invalid = spawnSync(process.execPath, [fileURLToPath(new URL("index-lessons.mjs", import.meta.url)), "--unknown"], { encoding: "utf8" });
  assert.equal(invalid.status, 1);
});
