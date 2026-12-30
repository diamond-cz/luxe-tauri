import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const pane = "src/views/mtk/isp7s/TablePane/";
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
function runtime(imports = {}, globals = {}) {
  let current, nextId = 0;
  const mounts = [];
  const react = {
    memo: component => component,
    useState(initial) { const owner = current, at = owner.index++; if (!(at in owner.slots)) owner.slots[at] = typeof initial === "function" ? initial() : initial;
      return [owner.slots[at], value => { if (owner.disposed) owner.lateWrites++; const next = typeof value === "function" ? value(owner.slots[at]) : value;
        if (!Object.is(next, owner.slots[at])) { owner.slots[at] = next; owner.dirty = true; } }]; },
    useRef(initial) { const at = current.index++; return current.slots[at] ??= { current: initial }; },
    useId() { return react.useRef("fixture-id-" + nextId++).current; },
    useMemo(fn, deps) { const at = current.index++, previous = current.slots[at];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) current.slots[at] = { deps, value: fn() };
      return current.slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(fn, deps) { const at = current.index++, previous = current.effects[at];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) { previous?.cleanup?.(); current.effects[at] = { deps, pending: fn }; } },
  };
  react.useLayoutEffect = react.useEffect;
  const load = tsModuleRuntime({ react, "@/locales/i18n": { i18n: { t: key => key } }, "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@fluentui/react-components": Object.fromEntries(["Button", "Input", "Tab", "TabList", "Badge", "Label", "Select"].map(name => [name, name])),
    "@fluentui/react-icons": new Proxy({}, { get: (_, name) => String(name) }), ...imports,
  }, { window: { localStorage: { getItem: () => null, setItem() {} } }, ...globals });
  const mount = () => {
    const state = { slots: [], effects: [], index: 0, dirty: false, disposed: false, lateWrites: 0 };
    const api = { render(component, props, attach) {
      for (let i = 0; i < 16; i++) {
        current = state; state.index = 0; state.dirty = false;
        const result = component(props); attach?.(result);
        state.effects.forEach(effect => { if (effect?.pending) { const setup = effect.pending; delete effect.pending; effect.cleanup = setup(); } });
        if (!state.dirty) return result;
      }
      throw Error("details fixture did not settle");
    }, dispose() { state.effects.forEach(effect => { effect?.cleanup?.(); if (effect) delete effect.cleanup; }); state.disposed = true; }, get lateWrites() { return state.lateWrites; } };
    mounts.push(api); return api;
  };
  return { load, mount, dispose() { mounts.reverse().forEach(mount => mount.dispose()); } };
}
function documentFixture(id) {
  return { sections: [{ name: "AE", fields: [{ key: "AE_TAG_AEDB_ID", value: String(id) }, { key: "AE_TAG_TARGET", value: String(id + 1) }] },
    { name: "AWB", fields: [{ key: "AWB_GAIN", value: String(id + 2) }] }],
    ae_tables: [{ name: "5x5_LE", rows: 1, columns: 2, values: [id, id + 1] }, { name: "15x15_LE", rows: 1, columns: 2, values: [id + 2, id + 3] }],
    modules: [], source: { kind: "toml", parser: "native", path: "image-" + id + ".toml", content_mode: "native" }, needs_fallback: false, preparation: null };
}
const exifRows = tree => nodes(tree, node => node.type?.name === "ExifRows")[0];
const tabs = tree => nodes(tree, node => node.type === "Tab").map(node => node.props.value);
function exifHarness() {
  const requests = [], r = runtime({ "@/ipc/imageScan": { loadImageExif: path => new Promise((resolve, reject) => requests.push({ path, resolve, reject })) } });
  const view = r.load(pane + "ExifTable.tsx").ExifTable, owner = r.mount();
  const props = { tomlPath: "D:/images/A.toml", revision: 1, dataset: [] };
  return { r, owner, requests, props, render: (next = props) => owner.render(view, next) };
}

