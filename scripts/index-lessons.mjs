import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** GitHub-style fragments for the plain-text/inline-code headings used by this ledger. */
export function ledgerHeadings(markdown) {
  const used = new Set(), headings = [];
  let fence;
  for (const line of markdown.replaceAll("\r\n", "\n").split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker) {
      if (!fence) fence = { character: marker[1][0], length: marker[1].length };
      else if (marker[1][0] === fence.character && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      continue;
    }
    if (fence) continue;
    const match = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const title = match[2];
    const base = title.toLowerCase().replace(/<[^>]*>/g, "").replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, "").replaceAll(" ", "-");
    let slug = base, suffix = 0;
    while (used.has(slug)) slug = `${base}-${++suffix}`;
    used.add(slug);
    headings.push({ level: match[1].length, title, slug });
  }
  return headings;
}

export function renderLessonIndex(markdown) {
  const entries = ledgerHeadings(markdown).filter(item => item.level === 3 && /^\d{4}-\d{2}-\d{2}：/.test(item.title));
  if (!entries.length) throw new Error("No dated lesson entries found");
  const months = [...new Set(entries.map(item => item.title.slice(0, 7)))].sort().reverse();
  const lines = ["# 实现经验导航", "", "> 由 `npm run docs:index` 从账本标题生成，请勿手工编辑；`npm run docs:check` 检查同步。", "",
    "本页只索引历史记录，不将候选、计划、旧 CI 或旧工具链结果改写为当前已验收结论。当前边界以 [架构说明](ARCHITECTURE.md)、[测试与仓库维护](MAINTENANCE.md) 和具体记录为准。", "",
    `共 ${entries.length} 条日期记录；同月内保持账本原有顺序。使用编辑器或浏览器查找功能搜索功能名、故障或日期。`, "",
    ...months.map(month => `- [${month}](#${month})（${entries.filter(item => item.title.startsWith(month)).length} 条）`), ""];
  for (const month of months) {
    lines.push(`## ${month}`, "");
    for (const entry of entries.filter(item => item.title.startsWith(month))) {
      const label = entry.title.replace(/[\[\]\\]/g, "\\$&");
      lines.push(`- [${label}](IMPLEMENTATION_LESSONS.md#${entry.slug})`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function updateLessonIndex({ check = false } = {}) {
  const ledger = new URL("../docs/engineering/IMPLEMENTATION_LESSONS.md", import.meta.url);
  const target = new URL("../docs/engineering/LESSONS_INDEX.md", import.meta.url);
  const rendered = renderLessonIndex(readFileSync(ledger, "utf8"));
  if (check) {
    if (readFileSync(target, "utf8").replaceAll("\r\n", "\n") !== rendered) throw new Error("Lesson index is stale; run npm run docs:index");
    console.log("Lesson index is up to date");
  } else {
    writeFileSync(target, rendered, "utf8");
    console.log("Updated docs/engineering/LESSONS_INDEX.md");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length && !(args.length === 1 && args[0] === "--check")) throw new Error("Usage: node scripts/index-lessons.mjs [--check]");
    updateLessonIndex({ check: args[0] === "--check" });
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
