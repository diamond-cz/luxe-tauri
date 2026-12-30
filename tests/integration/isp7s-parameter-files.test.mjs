import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import { createRequire } from "node:module";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
const { formatParameterPath } = await loadPureTsModule(new URL("../../src/features/mtk/isp7s/ae/parameterPath.ts", import.meta.url));
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function harness(clipboard) {
  let index = 0;
  const slots = [], effects = [], notices = [], browser = { clipboard };
  const load = tsModuleRuntime({
    react: { useRef(value) { return slots[index++] ??= { current: value }; },
      useEffect(fn) { const at = index++; if (!effects[at]) effects[at] = { cleanup: fn() }; } },
    "@fluentui/react-components": { Tooltip: "Tooltip" },
    "@fluentui/react-icons": { Database16Regular: "Database", DocumentText16Regular: "Document" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
  }, { navigator: browser });
  const view = load("src/views/mtk/isp7s/ImagePane/ParameterFileBadge.tsx").ParameterFileBadge;
  return { notices, browser, render(props) { index = 0; return view({ onNotice: notice => notices.push(notice), ...props }); },
    dispose() { effects.forEach(effect => effect?.cleanup?.()); } };
}
const trigger = tree => nodes(tree, node => node.props?.className === "isp7s-param-file")[0];
const context = tree => { let stopped = 0; trigger(tree).props.onContextMenu({ preventDefault() { stopped++; }, stopPropagation() { stopped++; } }); return stopped; };

test("header and DB badges show readable full paths in focusable, wrapped Fluent tooltips without native duplicate titles", () => {
  const h = harness({ writeText() { throw Error("hover cannot copy"); } });
  try {
    for (const database of [false, true]) {
      const path = String.raw`\\?\D:\调参 😀\a very long imported directory` + "/" + "long-folder/".repeat(30) + (database ? "ParameterDB_ae.db" : "ae_group_Param_401.h");
      const name = database ? "ParameterDB_ae.db" : "ae_group_Param_401.h", tree = h.render({ name, path, database });
      assert.equal(tree.type, "Tooltip"); assert.equal(tree.props.relationship, "description"); assert.equal(tree.props.positioning, "below-start"); assert.equal(tree.props.withArrow, true);
      assert.equal(tree.props.content.className, "isp7s-param-path-tooltip");
      const content = tree.props.content.children.props.children;
      assert.equal(content[0].props.children, path.slice(4)); assert.equal(content[1].props.children, "isp7s.param_file.copy_hint");
      const badge = trigger(tree); assert.equal(badge.props.title, undefined); assert.equal(badge.props.tabIndex, 0);
      assert.equal(badge.props["data-file-kind"], database ? "database" : "header"); assert.equal(badge.props.onClick, undefined);
      assert.equal(nodes(badge, node => node.type === (database ? "Database" : "Document"))[0].props["aria-hidden"], true);
      assert.equal(nodes(badge, node => node.props?.className === "isp7s-param-file-name")[0].props.children, name);
    }
    assert.deepEqual(h.notices, []);
  } finally { h.dispose(); }
});

test("right-click and keyboard copy the canonical absolute path verbatim, not the filename or tooltip hint", async () => {
  const writes = [], h = harness({ writeText: async path => writes.push(path) });
  try {
    for (const path of [String.raw`D:\调参 😀\参数\ae_group_Param_401.h`, String.raw`\\server\share\工程\ParameterDB_ae.db`, String.raw`\\?\D:\long\ParameterDB_ae.db`]) {
      const tree = h.render({ name: "short-label", path }); assert.equal(context(tree), 2); await tick();
      assert.equal(writes.at(-1), path); assert.deepEqual(h.notices.at(-1), { kind: "success", title: "path_copied_msg", detail: formatParameterPath(path) });
    }
    const path = String.raw`D:\ae\ParameterDB_ae.db`, tree = h.render({ name: "ParameterDB_ae.db", path, database: true });
    for (const event of [{ key: "c", ctrlKey: true }, { key: "F10", shiftKey: true }, { key: "ContextMenu" }]) {
      let stopped = 0; trigger(tree).props.onKeyDown({ ...event, preventDefault() { stopped++; }, stopPropagation() { stopped++; } });
      assert.equal(stopped, 2); await tick(); assert.equal(writes.at(-1), path);
    }
    assert.equal(writes.length, 6); assert.equal(h.notices.length, 6);
  } finally { h.dispose(); }
});

test("UNC tooltip and copy feedback are readable but clipboard retains its canonical identity", async () => {
  const writes = [], h = harness({ writeText: async path => writes.push(path) });
  try {
    const path = String.raw`\\?\UNC\server\share\ParameterDB_ae.db`;
    const tree = h.render({ name: "ParameterDB_ae.db", path, database: true });
    assert.equal(tree.props.content.children.props.children[0].props.children, String.raw`\\server\share\ParameterDB_ae.db`);
    context(tree); await tick();
    assert.deepEqual(writes, [path]);
    assert.equal(h.notices.at(-1).detail, String.raw`\\server\share\ParameterDB_ae.db`);
  } finally { h.dispose(); }
});

test("clipboard denial, missing API and non-absolute paths report failure without false success", async () => {
  let writes = 0;
  const h = harness({ writeText: async () => { writes++; throw Error("permission denied"); } });
  try {
    context(h.render({ name: "h", path: "D:/ae/ae_group_Param_1.h" })); await tick();
    assert.equal(h.notices.at(-1).kind, "error"); assert.equal(h.notices.at(-1).title, "isp7s.param_file.copy_failed");
    for (const path of ["ae_group_Param_1.h", "D:relative.h", "snapshot:current", "\\root-relative.h", ""]) {
      context(h.render({ name: "h", path })); await tick(); assert.equal(h.notices.at(-1).kind, "error");
    }
    assert.equal(writes, 1);
    h.browser.clipboard = undefined; context(h.render({ name: "db", path: "D:/ae/ParameterDB_ae.db" })); await tick();
    assert.equal(h.notices.at(-1).kind, "error"); assert.ok(h.notices.every(notice => notice.kind !== "success"));
  } finally { h.dispose(); }
});

test("old path callbacks and delayed clipboard results cannot notify a newer file or an unmounted badge", async () => {
  const gates = [], h = harness({ writeText: path => new Promise((resolve, reject) => gates.push({ path, resolve, reject })) });
  try {
    const a = h.render({ name: "A", path: "D:/A.h" }); context(a);
    const b = h.render({ name: "B", path: "D:/B.h" }); gates[0].resolve(); await tick(); assert.deepEqual(h.notices, []);
    context(a); assert.equal(gates.length, 1, "an old handler cannot copy A after B is rendered");
    context(b); context(b); gates[1].resolve(); await tick(); assert.deepEqual(h.notices, []);
    gates[2].reject(Error("latest failed")); await tick(); assert.equal(h.notices.length, 1); assert.equal(h.notices[0].detail, "D:/B.h");
    context(b); h.dispose(); gates[3].resolve(); await tick(); context(b);
    assert.equal(h.notices.length, 1); assert.equal(gates.length, 4);
  } finally { h.dispose(); }
});

test("DB identity is part of the existing bounded directory response and passes through the real workspace props", () => {
  const rust = read("src-tauri/src/config/isp7s_ae_directory.rs"), types = read("src/types/isp7s.ts");
  assert.match(rust, /pub parameter_db_path: Option<PathBuf>/);
  const db = rust.slice(rust.indexOf("fn parameter_database("), rust.indexOf("pub(crate) fn parameter_id_for("));
  assert.match(db, /\[directory, project_directory\]/); assert.match(db, /join\(name\)/); assert.match(rust, /scan_group\(path, "ae", "ae_group_Param", "ParameterDB_ae\.db"\)/);
  assert.match(db, /symlink_metadata/); assert.match(db, /is_file\(\)/); assert.match(db, /is_symlink\(\)/); assert.match(db, /canonicalize/);
  assert.doesNotMatch(db, /read_dir|read_source|read_to|File::open|sqlite/i, "DB probing is two metadata checks, not recursive scanning or content parsing");
  assert.match(types, /parameter_db_path\?: string \| null/);
  assert.match(read("src/views/mtk/MtkView.tsx"), /parameterDbPath=\{aeDirectory\.catalogue\?\.parameter_db_path \?\? null\}/);
  const visual = read("src/views/mtk/isp7s/Isp7sAeVisual.tsx");
  assert.match(visual, /parameterDbPath=\{parameterDbPath\}/); assert.match(visual, /<ImagePane[\s\S]*?onNotice=\{onNotice\}/);
  assert.match(read("src/ipc/isp7s.ts"), /call<Isp7sAeDirectory>\("scan_isp7s_ae_directory"/);
});

test("file tooltips fit the viewport and copy feedback strings exist in every locale", async () => {
  const rules = new Map(); postcss.parse(read("src/views/mtk/isp7s/isp7s.css")).walkRules(rule => {
    rules.set(rule.selector, Object.fromEntries(rule.nodes.filter(node => node.type === "decl").map(node => [node.prop, node.value])));
  });
  const tooltip = rules.get(".fui-Tooltip__content.isp7s-param-path-tooltip");
  assert.equal(tooltip["max-width"], "min(640px, calc(100vw - 16px))");
  assert.equal(tooltip.background, "var(--colorNeutralBackground1)"); assert.equal(tooltip.color, "var(--colorNeutralForeground1)");
  assert.equal(tooltip["font-family"], "var(--luxe-font-monospace)");
  assert.equal(rules.get(".isp7s-param-path-value")["white-space"], "pre-wrap"); assert.equal(rules.get(".isp7s-param-path-value")["overflow-wrap"], "anywhere");
  const { createInstance } = createRequire(import.meta.url)("i18next");
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`)), i18n = createInstance();
    await i18n.init({ lng: locale, fallbackLng: false, resources: { [locale]: { translation: strings } } });
    for (const key of ["isp7s.param_file.copy_hint", "isp7s.param_file.copy_failed", "path_copied_msg"]) {
      assert.ok(strings[key]); assert.equal(i18n.t(key), strings[key]);
    }
  }
});