test("switching AEDB-tagged images preserves EXIF tabs, query and row identity while current values replace prior read-only values", async () => {
  const h = exifHarness();
  try {
    h.render(); h.requests[0].resolve(documentFixture(401)); await tick(); let tree = h.render();
    nodes(tree, n => n.type === "TabList")[0].props.onTabSelect({}, { value: "AWB" });
    nodes(tree, n => n.type === "Input")[0].props.onChange({}, { value: "GAIN" });
    tree = h.render(); const before = exifRows(tree), moduleKeys = nodes(tree, n => n.type === "Tab").map(n => n.key);
    assert.equal(before.props.fields[0].value, "403");
    const b = { ...h.props, tomlPath: "D:/images/B.toml" };
    tree = h.render(b);
    assert.deepEqual(tabs(tree), ["AE", "AE_Table", "AWB", "Detail"], "loading another ID must not clear the module navigation");
    assert.equal(tree.props["aria-busy"], true); assert.equal(tree.props["data-exif-stale"], "true");
    assert.equal(exifRows(tree).type, before.type); assert.equal(exifRows(tree).key, before.key);
    assert.equal(exifRows(tree).props.fields[0].value, "403");
    assert.equal(nodes(tree, n => n.type === "Input")[0].props.value, "GAIN");
    assert.equal(nodes(tree, n => n.type === "TabList")[0].props.selectedValue, "AWB");
    h.requests[1].resolve(documentFixture(7)); await tick(); tree = h.render(b);
    assert.equal(tree.props["aria-busy"], false); assert.equal(tree.props["data-exif-stale"], undefined);
    assert.equal(exifRows(tree).props.fields[0].value, "9"); assert.equal(exifRows(tree).key, before.key);
    assert.deepEqual(nodes(tree, n => n.type === "Tab").map(n => n.key), moduleKeys);
    h.render(b); assert.equal(h.requests.length, 2, "parameter-file matching rerenders do not reload the same EXIF document");
    const c = { ...b, tomlPath: "D:/images/C.toml" }, d = { ...b, tomlPath: "D:/images/D.toml" };
    h.render(c); h.render(d); h.requests[3].resolve(documentFixture(201)); await tick();
    h.requests[2].reject(Error("obsolete C")); await tick(); tree = h.render(d);
    assert.equal(exifRows(tree).props.fields[0].value, "203");
    assert.equal(tree.props["aria-busy"], false); assert.equal(nodes(tree, n => n.props?.role === "alert").length, 0);
  } finally { h.r.dispose(); }
});

test("AE_Table view and selected statistics block survive image changes without reattaching the wheel listener", async () => {
  const h = exifHarness(); let added = 0, removed = 0;
  const viewport = { scrollLeft: 25, scrollTop: 100, scrollWidth: 1000, clientWidth: 400,
    addEventListener() { added++; }, removeEventListener() { removed++; } };
  const attach = tree => { const scroll = nodes(tree, n => n.props?.["data-isp7s-details-scroll"])[0]; if (scroll?.ref) scroll.ref.current = viewport; };
  const tableOwner = h.r.mount();
  try {
    h.render(); h.requests[0].resolve(documentFixture(401)); await tick(); let tree = h.render();
    nodes(tree, n => n.type === "TabList")[0].props.onTabSelect({}, { value: "AE_Table" }); tree = h.render();
    const before = nodes(tree, n => n.type?.name === "ExifAeTables")[0];
    let block = tableOwner.render(before.type, before.props, attach);
    nodes(block, n => n.type === "Select")[0].props.onChange({ target: { value: "15x15_LE" } });
    block = tableOwner.render(before.type, before.props, attach);
    assert.equal(nodes(block, n => n.type === "Select")[0].props.value, "15x15_LE"); assert.equal(added, 1);
    const next = { ...h.props, tomlPath: "D:/images/B.toml" };
    tree = h.render(next);
    assert.ok(nodes(tree, n => n.type?.name === "ExifAeTables")[0], "the current statistics view must remain mounted during the read");
    h.requests[1].resolve(documentFixture(7)); await tick(); tree = h.render(next);
    const after = nodes(tree, n => n.type?.name === "ExifAeTables")[0];
    assert.equal(after.type, before.type); assert.equal(after.key, before.key, "path/revision is not a component-remount key");
    block = tableOwner.render(after.type, after.props, attach);
    assert.equal(nodes(block, n => n.type === "Select")[0].props.value, "15x15_LE");
    assert.ok(nodes(block, n => n.type === "pre")[0].props.children.includes("9"));
    assert.equal(viewport.scrollLeft, 25); assert.equal(viewport.scrollTop, 100); assert.equal(added, 1); assert.equal(removed, 0);
  } finally { h.r.dispose(); assert.equal(removed, 1); }
});

