import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const tick = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const headers = [1, 2, 401].map(id => ({ name: `ae_group_Param_${id}.h`, path: `D:/ae/ae_group_Param_${id}.h`, param_id: id }));
function runtime(imports = {}) {
  let index = 0, changed = false;
  const slots = [], effects = [];
  const effect = phase => (fn, deps) => {
    const at = index++, previous = effects[at];
    if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
      previous?.cleanup?.(); effects[at] = { phase, deps, setup: fn, pending: fn };
    }
  };
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { const next = typeof value === "function" ? value(slots[at]) : value; if (!Object.is(next, slots[at])) { slots[at] = next; changed = true; } }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) slots[at] = { deps, value: fn() }; return slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useLayoutEffect: effect("layout"), useEffect: effect("passive"),
  };
  return { load: tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, ...imports }), render(component, props) {
    for (let i = 0; i < 16; i++) {
      index = 0; changed = false;
      const tree = component(props);
      for (const phase of ["layout", "passive"]) for (const item of effects) if (item?.phase === phase && item.pending) {
        const setup = item.pending; delete item.pending; item.cleanup = setup();
      }
      if (!changed) return tree;
    }
    throw Error("hook render/effect loop did not settle");
  }, dispose() { effects.forEach(item => item?.cleanup?.()); }, replay() {
    effects.forEach(item => { item?.cleanup?.(); if (item) item.pending = item.setup; });
  } };
}
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function matchingHarness() {
  const r = runtime();
  const requests = [];
  const props = { headers, imagePath: "A.jpg", data: { AE_TAG_AEDB_ID: "401" }, pending: false, revision: 1, selectedId: 1 };
  const onSelect = (id, current) => new Promise(resolve => requests.push({ id, current, finish(accept = true) {
    const accepted = accept && current(); if (accepted) props.selectedId = id; resolve(accepted); return accepted;
  } }));
  const hook = r.load("src/views/mtk/isp7s/useImageAeParamMatch.ts").useImageAeParamMatch;
  return { r, props, requests, render: () => r.render(hook, { ...props, onSelect }) };
}

test("EXIF matching reads the exact AEDB tag and accepts only uint32 decimal integers", () => {
  const { matchImageAeParam: match } = tsModuleRuntime()("src/features/mtk/isp7s/ae/imageParamMatch.ts");
  assert.equal(match(headers, "A", { AE_TAG_AEDB_ID: " 00401 " }, false).id, 401);
  assert.equal(match(headers, "A", { AE_TAG_AEDB_ID: "401" }, true).kind, "loading");
  assert.equal(match(headers, "A", { AE_TAG_OTHER_ID: "401" }, false).kind, "missing");
  assert.equal(match(headers, "A", { AE_TAG_AEDB_ID: "999" }, false).kind, "unmatched");
  assert.equal(match([], "A", { AE_TAG_AEDB_ID: "401" }, false).kind, "no-directory");
  for (const raw of ["-1", "401.5", "401x", "4e2", "0x191", "Infinity", "4294967296"]) assert.equal(match(headers, "A", { AE_TAG_AEDB_ID: raw }, false).kind, "invalid", raw);
  assert.equal(match(headers, null, { AE_TAG_AEDB_ID: "401" }, false).kind, "no-image");
});

test("automatic matching switches once, manual choice persists until a new image context", async () => {
  const h = matchingHarness();
  try {
    assert.equal(h.render().status.kind, "selecting");
    assert.equal(h.requests[0].id, 401); h.requests[0].finish(); await tick();
    let view = h.render(); assert.deepEqual(view.status, { kind: "matched", id: 401 });
    h.render(); h.render(); assert.equal(h.requests.length, 1);
    view.selectManual(2); assert.equal(h.requests[1].id, 2); h.requests[1].finish(); await tick();
    assert.deepEqual(h.render().status, { kind: "manual", id: 2 });
    h.render(); assert.equal(h.requests.length, 2, "same image must not fight the manual override");
    h.props.imagePath = "B.jpg"; view = h.render();
    assert.equal(h.requests[2].id, 401); h.requests[2].finish(); await tick();
    assert.equal(h.render().status.kind, "matched");
  } finally { h.r.dispose(); }
});

