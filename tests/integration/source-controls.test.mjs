import assert from "node:assert/strict";
import test from "node:test";
import { loadUiDeclarations } from "../helpers/load-ui-declarations.mjs";
import { loadSourceInputRuntime } from "../helpers/source-input-runtime.mjs";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
const para = await loadPureTsModule(new URL("../../src/views/mtk/isp6s/ImagePane/paraCheckSource.ts", import.meta.url));
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function mounted(name, file = "ChartMapMode") {
  const slots = [], effects = [];
  let index = 0, dirty = false, lastTree;
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = initial;
      return [slots[at], value => { slots[at] = typeof value === "function" ? value(slots[at]) : value; dirty = true; }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++; const previous = slots[at];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) slots[at] = { deps, value: fn() };
      return slots[at].value;
    },
    useEffect(fn, deps) { const at = index++; const previous = effects[at];
      if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
        previous?.cleanup?.(); effects[at] = { deps, pending: fn };
      }
    },
  };
  const runtime = loadSourceInputRuntime(react);
  const component = loadUiDeclarations(`../../src/views/mtk/isp6s/ImagePane/${file}.tsx`, [name], {
    ...react, ...loadUiDeclarations("../../src/views/mtk/isp6s/ImagePane/chartSourceFields.ts", ["isSourceNumberText"], {}),
    useLayoutEffect: react.useEffect, useSourceInputBuffer: runtime.useSourceInputBuffer,
    Button: "button", HoverTooltip: "span", ChevronDown24Regular: "i", ChevronUp24Regular: "i", Copy24Regular: "i",
    // Presentation only. Validation, control events, state machine and ACK are real.
    mtwvHeatmapCellStyle: () => ({}), mtwvHeatmapInputStyle: () => ({}),
    fieldChangeColor: () => undefined, lceGridColor: "gray", isParaCheckNumber: para.isParaCheckNumber,
  })[name];
  const findInput = node => {
    if (!node || typeof node !== "object") return;
    if (node.type === "input" || node.type === "textarea") return node.props;
    for (const child of [node.props?.children].flat(Infinity)) { const found = findInput(child); if (found) return found; }
  };
  const findContext = node => {
    if (!node || typeof node !== "object") return;
    if (node.props?.onContextMenu) return node.props.onContextMenu;
    for (const child of [node.props?.children].flat(Infinity)) { const found = findContext(child); if (found) return found; }
  };
  return { ...runtime, context: () => findContext(lastTree),
    render(props) {
      for (let turn = 0; turn < 10; turn++) {
        dirty = false; index = 0; const tree = component(props);
        effects.forEach(effect => { if (effect.pending) { const fn = effect.pending; delete effect.pending; effect.cleanup = fn(); } });
        if (!dirty) { lastTree = tree; return findInput(tree); }
      }
      throw Error("control did not settle");
    },
    unmount() { effects.forEach(effect => effect.cleanup?.()); },
  };
}
const cases = [
  ["MtwvHeatmapCell", "ChartMapMode"], ["EditableNumberTableCell", "chartNumberCell"],
  ["ParameterCell", "ParaCheckMode"], ["ToneNumberCell", "ToneChartMapMode"],
];
function propsFor(name, onCommit, value = "1") {
  const common = { value, editable: true, intensity: 0, ariaLabel: "fixture", onCommit,
    frameStyle: () => ({}), inputStyle: () => ({}), label: "fixture", imageValue: "1", sourceName: "AE",
    onSourceJump() {}, onPendingEdit() {} };
  return name === "ToneNumberCell" ? { ...common, field: { value, path: ".0", line: 1 }, tableId: "target", controls: {
    sourceDraftText: "fixture", sourceInitialText: "fixture", lineFields: [], onCommit: (_, value) => onCommit(value),
  } } : common;
}
const key = (input, name) => input.onKeyDown({ key: name, nativeEvent: { isComposing: false }, preventDefault() {}, currentTarget: { blur: () => input.onBlur() } });

test("SourceCodeView compositionEnd keeps rejected text and clears only an accepted transaction", async () => {
  const ui = mounted("SourceCodeView", "../SourceCodeView");
  let revision = 0, accepted = "initial", calls = 0;
  const props = () => {
    const sourceRevision = revision;
    return { sourceFields: [], draft: { text: accepted, filePath: "TEMP/source.cpp", version: revision, loadVersion: 1 },
      onTextChange(value) { calls++; if (sourceRevision !== revision) return false; accepted = value; revision++; return true; } };
  };
  try {
    let projection = props(), input = ui.render(projection);
    input.onCompositionStart(); input.onChange({ target: { value: "中文", selectionStart: 2 } });
    revision++; accepted = "peer"; projection = props(); input = ui.render(projection);
    input.onCompositionEnd({ currentTarget: { value: "中文" } }); await tick();
    assert.equal(accepted, "peer"); assert.equal(ui.render(projection).value, "中文");
    await assert.rejects(ui.input.flushSourceInputs());
    assert.ok(calls >= 1);
  } finally { ui.unmount(); }
  const clean = mounted("SourceCodeView", "../SourceCodeView");
  try {
    const projection = props(); let input = clean.render(projection);
    input.onCompositionStart(); input.onChange({ target: { value: "accepted 中文", selectionStart: 2 } });
    input = clean.render(projection); input.onCompositionEnd({ currentTarget: { value: "accepted 中文" } }); await tick();
    assert.equal(accepted, "accepted 中文"); assert.equal(clean.render(props()).value, accepted);
    clean.input.assertSourceInputsSettled();
  } finally { clean.unmount(); }
});