test("EXIF retention is limited to one dataset/revision; new scope, no image, current errors and unmount cannot expose stale values", async () => {
  const h = exifHarness();
  try {
    h.render(); h.requests[0].resolve(documentFixture(401)); await tick(); h.render();
    const refreshed = { ...h.props, revision: 2 };
    let tree = h.render(refreshed); assert.equal(exifRows(tree), undefined);
    h.requests[1].resolve(documentFixture(7)); await tick(); tree = h.render(refreshed); assert.equal(exifRows(tree).props.fields[0].value, "7");
    const replaced = { ...refreshed, dataset: [], tomlPath: "D:/other/A.toml" };
    tree = h.render(replaced); assert.equal(exifRows(tree), undefined, "new dataset identity is never a display fallback for the previous folder");
    h.requests[2].resolve(documentFixture(201)); await tick(); h.render(replaced);
    const failed = { ...replaced, tomlPath: "D:/other/B.toml" };
    h.render(failed); h.requests[3].reject(Error("current read failed")); await tick(); tree = h.render(failed);
    assert.equal(exifRows(tree), undefined); assert.equal(tree.props["aria-busy"], false);
    assert.ok(nodes(tree, n => n.props?.role === "alert").length);
    tree = h.render({ ...failed, tomlPath: null }); assert.equal(exifRows(tree), undefined);
    const late = { ...failed, tomlPath: "D:/other/C.toml" };
    h.render(late); h.owner.dispose(); h.requests[4].resolve(documentFixture(999)); await tick(); assert.equal(h.owner.lateWrites, 0);
  } finally { h.r.dispose(); }
});

test("EXIF row viewport remains mounted, follows selected keys, and clamps after a shorter document arrives", () => {
  let observes = 0, disconnects = 0;
  const viewport = { clientHeight: 152, scrollTop: 0 };
  const r = runtime({}, { ResizeObserver: class { observe() { observes++; } disconnect() { disconnects++; } },
    document: { createRange: () => ({ selectNodeContents() {} }) },
    window: { getSelection: () => ({ removeAllRanges() {}, addRange() {} }) } });
  const component = r.load(pane + "ExifRows.tsx").ExifRows, owner = r.mount();
  const fields = Array.from({ length: 160 }, (_, index) => ({ key: "KEY_" + index, value: "A_" + index }));
  const attach = tree => { nodes(tree, n => n.props?.["data-isp7s-details-scroll"])[0].ref.current = viewport; };
  try {
    let tree = owner.render(component, { fields }, attach);
    viewport.scrollTop = 3800;
    nodes(tree, n => n.props?.["data-isp7s-details-scroll"])[0].props.onScroll({ currentTarget: viewport });
    tree = owner.render(component, { fields }, attach);
    const row = nodes(tree, n => n.props?.role === "row" && n.props["aria-rowindex"] === 102)[0];
    nodes(row, n => n.props?.role === "cell")[1].props.onClick({ currentTarget: { focus() {}, querySelector: () => ({}) } });
    const changed = fields.map(field => ({ ...field, value: field.value.replace("A_", "B_") }));
    tree = owner.render(component, { fields: changed }, attach);
    assert.equal(viewport.scrollTop, 3800); assert.equal(observes, 1);
    let copied;
    nodes(nodes(tree, n => n.props?.role === "row" && n.props["aria-rowindex"] === 102)[0], n => n.props?.role === "cell")[1].props.onCopy({ clipboardData: { setData: (_, value) => { copied = value; } }, preventDefault() {} });
    assert.equal(copied, "B_100", "copy uses the newly loaded value in the retained row");
    const rotated = [changed.at(-1), ...changed.slice(0, -1)]; tree = owner.render(component, { fields: rotated }, attach);
    const selected = nodes(tree, n => n.props?.role === "cell" && n.props["aria-selected"]);
    assert.equal(selected.length, 1); selected[0].props.onCopy({ clipboardData: { setData: (_, value) => { copied = value; } }, preventDefault() {} });
    assert.equal(copied, "B_100", "a reordered key must not highlight a different field at the previous row index");
    tree = owner.render(component, { fields: changed.slice(0, 5) }, attach);
    assert.equal(viewport.scrollTop, 38, "scroll is clamped to five rows minus the four-row viewport, not reset unnecessarily"); assert.equal(nodes(tree, n => n.props?.role === "row" && n.props["aria-rowindex"] !== undefined).length, 5);
    assert.equal(observes, 1); assert.equal(disconnects, 0);
  } finally { r.dispose(); assert.equal(disconnects, 1); }
});