test("retained previous-image metadata and late match promises never select a stale header", async () => {
  const h = matchingHarness();
  try {
    h.render(); h.props.imagePath = "B.jpg"; h.props.pending = true;
    assert.equal(h.render().status.kind, "loading");
    assert.equal(h.requests.length, 1); assert.equal(h.requests[0].finish(), false); await tick();
    assert.equal(h.props.selectedId, 1);
    h.props.data = { AE_TAG_AEDB_ID: "2" }; h.props.pending = false;
    h.render(); assert.equal(h.requests[1].id, 2); h.requests[1].finish(); await tick();
    assert.deepEqual(h.render().status, { kind: "matched", id: 2 });
    h.props.imagePath = "C.jpg"; h.props.data = { AE_TAG_AEDB_ID: "999" };
    assert.equal(h.render().status.kind, "unmatched"); assert.equal(h.props.selectedId, 2);
    h.props.data = {}; assert.equal(h.render().status.kind, "missing"); assert.equal(h.requests.length, 2);
  } finally { h.r.dispose(); }
});

test("live selection guard rejects a store change before React publishes the new image", async () => {
  const h = matchingHarness(); let live = true;
  h.props.isImageCurrent = () => live;
  try {
    h.render(); live = false;
    assert.equal(h.requests[0].finish(), false); await tick();
    assert.equal(h.props.selectedId, 1);
    live = true; h.props.imagePath = "B.jpg"; h.props.data = { AE_TAG_AEDB_ID: "2" };
    h.render(); h.requests[1].finish(); await tick();
    assert.deepEqual(h.render().status, { kind: "matched", id: 2 });
  } finally { h.r.dispose(); }
});

test("blocked matching can retry, manual selection supersedes auto work, and unmount revokes callbacks", async () => {
  const h = matchingHarness();
  h.render(); h.requests[0].finish(false); await tick();
  let view = h.render(); assert.equal(view.status.kind, "blocked");
  view.retryMatch(); view = h.render(); assert.equal(h.requests[1].id, 401);
  view.selectManual(2); assert.equal(h.requests[1].finish(), false);
  h.requests[2].finish(); await tick(); assert.equal(h.render().status.kind, "manual");
  h.props.imagePath = "B.jpg"; h.render(); h.r.dispose();
  assert.equal(h.requests[3].finish(), false); await tick(); assert.equal(h.props.selectedId, 2);
});

test("matching handles metadata revision, directory replacement and effect replay without old acknowledgements", async () => {
  const h = matchingHarness();
  try {
    h.render(); h.r.replay(); h.render(); assert.equal(h.requests[0].finish(), false);
    h.props.revision++; h.render(); assert.equal(h.requests[1].finish(), false);
    h.props.headers = [...headers]; h.render(); assert.equal(h.requests[2].finish(), false);
    h.requests[3].finish(); await tick(); assert.equal(h.render().status.kind, "matched");
  } finally { h.r.dispose(); }
});

const expectedPaths = { HW: "[0][0].0", STAT: "[1][0].0", FLOW: "[2][0].0", METER: "[4][0].0", FACE: "[5][0].0", SMOOTH: "[6][0].0", SYNC: "[7][0].0", HDR: "[8][0].0", BV_OFFSET: "[2][15].0" };
const comparisonItems = () => read("src-tauri/resources/Isp7s.toml").split("[[para_check.items]]").slice(1).map(block => ({
  label: block.match(/label = "([^"]+)"/)[1], cpp_path: block.match(/cpp_path = "([^"]+)"/)[1], toml_key: block.match(/toml_key = "([^"]+)"/)[1],
}));

