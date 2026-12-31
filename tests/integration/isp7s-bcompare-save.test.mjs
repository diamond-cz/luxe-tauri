import test from "node:test";
import assert from "node:assert/strict";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

// Whole hook/store/bcompare/CAE modules. Only React scheduling and native disk/
// parser ports are adapted; field arrays are public synthetic data, not client headers.
function harness() {
  let owner, nextTimer = 0, disk = "", token = "disk-1", activeParse = false, externalSequence = 0;
  const baselines = new Map();
  const mounts = [], timers = new Map(), jobs = [], handles = new Map(), released = [], writes = [], nativeCalls = [], nativeDialogs = [], jumps = [];
  const react = {
    useState(initial) { const state = owner, at = state.index++; if (!(at in state.slots)) state.slots[at] = typeof initial === "function" ? initial() : initial;
      return [state.slots[at], value => { const next = typeof value === "function" ? value(state.slots[at]) : value;
        if (!Object.is(next, state.slots[at])) { state.slots[at] = next; state.dirty = true; } }]; },
    useRef(initial) { const at = owner.index++; return owner.slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = owner.index++, old = owner.slots[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) owner.slots[at] = { deps, value: fn() };
      return owner.slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(setup, deps) { const at = owner.index++, old = owner.effects[at];
      if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) { old?.cleanup?.(); owner.effects[at] = { deps, pending: setup }; } },
  };
  react.useLayoutEffect = react.useEffect;
  const path = "D:/synthetic/ae_group_Param_401.h";
  const textAt = target => { if (target === path) return disk;
    assert.ok(handles.has(target), `a reader queried an expired handle: ${target}`); return handles.get(target); };
  const fields = (text, query) => {
    const lines = text.split("\n"), line = lines.findIndex(value => value.trimEnd().endsWith("// " + query));
    if (line < 0) return [];
    const content = lines[line], start = content.indexOf("{") + 1, body = content.slice(start, content.indexOf("}"));
    return [...body.matchAll(/[-+]?\d+(?:\.\d*)?/g)].map((match, index) => ({ path: query + "." + index, value: match[0], line: line + 1,
      column_start: start + match.index, column_end: start + match.index + match[0].length, index, comment: "", depth: 1, value_type: "number" }));
  };
  const ports = { react,
    "react-i18next": { useTranslation: () => ({ t: key => key }) }, "@/locales/i18n": { i18n: { t: key => key } },
    "@fluentui/react-components": { Button: "Button", Badge: "Badge", Dropdown: "Dropdown", Option: "Option" },
    "@fluentui/react-icons": new Proxy({}, { get: (_, name) => String(name) }),
    "@tauri-apps/plugin-dialog": { confirm: async () => false, message: async text => { nativeDialogs.push(text); } },
    "./client": { call: async (command, args) => {
      nativeCalls.push(command);
      if (command === "resolve_document_file") return { status: "ok", value: { canonical_path: path } };
      if (command === "open_document_file") return { status: "ok", value: { canonical_path: path, disk_token: token, text: disk, encoding: "Utf8", newline: "lf" } };
      if (command === "release_document_file") { baselines.delete(args.diskToken); return; }
      if (command === "refresh_document_file") {
        assert.ok(baselines.has(args.diskToken), "refresh must own its original native baseline");
        if (baselines.get(args.diskToken) === disk) return { status: "ok", value: null };
        token = `external-${++externalSequence}`; baselines.set(token, disk);
        return { status: "ok", value: { canonical_path: path, disk_token: token, text: disk, encoding: "Utf8", newline: "lf" } };
      }
      if (command === "save_document_file") {
        assert.equal(baselines.get(args.expectedDiskToken), disk); disk = args.contents; writes.push(disk); token = `disk-${writes.length + 1}`;
        baselines.delete(args.expectedDiskToken); baselines.set(token, disk);
        return { status: "ok", value: { disk_token: token } };
      }
      if (command === "parse_source_snapshot") {
        if (activeParse) return { status: "busy", retry_after_ms: 120 };
        activeParse = true;
        return new Promise(resolve => jobs.push({ args, resolve() {
          activeParse = false; const handle = `snapshot-${jobs.length}`; handles.set(handle, args.contents);
          resolve({ status: "ok", value: { document_id: args.documentId, session_id: args.sessionId, revision: args.revision, handle } });
        } }));
      }
      if (command === "release_source_snapshot") { assert.ok(handles.delete(args.handle), "a shared handle must be released exactly once"); released.push(args.handle); return; }
      if (command === "parse_cpp_file") return { fields: [fields(textAt(args.path), "[0]")[0], fields(textAt(args.path), "[1]")[0]] };
      if (command === "cpp_get_fields_at_path") return fields(textAt(args.path), args.query);
      if (command === "cpp_clear_cache") return;
      throw Error(`Unadapted native command: ${command}`);
    } },
  };
  const load = tsModuleRuntime(ports, { window: { addEventListener() {}, removeEventListener() {} },
    document: { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    setTimeout(fn, ms) { const id = ++nextTimer; timers.set(id, { fn, ms }); return id; }, clearTimeout(id) { timers.delete(id); } });
  const model = load("src/features/mtk/isp7s/ae/brightToneThd.ts");
  const lines = ["static int synthetic[] = {", " { 20250818 }, // [0]", " { 26122201 }, // [1]"];
  for (const plan of [model.BRIGHT_TONE_THD_PATHS, model.BRIGHT_TONE_CTRL_THD_PATHS, model.MIDDLE_TONE_THD_PATHS, model.DARK_TONE_THD_PATHS,
    model.FACE_THD_PATHS, model.YELLOW_FT_PATHS, model.WHITE_FT_PATHS, model.BLACK_FT_PATHS]) {
    const sizes = model.brightToneThdSizePaths(plan);
    for (const [query, values] of [[sizes.bv, [2]], [sizes.b2d, [2]], [plan.bv, [0, 100]], [plan.b2d, [0, 100]], [plan.values, [10, 20, 30, 40]]]) {
      lines.push(` { ${values.join(", ")} }, // ${query}`);
    }
  }
  lines.push(" { 1000, 3000 }, // [4][306]", " { 700, 1500 }, // [4][305]", "};"); disk = lines.join("\n"); baselines.set(token, disk);
  const documents = load("src/stores/documentStore.ts"), store = documents.useDocumentStore;
  ports["@/stores/documentStore"] = { ...documents, useDocumentStore: Object.assign(selector => selector(store.getState()), { getState: store.getState, subscribe: store.subscribe }) };
  const mount = () => {
    const state = { index: 0, dirty: false, slots: [], effects: [] };
    const view = { render(component, props) {
      for (let i = 0; i < 20; i++) {
        owner = state; state.index = 0; state.dirty = false; const result = component(props);
        for (const effect of state.effects) if (effect?.pending) { const setup = effect.pending; delete effect.pending; effect.cleanup = setup(); }
        if (!state.dirty) return result;
      }
      throw Error("fixture render did not settle");
    }, dispose() { state.effects.forEach(effect => effect?.cleanup?.()); } };
    mounts.push(view); return view;
  };
  const feedback = load("src/stores/sourceFeedbackStore.ts").useSourceFeedbackStore;
  ports["@/stores/sourceFeedbackStore"] = { useSourceFeedbackStore: Object.assign(selector => selector(feedback.getState()), { getState: feedback.getState }) };
  const useSourceDraft = load("src/hooks/useSourceDraft.ts").useSourceDraft;
  const Compare = load("src/views/mtk/isp7s/ImagePane/AeParameterCompare.tsx").AeParameterCompare;
  const Page = load("src/views/mtk/isp7s/ImagePane/CaeToneThdPage.tsx").CaeToneThdPage;
  const schema = { Image: {}, para_check: { items: [{ label: "FLOW", cpp_path: "[0].0", toml_key: "FLOW" }, { label: "METER", cpp_path: "[1].0", toml_key: "METER" }] } };
  const Notice = load("src/components/common/SourceInputNotice.tsx").SourceInputNotice;
  const notice = mount(), chart = mount(), compare = mount(), table = mount(), cells = [mount(), mount()], cae = mount();
  const readHook = () => useSourceDraft(path, 1);
  const transitions = load("src/services/sourceTransitions.ts");
  const jump = (...args) => { void transitions.runSourceNavigation(() => jumps.push(args)); };
  function render() {
    const noticeTree = notice.render(Notice, {});
    const source = chart.render(readHook, {});
    const comparison = compare.render(Compare, { filePath: path, importRevision: 1, schema, tomlData: {}, onSourceJump: jump });
    const tableElement = nodes(comparison, node => node.type?.name === "ParaCheckMode")[0];
    const tableTree = table.render(tableElement.type, tableElement.props);
    const inputElements = nodes(tableTree, node => node.type?.name === "ParameterCell");
    const inputs = inputElements.map((cell, index) => cells[index].render(cell.type, cell.props));
    const page = cae.render(Page, { filePath: path, resolvePath: source.chartPath, sourceRevision: source.chartRevision,
      sourcePending: source.dirty && !source.tempReady, sourceLoadError: source.error,
      sourceEditor: source.draft ? { filePath: path, importRevision: 1, sessionId: source.draft.sessionId, revision: source.draft.version,
        text: source.draft.text, savedText: source.draft.savedText, getText: source.getText, resolveFilePath: source.chartPath,
        onPatch: source.onPatch, onTextChange: source.onTextChange, onSave: source.onSave, onSourceJump: jump } : null,
      tomlData: { AE_TAG_FACE_20_REAL_BV_X1000: "50", AE_TAG_DRV6_B2D: "50", AE_TAG_DRV6_B2M: "50", AE_TAG_DRV6_M2D: "50" } });
    return { source, table: tableTree, inputs, page, notice: noticeTree };
  }
  return { render, mount, load, jobs, handles, released, writes, store, path, nativeCalls, model, feedback, nativeDialogs, jumps,
    externalEdit(query, index, value) {
      const field = fields(disk, query)[index], lines = disk.split("\n"), row = lines[field.line - 1];
      lines[field.line - 1] = row.slice(0, field.column_start) + String(value) + row.slice(field.column_end); disk = lines.join("\n");
    },
    timers(milliseconds = 120) {
      const work = [...timers].filter(([, item]) => item.ms === milliseconds);
      work.forEach(([id]) => timers.delete(id)); work.forEach(([, item]) => item.fn());
    },
    dispose() { mounts.reverse().forEach(mount => mount.dispose()); } };
}

test("two bcompare edits/save and an immediate pending-cell save keep all CAE tables readable with a single native parse slot", async () => {
  const h = harness();
  const assertCae = tree => {
    assert.equal(nodes(tree, node => node.props?.role === "alert").length, 0, "CAE cannot inherit input-pending/parse-busy as a file-load failure");
    assert.equal(nodes(tree, node => node.type?.type?.name === "ThdTable").length, 8);
  };
  try {
    h.render(); await tick(); h.render(); await tick(); let view = h.render(); assertCae(view.page);
    for (const [index, value] of [[0, "21250818"], [1, "26123022"]]) {
      view.inputs[index].props.onFocus(); view.inputs[index].props.onChange({ target: { value } }); view = h.render();
      view.inputs[index].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false }, preventDefault() {} });
      view = h.render(); assert.equal(view.inputs[index].props.value, value); await tick(); view = h.render();
      const callsBefore = h.nativeCalls.filter(command => command === "parse_source_snapshot").length;
      h.timers(); await tick(); assert.equal(h.jobs.length, index + 1);
      assert.equal(h.nativeCalls.filter(command => command === "parse_source_snapshot").length, callsBefore + 1, "chart and compare must not compete for native admission");
      h.jobs.at(-1).resolve(); await tick(); h.render(); await tick(); view = h.render(); assertCae(view.page);
      nodes(view.table, node => node.type === "Button")[0].props.onClick(); await tick(); h.render(); await tick(); view = h.render();
      assert.equal(h.writes.length, index + 1); assert.equal(h.handles.size, 0); assert.equal(view.source.dirty, false); assertCae(view.page);
    }
    view.inputs[0].props.onFocus(); view.inputs[0].props.onChange({ target: { value: "20250818" } }); view = h.render();
    nodes(view.table, node => node.type === "Button")[0].props.onClick(); view = h.render();
    assert.equal(view.inputs[0].props.value, "20250818"); await tick(); h.render(); await tick(); view = h.render();
    assert.equal(h.writes.length, 3); assert.equal(nodes(view.table, node => node.props?.role === "alert").length, 0); assertCae(view.page);
    assert.equal(h.released.length, 2); assert.equal(view.source.draft.text, view.source.draft.savedText);
  } finally { h.dispose(); }
});