test("bcompare keeps fixed rows and font while AEDB changes source files and old field callbacks remain rejected", async () => {
  const reads = [], commits = [], jumps = [], r = runtime({ "@/ipc/cppParser": { parseCppFile: path => new Promise(resolve => reads.push({ path, resolve })) } });
  const view = r.load("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx").ParaCheckMode, owner = r.mount();
  const schema = { Image: {}, para_check: { items: [{ label: "HW_VERSION", cpp_path: "[0][0].0", toml_key: "HW" }, { label: "BV_OFFSET", cpp_path: "[2][15].0", toml_key: "BV" }] } };
  const editor = (filePath, sessionId, offset) => ({ filePath, importRevision: 1, sessionId, revision: 0, resolveFilePath: "snapshot:" + sessionId,
    text: " { " + (100 + offset) + " },\n { " + (200 + offset) + " },", savedText: " { " + (100 + offset) + " },\n { " + (200 + offset) + " },",
    getText() { return this.text; }, onPatch: patch => { commits.push(patch); return true; }, onSave: async () => {}, onSourceJump: (...args) => jumps.push(args) });
  const a = editor("D:/ae/ae_group_Param_401.h", 1, 0), b = editor("D:/ae/ae_group_Param_7.h", 2, 7);
  const fields = offset => schema.para_check.items.map((item, index) => ({ path: item.cpp_path, value: String(100 + index * 100 + offset), line: index + 1,
    column_start: 3, column_end: 6, index: 0, comment: "", depth: 1, value_type: "number" }));
  const props = { filePath: a.filePath, schema, tomlData: { HW: "100", BV: "200" }, sourceEditor: a };
  const table = tree => nodes(tree, n => n.type === "table")[0];
  try {
    let tree = owner.render(view, props), initialRows = table(tree).props.style.gridTemplateRows;
    reads[0].resolve({ fields: fields(0) }); await tick(); tree = owner.render(view, props);
    const readyStyle = table(tree).props.style;
    assert.equal(initialRows, readyStyle.gridTemplateRows, "loading must not insert a row that resizes every cell");
    const oldCells = nodes(tree, n => n.type?.name === "ParameterCell"), oldCommit = oldCells[0].props.onCommit;
    const next = { ...props, filePath: b.filePath, tomlData: { HW: "107", BV: "207" }, sourceEditor: null };
    tree = owner.render(view, next);
    assert.equal(table(tree).props.style.gridTemplateRows, readyStyle.gridTemplateRows);
    assert.equal(table(tree).props.style.fontSize, readyStyle.fontSize);
    assert.equal(oldCommit("999"), false); assert.equal(commits.length, 0);
    assert.ok(nodes(tree, n => n.type?.name === "ParameterCell").every(cell => !cell.props.editable));
    const bound = { ...next, sourceEditor: b };
    tree = owner.render(view, bound); assert.equal(table(tree).props.style.gridTemplateRows, readyStyle.gridTemplateRows);
    reads[1].resolve({ fields: fields(7) }); await tick(); tree = owner.render(view, bound);
    oldCells[0].props.onSourceJump(); assert.equal(jumps.length, 0, "a delayed old-file source action cannot retarget a structurally similar new file");
    assert.deepEqual(nodes(tree, n => n.type?.name === "ParameterCell").map(n => n.props.value), ["107", "207"]);
    assert.equal(table(tree).props.style.gridTemplateRows, readyStyle.gridTemplateRows);
    assert.notEqual(nodes(tree, n => n.type?.name === "ParameterCell")[0].key, oldCells[0].key, "leaf editors retain source-specific identity even though the table frame is stable");
    assert.equal(nodes(tree, n => n.type?.name === "ParameterCell")[0].props.onCommit("888"), true);
    assert.equal(commits[0].sessionId, 2); assert.equal(commits[0].patches[0].expectedText, "107");
  } finally { r.dispose(); }
});