test("ISP7S schema contains all nine exact header paths and leaves ISP6S mappings unchanged", () => {
  const items = comparisonItems();
  assert.deepEqual(Object.fromEntries(items.map(item => [item.label, item.cpp_path])), expectedPaths);
  assert.match(read("src-tauri/resources/Isp6s.toml"), /label = "HW"\s+cpp_path = "\[0\]\[0\]\[0\]\.0"/);
});

test("actual bcompare uses selected filename, exact fields and original patch/jump guards", async () => {
  const items = comparisonItems(), commits = [], jumps = [];
  const text = items.map((_, i) => `  { ${100 + i} },`).join("\n");
  const fields = items.map((item, i) => ({ path: item.cpp_path, value: String(100 + i), line: i + 1, column_start: 4, column_end: 7, index: 0, depth: 2, comment: "", value_type: "number" }));
  let parsedFields = [...fields.map(field => ({ ...field, path: field.path + ".0", value: "999" })), ...fields];
  const r = runtime({
    "@fluentui/react-components": { Button: "Button" }, "@fluentui/react-icons": { Save24Regular: "Save" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@/hooks/useSourceInputBuffer": { useSourceInputBuffer() { throw Error("child not mounted in this parent test"); } },
    "@/ipc/cppParser": { parseCppFile: async () => ({ fields: parsedFields }) },
  });
  const view = r.load("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx").ParaCheckMode;
  let editor = { filePath: "D:/ae/ae_group_Param_401.h", importRevision: 1, resolveFilePath: "snapshot:401", sessionId: 5, revision: 3,
    text, savedText: text, getText: () => text, onPatch: transaction => { commits.push(transaction); return true; }, onSourceJump: (...args) => jumps.push(args) };
  const props = () => ({ filePath: editor.filePath, schema: { Image: {}, para_check: { items } }, tomlData: {}, sourceEditor: editor });
  try {
    r.render(view, props()); await tick(); let tree = r.render(view, props());
    assert.equal(nodes(tree, n => n.type === "strong")[0].props.children, "ae_group_Param_401.h");
    assert.equal(nodes(tree, n => n.type === "strong")[0].props.title, undefined);
    assert.equal(nodes(tree, n => n.type === "td" && n.props.title !== undefined).length, 0);
    assert.equal(nodes(tree, n => n.props?.title !== undefined).length, 1, "only the save button retains its independent action tooltip");
    const cells = nodes(tree, n => n.type?.name === "ParameterCell");
    assert.deepEqual(cells.map(cell => cell.props.value), fields.map(field => field.value));
    assert.equal(cells[0].props.onCommit("777"), true);
    assert.equal(commits[0].patches[0].expectedText, "100");
    cells[0].props.onSourceJump(); assert.equal(jumps[0][0], "ae_group_Param_401.h.HW");
    assert.deepEqual(jumps[0][1].paths, ["[0][0].0"]);
    const oldCommit = cells[0].props.onCommit;
    editor = { ...editor, filePath: "D:/ae/ae_group_Param_2.h", resolveFilePath: "snapshot:2", sessionId: 6 };
    parsedFields = parsedFields.filter(field => field.path !== items[0].cpp_path);
    r.render(view, props()); await tick(); tree = r.render(view, props());
    assert.equal(nodes(tree, n => n.type === "strong")[0].props.children, "ae_group_Param_2.h");
    assert.equal(oldCommit("888"), false);
    assert.equal(nodes(tree, n => n.type?.name === "ParameterCell")[0].props.value, "—", "missing exact field must not borrow a prefix child");
  } finally { r.dispose(); }
});

test("independent ISP selector keeps theme chrome, dismisses popup and changes ISP without native Select", () => {
  const previous = globalThis.document, listeners = new Map(), selected = [];
  const r = runtime({ "react-i18next": { useTranslation: () => ({ t: key => key }) }, "@fluentui/react-icons": { ChevronDown16Regular: "Chevron" } });
  const view = r.load("src/views/mtk/isp7s/Isp7sIspSelect.tsx").Isp7sIspSelect;
  try {
    globalThis.document = { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) };
    let tree = r.render(view, { onSelect: id => selected.push(id) });
    assert.equal(tree.props.style.background, "var(--colorNeutralBackground2)");
    assert.equal(nodes(tree, n => n.type === "select").length, 0);
    nodes(tree, n => n.props?.["aria-haspopup"] === "listbox")[0].props.onClick();
    tree = r.render(view, { onSelect: id => selected.push(id) });
    assert.equal(tree.props.style.background, "var(--colorNeutralBackground3)");
    nodes(tree, n => n.props?.role === "option" && n.props.children === "ISP6S")[0].props.onClick();
    r.render(view, { onSelect: id => selected.push(id) });
    assert.deepEqual(selected, ["ISP6S"]); assert.equal(listeners.size, 0);
  } finally { r.dispose(); if (previous === undefined) delete globalThis.document; else globalThis.document = previous; }
});