for (const [name, file] of cases) {
  test(`${name}: real hook/state machine shares Enter-blur ACK and rejects stale source without losing input`, async () => {
    const ui = mounted(name, file); let accepted = "1", revision = 0, commits = 0;
    const binding = () => { const sourceRevision = revision; return value => {
      commits++; if (sourceRevision !== revision) return false;
      accepted = value; revision++; return true;
    }; };
    let props = propsFor(name, binding());
    try {
      let input = ui.render(props); input.onFocus({ currentTarget: { select() {} } });
      input.onChange({ target: { value: "2" } }); input = ui.render(props);
      key(input, "Enter"); input.onBlur(); await tick();
      assert.equal(commits, 1); assert.equal(accepted, "2");
      props = propsFor(name, binding(), "2"); input = ui.render(props);
      input.onChange({ target: { value: "3" } }); ui.render(props);
      // Another source transaction lands while the local input remains unaccepted.
      revision++; accepted = "4"; props = propsFor(name, binding(), "4"); input = ui.render(props);
      assert.equal(input.value, "3");
      await assert.rejects(ui.input.flushSourceInputs(), error => error.code === "invalid_input");
      assert.equal(accepted, "4"); assert.equal(ui.render(props).value, "3");
      key(ui.render(props), "Escape"); await tick();
      assert.equal(ui.render(props).value, "4"); ui.input.assertSourceInputsSettled();
      // An untouched control must follow later prop updates (Mtwv previous-value guard).
      assert.equal(ui.render(propsFor(name, binding(), "5")).value, "5");
    } finally { ui.unmount(); }
    assert.equal(ui.input.sourceInputBufferCount(), 0);
  });
  test(`${name}: right-click cannot authorize retained input through a new source callback`, async () => {
    const ui = mounted(name, file); let accepted = "1", revision = 0, calls = 0, jumps = 0;
    const binding = () => { const sourceRevision = revision; return value => {
      calls++; if (sourceRevision !== revision) return false;
      accepted = value; revision++; return true;
    }; };
    const props = () => {
      const p = { ...propsFor(name, binding(), accepted), commitBeforeSourceJump: true, onSourceJump: () => { jumps++; } };
      if (p.controls) p.controls.onCellJump = () => { jumps++; };
      return p;
    };
    try {
      let projection = props(), input = ui.render(projection);
      input.onChange({ target: { value: "3" } }); ui.render(projection);
      revision++; accepted = "4"; projection = props(); input = ui.render(projection);
      assert.equal(input.value, "3");
      ui.context()({ preventDefault() {}, stopPropagation() {} }); await tick();
      assert.equal(accepted, "4"); assert.equal(jumps, 0); assert.equal(calls, 1);
      assert.equal(ui.render(projection).value, "3");
      await assert.rejects(ui.input.flushSourceInputs(), error => error.code === "invalid_input");
      key(ui.render(projection), "Escape"); await tick();
      assert.equal(ui.render(projection).value, "4");
      ui.context()({ preventDefault() {}, stopPropagation() {} }); await tick(); assert.equal(jumps, 1);
    } finally { ui.unmount(); }
  });
  test(`${name}: clean right-click action is cancelled by unmount or projection/callback replacement`, async () => {
    for (const invalidation of ["unmount", "value", "callback"]) {
      const ui = mounted(name, file); let oldJumps = 0, newJumps = 0, previews = 0, commits = 0;
      const commit = () => { commits++; return true; };
      const makeProps = (value, jump) => {
        const p = { ...propsFor(name, commit, value), onSourceJump: jump, commitBeforeSourceJump: true };
        if (p.controls) { p.controls.onCellJump = jump; p.controls.onPreview = () => { previews++; }; }
        return p;
      };
      const old = makeProps("1", () => { oldJumps++; });
      try {
        ui.render(old); ui.context()({ preventDefault() {}, stopPropagation() {} });
        assert.equal(oldJumps, 0);
        if (invalidation === "unmount") ui.unmount();
        else ui.render(makeProps(invalidation === "value" ? "4" : "1", () => { newJumps++; }));
        await tick();
        assert.equal(oldJumps, 0); assert.equal(newJumps, 0); assert.equal(previews, 0); assert.equal(commits, 0);
      } finally { ui.unmount(); }
    }
    const ui = mounted(name, file); let jumps = 0, commits = 0;
    const props = { ...propsFor(name, () => { commits++; return true; }), onSourceJump: () => { jumps++; } };
    if (props.controls) props.controls.onCellJump = () => { jumps++; };
    try {
      ui.render(props); ui.context()({ preventDefault() {}, stopPropagation() {} });
      ui.context()({ preventDefault() {}, stopPropagation() {} }); await tick();
      assert.equal(jumps, 2); assert.equal(commits, 0, "two clean actions do not invent an edit ACK");
    } finally { ui.unmount(); }
  });
  test(`${name}: composition blocks a barrier and Enter; explicit acceptance follows composition end`, async () => {
    const ui = mounted(name, file); let accepted = "1", calls = 0;
    const props = propsFor(name, value => { calls++; accepted = value; return true; });
    try {
      let input = ui.render(props); input.onCompositionStart(); input.onChange({ target: { value: "22" } });
      input = ui.render(props); key(input, "Enter");
      await assert.rejects(ui.input.flushSourceInputs(), error => error.code === "composition");
      assert.equal(calls, 0); assert.equal(input.value, "22");
      input.onCompositionEnd(); await ui.input.flushSourceInputs();
      assert.equal(accepted, "22"); assert.equal(calls, 1);
    } finally { ui.unmount(); }
  });
}