test("bcompare save keeps its accepted numeric buffer through the pending parse frame and supports a second edit", async () => {
  const reads = [], writes = [];
  const r = runtime({ "@/ipc/cppParser": { parseCppFile: path => new Promise(resolve => reads.push({ path, resolve })) } });
  const store = r.load("src/stores/documentStore.ts").createDocumentStore().useDocumentStore;
  const input = r.load("src/features/source/inputBuffers.ts");
  const filePath = "D:/ae/ae_group_Param_401.h", initial = "int values[] = { 21 };\n";
  store.getState().open(filePath, initial, 1);
  const draft = () => store.getState().sessions[filePath].draft;
  const schema = { Image: {}, para_check: { items: [{ label: "FLOW", cpp_path: "[0].0", toml_key: "FLOW" }] } };
  const editor = () => ({ filePath, importRevision: 1, sessionId: draft().sessionId, revision: draft().version,
    resolveFilePath: "snapshot:" + draft().version, text: draft().text, savedText: draft().savedText, getText: () => draft().text,
    onPatch(transaction) { try { store.getState().patch(filePath, transaction); return true; } catch { return false; } },
    async onSave() { await input.flushSourceInputs(); const value = draft(); writes.push(value.text); store.getState().saved(filePath, value); },
    onSourceJump() {},
  });
  const fields = text => { const value = /\{ (\d+) \}/.exec(text); return [{ path: "[0].0", value: value[1], line: 1,
    column_start: value.index + 2, column_end: value.index + 2 + value[1].length, index: 0, depth: 1, comment: "", value_type: "number" }]; };
  const view = r.load("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx").ParaCheckMode;
  const owner = r.mount(), cellOwner = r.mount(); let tree;
  const render = () => {
    tree = owner.render(view, { filePath, schema, tomlData: { FLOW: "21" }, sourceEditor: editor() });
    const cell = nodes(tree, node => node.type?.name === "ParameterCell")[0];
    return cellOwner.render(cell.type, cell.props);
  };
  try {
    render(); reads[0].resolve({ fields: fields(initial) }); await tick();
    for (const value of ["21250818", "20250818"]) {
      let cell = render(); cell.props.onFocus(); cell.props.onChange({ target: { value } }); cell = render();
      const save = nodes(tree, node => node.type === "Button")[0]; assert.equal(save.props.disabled, false);
      save.props.onClick();
      // React may render the new store revision before the Promise ACK settles.
      // Its parser result is deliberately still pending in this frame.
      cell = render();
      assert.equal(cell.props.value, value, "never replace a committed input with a transient em dash");
      await tick(); assert.equal(writes.length, value === "21250818" ? 1 : 2);
      assert.ok(writes.at(-1).includes(value));
      reads.at(-1).resolve({ fields: fields(draft().text) }); await tick(); render();
      assert.equal(nodes(tree, node => node.props?.role === "alert").length, 0);
      assert.equal(draft().text, draft().savedText);
    }
  } finally { r.dispose(); assert.equal(input.sourceInputBufferCount(), 0); }
});