test("parameter selector chrome keeps compact height, native keyboard/disabled states and filename ellipsis", () => {
  const rules = new Map();
  postcss.parse(read("src/views/mtk/isp7s/isp7s.css")).walkRules(rule => {
    rules.set(rule.selector, Object.fromEntries(rule.nodes.filter(node => node.type === "decl").map(node => [node.prop, node.value])));
  });
  const root = rules.get(".isp7s-param-selector-row .isp7s-param-id-select"), input = rules.get(".isp7s-param-id-select .isp7s-param-id-input");
  assert.ok(root); assert.ok(input);
  assert.equal(root.height, "24px"); assert.equal(root.width, "88px"); assert.equal(root["flex-shrink"], "0");
  assert.equal(input.height, "24px"); assert.equal(input["min-width"], "0");
  assert.equal(input["font-family"], "var(--luxe-font-monospace)"); assert.equal(input["font-weight"], "700");
  assert.equal(input["font-variant-numeric"], "tabular-nums");
  assert.ok(rules.has(".isp7s-param-id-select .isp7s-param-id-input:hover:not(:disabled)"));
  assert.ok(rules.has(".isp7s-param-id-select .isp7s-param-id-input:active:not(:disabled)"));
  assert.equal(rules.get(".isp7s-param-id-select .isp7s-param-id-input:focus-visible").outline, "2px solid var(--colorStrokeFocus2)");
  assert.equal(rules.get(".isp7s-param-id-select .isp7s-param-id-input:disabled").color, "var(--colorNeutralForegroundDisabled)");
  assert.equal(rules.get(".isp7s-param-id-control:has(select:disabled) .isp7s-param-id-chevron").color, "var(--colorNeutralForegroundDisabled)");
  const chip = rules.get(".isp7s-param-file"), filename = rules.get(".isp7s-param-file-name");
  assert.equal(chip.height, "24px"); assert.equal(chip["min-width"], "0"); assert.equal(chip.flex, "0 1 auto");
  assert.equal(filename["min-width"], "0"); assert.equal(filename["text-overflow"], "ellipsis"); assert.equal(filename["white-space"], "nowrap");
  assert.equal(rules.get(".isp7s-param-file-icon")["flex-shrink"], "0");
  for (const [selector, declarations] of rules) if (/isp7s-param-(?:id-(?:select|input|chevron)|file)/.test(selector)) {
    for (const value of Object.values(declarations)) assert.doesNotMatch(value, /#[\da-f]{3,8}\b|rgba?\(/i, "parameter chrome must not freeze a screenshot colour");
  }
});

test("parameter ID and filename use contrasting semantic tokens in actual LUXE light and dark themes", () => {
  const { luxeLightTheme, luxeDarkTheme } = tsModuleRuntime()("src/theme/fluent-tokens.ts");
  const rules = new Map();
  postcss.parse(read("src/views/mtk/isp7s/isp7s.css")).walkRules(rule => {
    rules.set(rule.selector, Object.fromEntries(rule.nodes.filter(node => node.type === "decl").map(node => [node.prop, node.value])));
  });
  const input = rules.get(".isp7s-param-id-select .isp7s-param-id-input"), chip = rules.get(".isp7s-param-file");
  assert.ok(input); assert.ok(chip);
  assert.equal(input.background, "transparent");
  assert.equal(input.color, "var(--colorNeutralForeground1)");
  assert.equal(rules.get(".isp7s-param-id-select .isp7s-param-id-input:disabled").background, "transparent");
  assert.equal(rules.get(".isp7s-param-id-select .isp7s-param-id-input:hover:not(:disabled)").background, "var(--colorBrandBackground)");
  assert.equal(rules.get(".isp7s-param-id-select .isp7s-param-id-chevron").color, input.color);
  const activeArrow = [...rules].find(([selector]) => selector.includes(":has(select:hover:not(:disabled))"))?.[1];
  assert.equal(activeArrow.color, "var(--colorNeutralForegroundOnBrand)");
  assert.equal(chip.background, "var(--colorBrandBackground2)"); assert.equal(chip.color, "var(--colorBrandForeground2)");
  const luminance = hex => {
    assert.match(hex, /^#[\da-f]{6}$/i);
    const [r, g, b] = [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const resolve = (theme, value) => { const match = /^var\(--(\w+)\)$/.exec(value); assert.ok(match, value); assert.ok(theme[match[1]], match[1]); return theme[match[1]]; };
  const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const theme of [luxeLightTheme, luxeDarkTheme]) {
    for (const rule of [input, chip, rules.get(".isp7s-param-id-select .isp7s-param-id-input option"), rules.get(".fui-Tooltip__content.isp7s-param-path-tooltip")]) {
      const background = rule.background === "transparent" ? rules.get(".isp7s-param-selector-row").background : rule.background;
      assert.ok(contrast(resolve(theme, rule.color), resolve(theme, background)) >= 4.5, "normal text contrast must remain at least 4.5:1");
    }
    for (const state of ["hover", "active"]) {
      const rule = rules.get(`.isp7s-param-id-select .isp7s-param-id-input:${state}:not(:disabled)`);
      assert.equal(rule.color, "var(--colorNeutralForegroundOnBrand)");
      assert.ok(contrast(resolve(theme, rule.color), resolve(theme, rule.background)) >= 4.5, `${state} state loses number contrast`);
    }
  }
  assert.notEqual(luxeLightTheme.colorBrandBackground2, luxeDarkTheme.colorBrandBackground2);
  assert.notEqual(luxeLightTheme.colorBrandForeground2, luxeDarkTheme.colorBrandForeground2);
});

test("source selector is 32px like the image search row, and match status strings cover all locales", () => {
  const css = postcss.parse(read("src/views/mtk/isp7s/isp7s.css"));
  const rules = new Map(); css.walkRules(rule => { const values = {}; rule.walkDecls(d => values[d.prop] = d.value); rules.set(rule.selector, values); });
  assert.equal(rules.get(".isp7s-param-selector-row").height, "32px");
  assert.equal(rules.get(".isp7s-param-selector-row")["max-height"], "32px");
  assert.equal(rules.get(".isp7s-isp-select").width, "140px");
  assert.equal(rules.get(".isp7s-isp-select").height, "32px");
  assert.match(read("src/views/mtk/isp7s/TablePane/TablePane.tsx"), /className="flex h-8 shrink-0 items-center gap-2 px-4"/);
  const states = ["no-image", "loading", "no-directory", "missing", "invalid", "unmatched", "selecting", "matched", "manual", "blocked", "retry"];
  for (const locale of ["zh_CN", "zh_TW", "en_US", "ja_JP", "tr_TR"]) {
    const strings = JSON.parse(read(`src-tauri/resources/translations/${locale}.json`));
    for (const state of states) assert.equal(typeof strings[`isp7s.param_match.${state}`], "string");
  }
});