test("invalid Save feedback remains visible through parse completion; right-click is non-modal and correction/Escape clears it", async () => {
  const h = harness();
  const alert = view => nodes(view.table, node => node.props?.role === "alert")[0]?.props.children;
  const save = view => nodes(view.table, node => node.type === "Button")[0].props.onClick();
  try {
    h.render(); await tick(); h.render(); await tick(); let view = h.render();
    // One accepted edit schedules a background parse; another field remains invalid.
    view.inputs[0].props.onFocus(); view.inputs[0].props.onChange({ target: { value: "21250818" } }); view = h.render();
    view.inputs[0].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false }, preventDefault() {} });
    await tick(); view = h.render();
    view.inputs[1].props.onFocus(); view.inputs[1].props.onChange({ target: { value: "26123022是" } }); view = h.render();
    save(view); await tick(); view = h.render();
    assert.equal(h.writes.length, 0); assert.equal(alert(view), "document.input.invalid_number");
    assert.equal(view.inputs[1].props["aria-invalid"], true); assert.equal(view.inputs[1].props.value, "26123022是");
    assert.equal(view.notice.props.duration, 0); assert.equal(h.feedback.getState().notice.reason, "invalid_input");
    const parserCalls = h.nativeCalls.filter(command => command === "parse_cpp_file").length;
    h.timers(); await tick(); h.jobs.at(-1).resolve(); await tick(); view = h.render(); await tick(); view = h.render();
    assert.equal(alert(view), "document.input.invalid_number", "parser completion cannot clear a failed Save error");
    assert.equal(h.nativeCalls.filter(command => command === "parse_cpp_file").length, parserCalls, "action errors must not invalidate the numeric parser projection");
    view.inputs[1].props.onContextMenu({ preventDefault() {}, stopPropagation() {} }); await tick(); view = h.render();
    assert.deepEqual(h.nativeDialogs, []); assert.deepEqual(h.jumps, []);
    view.inputs[0].props.onContextMenu({ preventDefault() {}, stopPropagation() {} }); await tick(); view = h.render();
    assert.deepEqual(h.nativeDialogs, []); assert.deepEqual(h.jumps, []); assert.equal(h.writes.length, 0);
    assert.equal(h.feedback.getState().notice.reason, "invalid_input"); assert.ok(alert(view));
    view.inputs[1].props.onChange({ target: { value: "26123022" } }); view = h.render();
    view.inputs[1].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false }, preventDefault() {} });
    await tick(); view = h.render();
    assert.equal(view.inputs[1].props["aria-invalid"], undefined); assert.equal(h.feedback.getState().notice, null); assert.equal(alert(view), undefined);
    save(view); await tick(); view = h.render(); assert.equal(h.writes.length, 1);
    view.inputs[1].props.onChange({ target: { value: "bad" } }); view = h.render(); save(view); await tick(); view = h.render();
    assert.ok(alert(view));
    view.inputs[1].props.onKeyDown({ key: "Escape", nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur() {} } });
    view = h.render(); assert.equal(view.inputs[1].props.value, "26123022"); assert.equal(alert(view), undefined);
    assert.equal(h.feedback.getState().notice, null); assert.equal(h.writes.length, 1); assert.deepEqual(h.nativeDialogs, []);
    view.inputs[1].props.onChange({ target: { value: "bad again" } }); view = h.render(); save(view); await tick(); view = h.render();
    view.inputs[1].props.onChange({ target: { value: "26123022" } }); view = h.render();
    view.inputs[1].props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false }, preventDefault() {} }); await tick(); view = h.render();
    assert.equal(view.inputs[1].props["aria-invalid"], undefined); assert.equal(h.feedback.getState().notice, null);
    assert.equal(alert(view), undefined); assert.equal(h.writes.length, 1, "returning to the authoritative value clears validation without another write");
    for (const index of [0, 1]) {
      view.inputs[index].props.onFocus(); view.inputs[index].props.onChange({ target: { value: `bad-${index}` } });
      view = h.render(); view.inputs[index].props.onBlur(); await tick(); view = h.render();
    }
    save(view); await tick(); view = h.render();
    view.inputs[0].props.onKeyDown({ key: "Escape", nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur() {} } });
    view = h.render();
    assert.equal(view.inputs[0].props["aria-invalid"], undefined); assert.equal(view.inputs[1].props["aria-invalid"], true);
    assert.equal(nodes(view.table, node => node.type === "Button")[0].props.disabled, false, "another pending field keeps Save available");
    assert.ok(alert(view)); assert.equal(h.feedback.getState().notice.reason, "invalid_input");
    view.inputs[1].props.onKeyDown({ key: "Escape", nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur() {} } });
    view = h.render(); assert.equal(alert(view), undefined); assert.equal(h.feedback.getState().notice, null); assert.equal(h.writes.length, 1);
  } finally { h.dispose(); }
});