test("bcompare parser-pending controls preserve invalid/IME input and do not silently authorize a save", async () => {
  const r = runtime({ "@/ipc/cppParser": { parseCppFile: async () => ({ fields: [] }) } });
  const input = r.load("src/features/source/inputBuffers.ts");
  const view = r.load("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx").ParaCheckMode, owner = r.mount();
  const schema = { Image: {}, para_check: { items: [{ label: "FLOW", cpp_path: "[0].0" }] } };
  const tree = owner.render(view, { filePath: "D:/ae/401.h", schema, tomlData: {}, sourceEditor: null });
  const cell = nodes(tree, node => node.type?.name === "ParameterCell")[0];
  for (const composing of [false, true]) {
    const leaf = r.mount(); let commits = 0;
    const props = { ...cell.props, value: "21", editable: true, onCommit: () => { commits++; return false; } };
    let node = leaf.render(cell.type, props); node.props.onFocus();
    if (composing) node.props.onCompositionStart();
    node.props.onChange({ target: { value: composing ? "22" : "not-a-number" } });
    node = leaf.render(cell.type, { ...props, value: "—", editable: false });
    assert.equal(node.props.value, composing ? "22" : "not-a-number");
    await assert.rejects(input.flushSourceInputs()); assert.equal(commits, 0);
    node.props.onKeyDown({ key: "Escape", nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur() {} } });
    node = leaf.render(cell.type, { ...props, value: "23", editable: true });
    assert.equal(node.props.value, "23", "Escape during a pending frame must not leave a placeholder stuck in the next valid projection");
    await input.flushSourceInputs();
    leaf.dispose();
  }
  r.dispose(); assert.equal(input.sourceInputBufferCount(), 0);
});

test("a delayed Save failure cannot replace a newer file's status or finish its pending Save", async () => {
  const reads = [];
  const r = runtime({ "@/ipc/cppParser": { parseCppFile: path => new Promise(resolve => reads.push({ path, resolve })) } });
  const view = r.load("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx").ParaCheckMode, owner = r.mount();
  const feedback = r.load("src/stores/sourceFeedbackStore.ts").useSourceFeedbackStore;
  const schema = { Image: {}, para_check: { items: [{ label: "FLOW", cpp_path: "[0].0" }] } };
  let failA, finishB;
  const editor = (filePath, sessionId, value, onSave) => ({ filePath, importRevision: 1, sessionId, revision: 0,
    resolveFilePath: `snapshot:${sessionId}`, text: `{ ${value} },`, savedText: `{ ${value - 1} },`, getText: () => `{ ${value} },`, onPatch: () => false, onSave, onSourceJump() {} });
  const a = editor("D:/A.h", 1, 101, () => new Promise((_, reject) => { failA = reject; }));
  const b = editor("D:/B.h", 2, 201, () => new Promise(resolve => { finishB = resolve; }));
  const fields = value => [{ path: "[0].0", line: 1, value: String(value), column_start: 2, column_end: 5 }];
  const render = sourceEditor => owner.render(view, { filePath: sourceEditor.filePath, sourceEditor, schema, tomlData: {} });
  const button = tree => nodes(tree, node => node.type === "Button")[0];
  try {
    render(a); reads[0].resolve({ fields: fields(101) }); await tick(); let tree = render(a); button(tree).props.onClick();
    render(b); reads[1].resolve({ fields: fields(201) }); await tick(); tree = render(b); button(tree).props.onClick();
    failA(Error("old file failed")); await tick(); tree = render(b);
    assert.equal(button(tree).props.disabled, true); assert.equal(nodes(tree, node => node.props?.role === "alert").length, 0);
    assert.equal(feedback.getState().notice, null);
    finishB(); await tick(); tree = render(b); assert.equal(button(tree).props.disabled, false);
  } finally { r.dispose(); }
});

test("detail EXIF scope is the image dataset rather than the matched parameter file", () => {
  const source = readFileSync(new URL("../../src/views/mtk/isp7s/Isp7sAeVisual.tsx", import.meta.url), "utf8");
  assert.equal([...source.matchAll(/imageEntries=\{imageDir\.entries\}/g)].length, 2);
  assert.match(source, /<ExifTable[^>]*dataset=\{imageEntries\}/);
});