test("numeric local/save and external refresh patch the existing CAE/bcompare cells without field reloads or input remounts", async () => {
  const h = harness(), leaf = h.mount();
  const { ThdTable } = h.load("src/views/mtk/isp7s/ImagePane/CaeThdTable.tsx");
  const cells = page => nodes(page, node => node.type?.type?.name === "ThdTable").flatMap(table =>
    nodes(ThdTable(table.props), node => node.type?.name === "EditableNumberTableCell"));
  const target = page => cells(page).find(cell => cell.props.ariaLabel === "Bright Tone values 0");
  try {
    h.render(); await tick(); h.render(); await tick(); let view = h.render();
    const reads = command => h.nativeCalls.filter(call => call === command).length;
    const initialFieldReads = reads("cpp_get_fields_at_path"), initialCompareReads = reads("parse_cpp_file");
    assert.equal(initialFieldReads, 42); assert.equal(initialCompareReads, 1);
    const first = target(view.page); let input = leaf.render(first.type, first.props);
    input.props.children.props.onFocus();
    input.props.children.props.onChange({ target: { value: "77" } });
    input = leaf.render(first.type, first.props);
    input.props.children.props.onKeyDown({ key: "Enter", nativeEvent: { isComposing: false }, preventDefault() {} });
    view = h.render(); await tick();
    assert.equal(target(view.page).key, first.key); assert.equal(target(view.page).props.value, "77");
    assert.equal(reads("cpp_get_fields_at_path"), initialFieldReads); assert.equal(reads("parse_cpp_file"), initialCompareReads);
    h.timers(); await tick(); h.jobs.at(-1).resolve(); await tick(); view = h.render();
    nodes(view.table, node => node.type === "Button")[0].props.onClick(); await tick(); h.render(); await tick(); view = h.render();
    assert.equal(reads("cpp_get_fields_at_path"), initialFieldReads); assert.equal(reads("parse_cpp_file"), initialCompareReads);
    const beforeExternal = cells(view.page);
    h.externalEdit(h.model.BRIGHT_TONE_THD_PATHS.values, 0, "91");
    h.externalEdit("[0]", 0, "21250818");
    h.timers(1500); await tick(); view = h.render(); await tick(); view = h.render();
    assert.equal(reads("refresh_document_file"), 1, "both canonical readers share the actual external-change probe");
    assert.equal(reads("cpp_get_fields_at_path"), initialFieldReads, "valid numeric external changes use current-text projection, not 42 field queries");
    assert.equal(reads("parse_cpp_file"), initialCompareReads);
    const afterExternal = cells(view.page), changed = afterExternal.filter((cell, index) => cell.props.value !== beforeExternal[index].props.value);
    assert.deepEqual(changed.map(cell => [cell.props.ariaLabel, cell.props.value]), [["Bright Tone values 0", "91"]]);
    assert.deepEqual(afterExternal.map(cell => [cell.type, cell.key]), beforeExternal.map(cell => [cell.type, cell.key]));
    const updated = target(view.page); input = leaf.render(updated.type, updated.props);
    assert.equal(input.props.children.props.value, "91");
    assert.ok(input.props.children.props.style.boxShadow, "the existing editor's focused state survives the value replacement");
    const compareCell = nodes(view.table, node => node.type?.name === "ParameterCell")[0];
    assert.equal(compareCell.props.value, "21250818"); assert.equal(compareCell.props.editable, true);
    assert.equal(view.source.dirty, false); assert.equal(nodes(view.page, node => node.props?.role === "alert").length, 0);
  } finally { h.dispose(); }
});
