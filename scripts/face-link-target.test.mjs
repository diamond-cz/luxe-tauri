import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { loadSourceInputRuntime } from '../tests/helpers/source-input-runtime.mjs';
import { sourceTransitionRuntime } from '../tests/helpers/source-transition-runtime.mjs';
import { loadPureTsModule } from '../tests/helpers/load-pure-ts.mjs';

const sourcePatches = await loadPureTsModule(new URL('../src/features/source/sourcePatches.ts', import.meta.url));
const aeCalculations = await loadPureTsModule(new URL('../src/features/mtk/isp6s/ae/targetCalculations.ts', import.meta.url));

const chartPath = '../src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx';
const tablePath = '../src/views/mtk/isp6s/TablePane/FaceTable.tsx';
// Legacy declaration tests now follow the real extracted UI/source modules.
// New A3 tests load complete modules and exercise the actual View/controller chain.
const chartModules = [
  '../src/views/mtk/isp6s/ImagePane/NsProbabilityCard.tsx',
  '../src/views/mtk/isp6s/ImagePane/chart/ProbabilityCurveChart.tsx',
  '../src/views/mtk/isp6s/ImagePane/chart/ProbabilityTableCells.tsx',
  '../src/views/mtk/isp6s/ImagePane/chart/SourceTableSaveButton.tsx',
  '../src/views/mtk/isp6s/ImagePane/chart/styles.ts',
  '../src/views/mtk/isp6s/ImagePane/chart/faceBvDrLayoutStyles.ts',
  '../src/views/mtk/isp6s/ImagePane/useNsProbabilityController.ts',
  '../src/views/mtk/isp6s/ImagePane/nsProbabilitySource.ts',
  '../src/views/mtk/isp6s/ImagePane/chartSourceFields.ts',
  '../src/views/mtk/isp6s/ImagePane/chartNumberCell.tsx',
  '../src/features/mtk/isp6s/ae/nsProbabilityProjection.ts', chartPath,
];
const chartDeclarations = () => chartModules.map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');

test('Face bottom grids mark final edges in both editable and heatmap cells', () => {
  const text = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const source = ts.createSourceFile(chartPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const component = name => source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(source);
  for (const name of ['FaceProbTableCard', 'FaceFdszTableCard', 'FaceFddrTableCard']) {
    const view = component(name);
    assert.match(view, /rowIndex === rows\.length - 1/);
    assert.match(view, /columnIndex === columnCount - 1/);
  }
  const cell = component('FaceProbEditableCell');
  assert.match(cell, /<div\s+className=\{className\}/);
  assert.match(cell, /<EditableNumberTableCell\s+className=\{className\}/);
  const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');
  assert.match(css, /\.face-bottom-table-frame > \.face-grid-last-row\s*\{\s*border-bottom:\s*0\s*!important/);
  assert.match(css, /\.face-bottom-table-frame > \.face-grid-last-column\s*\{\s*border-right:\s*0\s*!important/);
});

test('Face bottom tables use the outer card theme frame', () => {
  const text = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const source = ts.createSourceFile(chartPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const component = name => source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(source);
  assert.match(component('FaceFdszTableCard'), /face-bottom-table-frame.*faceProbTableStyle\(columnCount, false, true\)/);
  assert.match(component('FaceProbTableCard'), /face-bottom-table-frame.*faceProbTableStyle\(columnCount, true, true\)/);
  assert.match(component('FaceFddrTableCard'), /embedded \? "face-bottom-table-frame" : undefined/);
  const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8');
  const rule = css.match(/\.face-rounded-card:has\(\.face-bottom-table-frame\)\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /var\(--normal-sheet-line\)/);
  assert.doesNotMatch(css, /\.face-bottom-table-frame::after/);
});

test('embedded FDDR table leaves the outside frame to its card', () => {
  const text = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const source = ts.createSourceFile(chartPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const style = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'faceProbTableStyle');
  const card = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'FaceFddrTableCard');
  const js = ts.transpileModule(`${style.getText(source)}\nreturn faceProbTableStyle;`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const getStyle = new Function('HS_WEIGHT_FRAME_BORDER', js)('theme-frame');
  assert.equal(getStyle(5).borderRadius, 0);
  assert.equal(getStyle(5).border, 'theme-frame');
  assert.equal(getStyle(5, false, true).borderRadius, 0);
  assert.equal(getStyle(5, false, true).border, 0);
  assert.equal(getStyle(5, false, true).borderTop, 'theme-frame');
  assert.match(card.getText(source), /faceProbTableStyle\(columnCount, false, embedded\)/);
});

test('HS and NS live calculations belong to the committed EXIF snapshot, not just the parameter file', () => {
  const text = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const source = ts.createSourceFile(chartPath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const view = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'ChartMapMode');
  const declarations = new Map();
  for (const statement of view.body.statements) if (ts.isVariableStatement(statement)) {
    for (const declaration of statement.declarationList.declarations) if (ts.isIdentifier(declaration.name)) {
      declarations.set(declaration.name.text, declaration.getText(source));
    }
  }
  const a = { BV: '100' }, b = { BV: '200' };
  const sourceIdentity = 'AE.cpp:HS';
  const selectedNames = ['nsProbability', 'hsTargetAreaThdValues', 'hsTargetWeightWetValues'];
  const globals = {
    sourceIdentity, tomlData: b,
    liveNsProbability: { identity: sourceIdentity, imageData: a, value: 12 }, baseNsProbability: 34,
    liveHsAreaThdValues: { identity: sourceIdentity, imageData: a, values: { BT: 10 } }, baseHsAreaThdValues: { BT: 20 },
    liveHsWeightWetValues: { identity: sourceIdentity, imageData: a, values: { bright: 100 } }, baseHsWeightWetValues: { bright: 200 },
    useMemo: fn => fn(), mergeLiveHsValues: (base, live) => ({ ...base, ...live }),
  };
  const { outputText } = ts.transpileModule(selectedNames.map(name => `const ${declarations.get(name)};`).join('\n')
    + `\nreturn { ${selectedNames.join(', ')} };`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
  const evaluate = values => new Function(...Object.keys(values), outputText)(...Object.values(values));
  assert.deepEqual(evaluate(globals), {
    nsProbability: 34, hsTargetAreaThdValues: { BT: 20 }, hsTargetWeightWetValues: { bright: 200 },
  });
  assert.deepEqual(evaluate({ ...globals, tomlData: a }), {
    nsProbability: 12, hsTargetAreaThdValues: { BT: 10 }, hsTargetWeightWetValues: { bright: 100 },
  });

  const initial = { identity: sourceIdentity, imageData: a, values: { BT: 10, MT: 15 } };
  let current = initial;
  const callbackGlobals = { sourceIdentity, tomlData: b, useCallback: fn => fn,
    setLiveHsAreaThdValues: update => { current = update(current); } };
  const callbackCode = ts.transpileModule(`const ${declarations.get('updateLiveHsAreaThdValue')}; return updateLiveHsAreaThdValue;`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const update = new Function(...Object.keys(callbackGlobals), callbackCode)(...Object.values(callbackGlobals));
  update('BT', 10);
  assert.equal(current.imageData, b);
  assert.deepEqual(current.values, { BT: 10 }, 'previous image MT cannot leak into a new snapshot');
  const committed = current;
  update('BT', 10);
  assert.equal(current, committed, 'identical report does not trigger another update');
});

// Execute the real calculation functions and their declaration dependencies,
// without mounting unrelated charts or importing the Tauri window runtime.
function loadSelected(relative, names, globals = {}) {
  // UI tests still select component declarations. Moved calculations are loaded
  // as a complete real module, not re-extracted or duplicated in this harness.
  if (relative === chartPath) globals = { ...aeCalculations, ...globals };
  const url = new URL(relative, import.meta.url);
  const source = ts.createSourceFile(relative, relative === chartPath ? chartDeclarations() : readFileSync(url, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = new Map();
  for (const statement of source.statements) {
    if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name) {
      declarations.set(statement.name.text, statement);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) declarations.set(declaration.name.text, statement);
      }
    }
  }
  const selected = new Set();
  const include = name => {
    const statement = declarations.get(name);
    if (!statement || selected.has(statement) || Object.hasOwn(globals, name)) return;
    selected.add(statement);
    const visit = node => {
      if (ts.isIdentifier(node)) include(node.text);
      ts.forEachChild(node, visit);
    };
    visit(statement);
  };
  names.forEach(name => {
    assert.ok(declarations.has(name) || Object.hasOwn(globals, name), name);
    include(name);
  });
  const code = source.statements.filter(statement => selected.has(statement)).map(statement => statement.getText(source)).join('\n')
    + `\nmodule.exports = { ${names.join(', ')} };`;
  const { outputText } = ts.transpileModule(code, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', ...Object.keys(globals), outputText)(
    createRequire(url), module, module.exports, ...Object.values(globals),
  );
  return module.exports;
}

// Execute the real count-cell events without mounting canvas/scatter observers.
function heatmapCellEvents(functionName, globals, relative = chartPath) {
  const parsed = ts.createSourceFile(relative, readFileSync(new URL(relative, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declaration = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === functionName);
  assert.ok(declaration, functionName);
  let attributes;
  const visit = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const props = node.attributes.properties.filter(ts.isJsxAttribute);
      const click = props.find(prop => prop.name.getText(parsed) === 'onClick');
      if (click && /onSelectHeatmapImages|onHitImages/.test(click.getText(parsed))
        && props.some(prop => prop.name.getText(parsed) === 'onContextMenu')) attributes = props;
    }
    ts.forEachChild(node, visit);
  };
  visit(declaration);
  assert.ok(attributes, `${functionName}: count-cell left click`);
  const events = ['onClick', 'onContextMenu'].map(name => {
    const prop = attributes.find(prop => prop.name.getText(parsed) === name);
    return `${name}: ${prop.initializer.expression.getText(parsed)}`;
  });
  const { outputText } = ts.transpileModule(`module.exports = { ${events.join(', ')} };`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new Function('module', ...Object.keys(globals), outputText)(module, ...Object.values(globals));
  return module.exports;
}

test('count-mode heatmap cells select hits on left click and reserve right click for parameter navigation', () => {
  const tableSource = { rowHeaders: [0, 10], columnHeaders: [0, 10] };
  const points = [{ path: 'a.toml', bv: 0, dr: 0, axis: 0 }, { path: 'b.toml', bv: 5, dr: 5, axis: 5 },
    { path: 'a.toml', bv: 0, dr: 0, axis: 0 }, { path: 'other.toml', bv: 10, dr: 10, axis: 10 }];
  const helpers = loadSelected(chartPath, ['faceBvDrHitPaths', 'hsAreaHitPaths']);
  for (const name of ['FaceProbEditableCell', 'FaceBvDrTableCard', 'HsAreaGrid', 'ThresholdEditableCell', 'ToneNumberCell']) {
    for (const blocked of ['', 'loading', 'failed']) {
      const selected = [], jumps = [];
      const globals = {
        ...helpers, source: tableSource, eligibleHeatmapPoints: points, heatmapPoints: points,
        rowIndex: 0, columnIndex: 0, field: { value: '123' }, value: '123', target: { kind: 'value', rowIndex: 0, columnIndex: 0 },
        showHitCounts: true, heatmapLoading: blocked === 'loading', heatmapFailed: blocked === 'failed',
        onSelectHeatmapImages: paths => selected.push(paths ?? ['a.toml', 'b.toml']),
        onSourceJump: (...args) => jumps.push(args), jumpToCellSource: (...args) => jumps.push(args), onCellSourceJump: (...args) => jumps.push(args),
        onHitImages: () => selected.push(['a.toml', 'b.toml']), tableId: 'target',
        controls: { heatmapLoading: blocked === 'loading', heatmapFailed: blocked === 'failed', onCellJump: (...args) => jumps.push(args) },
      };
      const relative = name === 'ToneNumberCell' ? '../src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx' : chartPath;
      const events = heatmapCellEvents(name, globals, relative);
      let stopped = 0, prevented = 0;
      const event = { stopPropagation: () => stopped++, preventDefault: () => prevented++ };
      events.onClick(event);
      assert.deepEqual(selected, blocked ? [] : [['a.toml', 'b.toml']], `${name}/${blocked}: all unique hits`);
      assert.equal(jumps.length, 0, 'left click never jumps');
      events.onContextMenu(event);
      assert.equal(jumps.length, 1, `${name}: right click still navigates`);
      assert.equal(selected.length, blocked ? 0 : 1, 'right click cannot also change image selection');
      assert.equal(stopped, 2);
      assert.equal(prevented, 1);
    }
  }
});

test('threshold parameter mode and an unbound count cell cannot accidentally select images', () => {
  let selections = 0;
  const props = { showHitCounts: false, heatmapLoading: false, heatmapFailed: false, value: '123',
    onSelectHeatmapImages: () => selections++, onSourceJump: undefined };
  const events = heatmapCellEvents('ThresholdEditableCell', props);
  const event = { stopPropagation() {}, preventDefault() {} };
  events.onClick(event);
  events.onContextMenu(event);
  assert.equal(selections, 0);
  const unbound = heatmapCellEvents('FaceProbEditableCell', { ...props, onSelectHeatmapImages: undefined });
  assert.doesNotThrow(() => unbound.onClick(event));
  assert.doesNotThrow(() => unbound.onContextMenu(event));
});

test('left-click heatmap hits reach the workspace multi-selection and focus only the first matching image', () => {
  const relative = '../src/views/mtk/isp6s/Isp6sAeVisual.tsx';
  const parsed = ts.createSourceFile(relative, readFileSync(new URL(relative, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'onSelectHeatmapImages') declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(declaration);
  const { outputText } = ts.transpileModule(`const ${declaration.getText(parsed)}; module.exports = onSelectHeatmapImages;`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const entries = ['a.toml', 'b.toml', 'other.toml'].map(toml_path => ({ toml_path }));
  const states = [], picks = [];
  const globals = { heatmapSelection: { entries, paths: ['other.toml'] }, imageDir: { entries },
    setHeatmapSelection: state => states.push(state), onPickImage: (...args) => picks.push(args) };
  const module = { exports: {} };
  new Function('module', ...Object.keys(globals), outputText)(module, ...Object.values(globals));
  const cell = heatmapCellEvents('FaceBvDrTableCard', {
    ...loadSelected(chartPath, ['faceBvDrHitPaths']), source: { rowHeaders: [0, 10], columnHeaders: [0, 10] },
    eligibleHeatmapPoints: [{ path: 'a.toml', bv: 0, dr: 0 }, { path: 'b.toml', bv: 5, dr: 5 }, { path: 'other.toml', bv: 10, dr: 10 }],
    rowIndex: 0, columnIndex: 0, heatmapLoading: false, heatmapFailed: false, onSelectHeatmapImages: module.exports,
  });
  cell.onClick({ stopPropagation() {} });
  assert.deepEqual(states[0], { entries, paths: ['a.toml', 'b.toml'] });
  assert.deepEqual(picks, [[0, { preserveHeatmapSelection: true }]]);
  module.exports([]);
  assert.deepEqual(states[1].paths, [], 'zero hits clears selection without picking an unrelated image');
  assert.equal(picks.length, 1);
});

const presentation = loadSelected('../src/views/mtk/isp6s/TablePane/tableCellPresentation.ts', ['formatSubstitutedValue']);
const table = loadSelected(tablePath, ['evaluateFaceTable', 'withLookupAliases'], presentation);

// This resource has only quoted scalar strings and [FBT]/[FLT] sections. Read
// those actual expressions rather than keeping a second formula in this test.
function faceSchema() {
  const schema = { top_kv: {}, FBT: {}, FLT: {} };
  let section = schema.top_kv;
  for (const raw of readFileSync(new URL('../src-tauri/resources/face_table.toml', import.meta.url), 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[(FBT|FLT)\]$/);
    if (header) { section = schema[header[1]]; continue; }
    const field = line.match(/^("(?:[^"\\]|\\.)*"|\w+)\s*=\s*("(?:[^"\\]|\\.)*")\s*$/);
    assert.ok(field, `unexpected resource syntax: ${line}`);
    section[field[1].startsWith('"') ? JSON.parse(field[1]) : field[1]] = JSON.parse(field[2]);
  }
  return schema;
}
const schema = faceSchema();
const qualified = (scope, name) => `${scope}\0${name}`;
function detailData(overrides = {}) {
  return {
    AE_TAG_AE_TARGET: '1024', AE_TAG_FACE_LOW_BOUND: '200', AE_TAG_FACE_HIGH_BOUND: '600',
    [schema.FLT.CWV]: '400', AE_TAG_FLT_FDY: '1024', AE_TAG_FBT_FDY: '1024',
    AE_TAG_FLT_FDTH: '1024', AE_TAG_FLT_OETH: '1024', AE_TAG_FLT_OE_SYS: '1024', AE_TAG_FLT_FDMINTH: '0',
    AE_TAG_FBT_FDTH: '1024', AE_TAG_FBT_OETH: '1024', AE_TAG_FBT_OE_SYS: '1024', AE_TAG_FBT_FDMINTH: '0',
    AE_TAG_FBT_FDDR_RA: '1024', AE_TAG_FLT_FDSZ_RA: '1024', AE_TAG_FACE_PROB: '512',
    [schema.FLT.NormalTarget]: '100', ...overrides,
  };
}
function detail(overrides) {
  return table.evaluateFaceTable(schema, table.withLookupAliases(detailData(overrides)));
}

for (const [raw, expected] of [[100, 200], [400, 400], [900, 600], [200, 200], [600, 600]]) {
  test(`Face detail clamps ${raw} to ${expected} using the displayed CWR range`, () => {
    const result = detail({ [schema.FLT.CWV]: String(raw) });
    assert.equal(result.display.get(qualified('FLT', 'Link_FACE_CWR')), expected.toFixed(1));
    assert.equal(result.display.get(qualified('TOP', 'Cal_FLT')), expected.toFixed(1));
    assert.match(result.substitutions.get(qualified('FLT', 'Link_FACE_CWR')), /limit\(.*200\.00.*600\.00\)/);
  });
}

test('Face detail clamps after mixing and propagates the limited result into Cal_Gain', () => {
  const result = detail({ [schema.FLT.CWV]: '1000', AE_TAG_FLT_FDSZ_RA: '512' });
  assert.equal(result.display.get(qualified('FLT', 'Link_FACE_CWR')), '550.0', 'do not clamp FLT target before weighting');
  assert.equal(result.display.get(qualified('FBT', 'BackTarget')), '550.0', 'FBT remains unbounded');
  const capped = detail({ [schema.FLT.CWV]: '2000' });
  assert.equal(capped.display.get(qualified('TOP', 'Cal_Gain')), (600 / 1050).toFixed(2));
});

test('Face detail keeps full boundary precision and handles equal/reversed/zero bounds', () => {
  const precise = detail({ AE_TAG_AE_TARGET: '752', AE_TAG_FACE_LOW_BOUND: '90', AE_TAG_FACE_HIGH_BOUND: '91', [schema.FLT.CWV]: '1000' });
  assert.equal(precise.display.get(qualified('FLT', 'Link_FACE_CWR')), (752 * 91 / 1024).toFixed(1));
  assert.equal(detail({ AE_TAG_FACE_LOW_BOUND: '600', AE_TAG_FACE_HIGH_BOUND: '200', [schema.FLT.CWV]: '900' }).display.get(qualified('FLT', 'Link_FACE_CWR')), '600.0');
  assert.equal(detail({ AE_TAG_FACE_LOW_BOUND: '300', AE_TAG_FACE_HIGH_BOUND: '300' }).display.get(qualified('FLT', 'Link_FACE_CWR')), '300.0');
  assert.equal(detail({ AE_TAG_FACE_LOW_BOUND: '0', AE_TAG_FACE_HIGH_BOUND: '0' }).display.get(qualified('FLT', 'Link_FACE_CWR')), '0.0');
});

for (const key of ['AE_TAG_AE_TARGET', 'AE_TAG_FACE_LOW_BOUND', 'AE_TAG_FACE_HIGH_BOUND']) {
  test(`missing ${key} does not expose an unbounded Face detail result`, () => {
    const result = detail({ [key]: '-' });
    assert.equal(result.display.get(qualified('FLT', 'Link_FACE_CWR')), '-');
    assert.equal(result.display.get(qualified('TOP', 'Cal_FLT')), '-');
    assert.equal(result.display.get(qualified('TOP', 'Cal_Gain')), '-');
    assert.equal(result.display.get(qualified('FBT', 'BackTarget')), '250.0');
  });
}

const requests = [];
const field = (path, value, index = 0) => ({ path, value: String(value), index, line: index + 1 });
const chart = loadSelected(chartPath, [
  'calculateFaceTargetMetrics', 'loadFaceCwrBounds', 'previewFaceCwrBoundsFromDraft',
  'loadFaceFbtSource', 'loadFaceLinkTargetCalculator', 'FACE_NORMAL_TARGET_KEY', 'jumpToFaceCwrBoundSource',
], {
  cppGetFieldsAtPath: async (_filePath, path) => {
    requests.push(path);
    if (path === '[0][4][1].19') return [field(path, 300)];
    if (path === '[0][4][1].20') return [field(path, 500)];
    return [];
  },
});
const grid = value => ({ rowHeaders: [0], columnHeaders: [0], values: [[value]], fields: [], valueFields: [] });
const ratio = value => ({ rows: [{ values: ['0'] }, { values: [String(value)] }], fields: [] });
const source = {
  fdTh: grid(1024), nsFdTh: grid(1024), fdMinTh: grid(0), nsFdMinTh: grid(0), oeth: grid(1024), nsOeth: grid(1024),
  fddrRa: ratio(1024), fdszRa: ratio(512),
  faceProb: { rows: ['0', '512', '512', '1024', '1024'].map(value => ({ values: [value] })), fields: [] },
  faceStsSize: { x0: 0, x1: 1, fields: [] }, faceStsLoc: { x0: 0, x1: 1, fields: [] },
  cwrBounds: { low: 300, high: 500, fields: [] }, fields: [],
};
const inputs = {
  bv: 0, dr: 0, cwv: 1000, fdy: 1024, faceProb: 512, faceStsSize: 0, faceStsLoc: 0,
  nsProb: 0, exifNormalTarget: 100, parameterNormalTarget: 100, aeTarget: 1024, oeSys: 1024, fddr: 0, fdsz: 0,
  exifFdszRa: 512, useParameterFdszRaForExif: false, exifThreshold: 1024, fltMode: true,
  exifCwrLowBound: 200, exifCwrHighBound: 600,
};

test('Face Link card computes independent EXIF/AE.cpp limits after weighting', () => {
  const metrics = chart.calculateFaceTargetMetrics(source, inputs);
  assert.equal(metrics.rawBackSceneTarget, 550);
  assert.equal(metrics.rawExifBackSceneTarget, 550);
  assert.equal(metrics.backSceneTarget, 500, 'AE.cpp .19/.20 limits');
  assert.equal(metrics.exifBackSceneTarget, 550, 'EXIF bounds, not AE.cpp bounds');
  assert.deepEqual([metrics.lowLimit, metrics.highLimit, metrics.exifLowLimit, metrics.exifHighLimit], [300, 500, 200, 600]);
  const tight = chart.calculateFaceTargetMetrics(source, { ...inputs, exifCwrLowBound: 700, exifCwrHighBound: 900 });
  assert.equal(tight.exifBackSceneTarget, 700);
  assert.equal(tight.backSceneTarget, 500);
});

test('Face Link limits use AE_TAG_AE_TARGET, not NormalTarget, and keep fractional precision', () => {
  const metrics = chart.calculateFaceTargetMetrics({ ...source, cwrBounds: { low: 90, high: 91 } }, { ...inputs, aeTarget: 752, exifNormalTarget: 521, parameterNormalTarget: 521 });
  assert.equal(metrics.lowLimit, 752 * 90 / 1024);
  assert.equal(metrics.highLimit, 752 * 91 / 1024);
  assert.equal(metrics.backSceneTarget, metrics.highLimit);
  assert.equal(metrics.exifBackSceneTarget, 752 * 600 / 1024);
});

test('Face Link does not substitute EXIF limits for missing parameter limits or vice versa', () => {
  const noSource = chart.calculateFaceTargetMetrics(null, inputs);
  assert.equal(noSource.exifBackSceneTarget, 550, 'EXIF path remains usable without AE.cpp');
  assert.ok(Number.isNaN(noSource.backSceneTarget));
  const noParameterBounds = chart.calculateFaceTargetMetrics({ ...source, cwrBounds: null }, inputs);
  assert.ok(Number.isNaN(noParameterBounds.backSceneTarget));
  assert.equal(noParameterBounds.exifBackSceneTarget, 550);
  const noExifBounds = chart.calculateFaceTargetMetrics(source, { ...inputs, exifCwrHighBound: NaN });
  assert.ok(Number.isNaN(noExifBounds.exifBackSceneTarget));
  assert.equal(noExifBounds.backSceneTarget, 500);
  const noAeTarget = chart.calculateFaceTargetMetrics(source, { ...inputs, aeTarget: NaN });
  assert.ok(Number.isNaN(noAeTarget.backSceneTarget));
  assert.ok(Number.isNaN(noAeTarget.exifBackSceneTarget));
});

test('Face Link normalizes reversed/equal limits, allows zero and preserves the FDSZ source switch', () => {
  const reversed = chart.calculateFaceTargetMetrics({ ...source, cwrBounds: { low: 500, high: 300 } }, inputs);
  assert.equal(reversed.backSceneTarget, 500);
  const zero = chart.calculateFaceTargetMetrics({ ...source, cwrBounds: { low: 0, high: 0 } }, inputs);
  assert.equal(zero.backSceneTarget, 0);
  const switched = chart.calculateFaceTargetMetrics(source, { ...inputs, exifFdszRa: 0, useParameterFdszRaForExif: true });
  assert.equal(switched.exifBackSceneTarget, 550);
  assert.equal(switched.backSceneTarget, 500);
});

test('Back Scene Target mode remains unchanged even without any new limit inputs', () => {
  const metrics = chart.calculateFaceTargetMetrics(source, { ...inputs, fltMode: false, aeTarget: NaN, exifCwrLowBound: NaN, exifCwrHighBound: NaN });
  assert.equal(metrics.backSceneTarget, 550);
  assert.equal(metrics.backSceneTarget, metrics.rawBackSceneTarget);
  assert.equal(metrics.exifBackSceneTarget, 550);
});

test('parameter source loads only scalar .19/.20 and includes their fields in the shared snapshot', async () => {
  requests.length = 0;
  const bounds = await chart.loadFaceCwrBounds('AE.cpp');
  assert.deepEqual(requests, ['[0][4][1].19', '[0][4][1].20']);
  assert.deepEqual([bounds.low, bounds.high], [300, 500]);
  requests.length = 0;
  const loaded = await chart.loadFaceFbtSource('AE.cpp', true);
  assert.deepEqual([loaded.cwrBounds.low, loaded.cwrBounds.high], [300, 500]);
  assert.ok(loaded.fields.some(item => item.path === '[0][4][1].19'));
  assert.ok(loaded.fields.some(item => item.path === '[0][4][1].20'));
  requests.length = 0;
  const fbt = await chart.loadFaceFbtSource('AE.cpp', false);
  assert.equal(fbt.cwrBounds, null);
  assert.ok(!requests.some(path => ['[0][4][1].19', '[0][4][1].20'].includes(path)));
});

test('directory calculator preserves EXIF clamping without a parameter file', async () => {
  const calculate = await chart.loadFaceLinkTargetCalculator(null);
  const data = detailData({ [schema.FLT.CWV]: '1000', AE_TAG_FLT_TARGET: '1024', AE_TAG_FLT_FDSZ_RA: '512' });
  Object.assign(data, {
    AE_TAG_MTV6_MAINT_TARGET: '100', AE_TAG_HSV6_MAINT_WET: '1024',
    AE_TAG_HSV6_HS_WET: '0', AE_TAG_NS_PROB: '0',
  });
  data[chart.FACE_NORMAL_TARGET_KEY] = '999'; // Must not bypass the Normal card's calculation.
  const result = calculate(data, 'AE_TAG_REALBVX1000');
  assert.equal(result.faceLink.exif, 550);
  data.AE_TAG_FACE_HIGH_BOUND = '400';
  assert.equal(calculate(data, 'AE_TAG_REALBVX1000').faceLink.exif, 400);
  assert.ok(Number.isNaN(result.faceLink.calculated));
});

test('parameter bound loaders do not guess nearby array fields when a scalar is missing', async () => {
  const { loadFaceCwrBounds } = loadSelected(chartPath, ['loadFaceCwrBounds'], {
    cppGetFieldsAtPath: async (_filePath, path) => path.endsWith('.19')
      ? [field('[0][4][1][19].0', 999)] : [field(path, 500)],
  });
  const bounds = await loadFaceCwrBounds('AE.cpp');
  assert.ok(Number.isNaN(bounds.low));
  assert.equal(bounds.high, 500);
  assert.deepEqual(bounds.fields.map(item => item.path), ['[0][4][1].20']);
});

test('parameter bound draft changes are projected without mutating the original source', () => {
  const low = field('[0][4][1].19', 300, 0), high = field('[0][4][1].20', 500, 1);
  const original = { ...source, cwrBounds: { low: 300, high: 500, fields: [low, high] }, fields: [low, high] };
  const preview = chart.previewFaceCwrBoundsFromDraft(original, '350,\n450,');
  assert.deepEqual([preview.cwrBounds.low, preview.cwrBounds.high], [350, 450]);
  assert.equal(original.cwrBounds.low, 300);
  assert.equal(chart.calculateFaceTargetMetrics(preview, inputs).backSceneTarget, 450);
  const sameLine = { ...original, cwrBounds: { ...original.cwrBounds,
    fields: [low, { ...high, line: 1 }],
  }, fields: [low, { ...high, line: 1 }] };
  const inline = chart.previewFaceCwrBoundsFromDraft(sameLine, '350, 450,');
  assert.deepEqual([inline.cwrBounds.low, inline.cwrBounds.high], [350, 450]);
});

const bundle = JSON.parse(readFileSync(new URL('../src-tauri/resources/translations/zh_CN.json', import.meta.url), 'utf8'));
const t = (key, args = {}) => (bundle[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => String(args[name] ?? ''));
const { FaceLinkFormula } = loadSelected('../src/views/mtk/isp6s/ImagePane/FaceLinkFormula.tsx', ['FaceLinkFormula'], {
  Link: 'Link', FormulaHeader: 'FormulaHeader', useTranslation: () => ({ t }),
});
function nodesOfType(node, type) {
  if (node == null || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => nodesOfType(child, type));
  return [...(node.type === type ? [node] : []), ...nodesOfType(node.props?.children, type)];
}
const visibleText = node => node == null || typeof node === 'boolean' ? '' : Array.isArray(node) ? node.map(visibleText).join('')
  : typeof node === 'object' ? visibleText(node.props?.children) : String(node);
const formulaCards = tree => nodesOfType(tree, 'FormulaHeader')[0].props.details.map(section => section.props.children[1]);

function chartFormulaProps(extra = {}, component = 'FaceLinkFormula') {
  // Evaluate the actual callsite props too, so row order and jump callbacks
  // cannot drift from FaceTabContent while the standalone summary still passes.
  const parsed = ts.createSourceFile(chartPath, readFileSync(new URL(chartPath, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let invocation;
  const visit = node => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(parsed) === component) invocation = node;
    ts.forEachChild(node, visit);
  };
  visit(parsed); assert.ok(invocation);
  const globals = {
    ...chart.calculateFaceTargetMetrics(source, inputs),
    ...loadSelected(chartPath, ['FACE_CWR_LOW_BOUND_KEY', 'FACE_CWR_HIGH_BOUND_KEY', 'FACE_CWR_LOW_BOUND_PATH', 'FACE_CWR_HIGH_BOUND_PATH', 'FACE_FLT_FDSZ_RA_KEY', 'FACE_FLT_FDSZ_SOURCE']),
    [component]: component, aeTarget: inputs.aeTarget,
    exifNormalTarget: inputs.exifNormalTarget, parameterNormalTarget: inputs.parameterNormalTarget,
    exifCwrLowBound: inputs.exifCwrLowBound, exifCwrHighBound: inputs.exifCwrHighBound,
    currentSource: source, useParameterFdszRaForExif: false, sourceDraftTextRef: { current: '' },
    lowBoundField: null, highBoundField: null, onSourceJump: undefined, ...chart, ...extra,
  };
  const { outputText } = ts.transpileModule(`module.exports = ${invocation.getText(parsed)};`, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const module = { exports: {} }, jsx = (type, props) => ({ type, props });
  new Function('require', 'module', 'exports', ...Object.keys(globals), outputText)(
    id => { assert.equal(id, 'react/jsx-runtime'); return { jsx, jsxs: jsx }; },
    module, module.exports, ...Object.values(globals),
  );
  return module.exports.props;
}

test('Face Link summary has two compact rows and moves full math into click-only source help', () => {
  const tree = FaceLinkFormula(chartFormulaProps());
  const rows = nodesOfType(tree, 'tr').slice(1);
  const hints = formulaCards(tree).map(visibleText);
  assert.equal(rows.length, 2);
  assert.equal(nodesOfType(tree, 'th').filter(node => node.props.scope === 'col').map(visibleText).join('|'),
    '来源|加权值|边界显示|限制范围|最终值');
  assert.match(visibleText(rows[0]), /EXIF550下限200上限600\[200, 600\]550范围内/);
  assert.match(visibleText(rows[1]), /参数计算550下限300上限500\[300, 500\]500已压至上限/);
  assert.doesNotMatch(visibleText(tree), /limit\(|AE_TAG_FACE_|1024/);
  assert.match(hints[0], /limit\(550\.0, 200\.0, 600\.0\) = 550\.0/);
  assert.match(hints[0], /low_bound200\.0EXIF · AE_TAG_FACE_LOW_BOUND/);
  assert.match(hints[0], /high_bound600\.0EXIF · AE_TAG_FACE_HIGH_BOUND/);
  assert.match(hints[1], /limit\(550\.0, 300\.0, 500\.0\) = 500\.0/);
  assert.match(hints[1], /low_bound300\.0AE.cpp · \[0\]\[4\]\[1\]\.19/);
  assert.match(hints[1], /high_bound500\.0AE.cpp · \[0\]\[4\]\[1\]\.20/);
  assert.ok(rows.every(row => row.props.tabIndex === undefined && !row.props.title));
  assert.equal(nodesOfType(tree, 'Tooltip').length, 0);
  assert.deepEqual(nodesOfType(tree, 'Link').map(link => visibleText(link)), ['300', '500']);
  assert.doesNotMatch(visibleText(tree), /\[0\]\[4\]\[1\]\.19|\[0\]\[4\]\[1\]\.20/);
});

test('boundary column displays independent EXIF and parameter coefficients instead of paths or scaled limits', () => {
  const props = chartFormulaProps();
  props.exif = { ...props.exif, lowBound: 90, highBound: 9000, lowLimit: 66.09375, highLimit: 6609.375 };
  props.parameter = { ...props.parameter, lowBound: 100, highBound: 8000 };
  const tree = FaceLinkFormula(props);
  const groups = nodesOfType(tree, 'div').filter(node => node.props.role === 'group');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].props['aria-label'], 'EXIF 边界：');
  assert.equal(groups[1].props['aria-label'], '参数边界：');
  assert.match(visibleText(groups[0]), /下限90上限9000/);
  assert.match(visibleText(groups[1]), /下限100上限8000/);
  const table = nodesOfType(tree, 'table')[0];
  const rows = nodesOfType(table, 'tr').slice(1);
  assert.deepEqual(nodesOfType(rows[0], 'td').map(visibleText), ['550', '下限90上限9000', '[66, 6609]', '550范围内']);
  assert.deepEqual(nodesOfType(rows[1], 'td').map(visibleText), ['550', '下限100上限8000', '[300, 500]', '500已压至上限']);
  assert.equal(nodesOfType(tree, 'table').length, 1);
  assert.equal(nodesOfType(table, 'div').filter(node => node.props.role === 'group').length, 2, 'both groups are inside the table');
  assert.equal(nodesOfType(groups[0], 'Link').length, 0, 'EXIF coefficients are read-only, not AE.cpp jump controls');
  const exifHint = visibleText(formulaCards(tree)[0]);
  assert.match(exifHint, /low_bound90\.0EXIF · AE_TAG_FACE_LOW_BOUND/);
  assert.match(exifHint, /high_bound9000\.0EXIF · AE_TAG_FACE_HIGH_BOUND/);
  assert.deepEqual(nodesOfType(groups[1], 'Link').map(node => visibleText(node)), ['100', '8000']);
  assert.match(nodesOfType(groups[1], 'Link')[0].props['aria-label'], /\[0\]\[4\]\[1\]\.19/);
  assert.match(nodesOfType(groups[1], 'Link')[1].props['aria-label'], /\[0\]\[4\]\[1\]\.20/);
});

test('zero remains a clickable coefficient while missing parameter values stay disabled and independent of EXIF', () => {
  const low = field('[0][4][1].19', 0, 0), high = field('[0][4][1].20', 500, 1);
  const currentSource = { ...source, fields: [low, high], cwrBounds: { low: 0, high: NaN, fields: [low, high] } };
  const calls = [];
  const tree = FaceLinkFormula(chartFormulaProps({ currentSource, lowBoundField: low, highBoundField: high,
    onSourceJump: (...args) => calls.push(args) }));
  const links = nodesOfType(tree, 'Link');
  assert.equal(visibleText(links[0]), '0'); assert.equal(links[0].props.disabled, false);
  links[0].props.onClick(); assert.equal(calls[0][1].paths[0], low.path);
  assert.equal(visibleText(links[1]), '-'); assert.equal(links[1].props.disabled, true);
  assert.equal(links[1].props.onClick, undefined);
  const exifGroup = nodesOfType(tree, 'div').find(node => node.props.role === 'group');
  assert.match(visibleText(exifGroup), /下限200上限600/);
});

test('integer summary and one-decimal hints preserve internal precision and missing-data status', () => {
  const props = chartFormulaProps();
  props.exif = { ...props.exif, rawTarget: 1886.049, lowLimit: 66.09375, highLimit: 6609.375, result: 1886.049 };
  props.parameter = { ...props.parameter, lowLimit: 500, highLimit: 300, result: 500 };
  const tree = FaceLinkFormula(props);
  const rows = nodesOfType(tree, 'tr').slice(1);
  const hint = visibleText(formulaCards(tree)[0]);
  assert.match(hint, /limit\(1886\.0, 66\.1, 6609\.4\) = 1886\.0/);
  assert.ok(visibleText(rows[0]).includes('[66, 6609]1886'));
  assert.doesNotMatch(hint, /1886\.049|66\.09375|6609\.375/);
  assert.equal(props.exif.rawTarget, 1886.049, 'formatting cannot change calculator inputs');
  assert.equal(props.exif.lowLimit, 66.09375);
  assert.ok(visibleText(rows[1]).includes('[300, 500]'));
  props.parameter = { ...props.parameter, result: NaN, highLimit: NaN };
  const missing = nodesOfType(FaceLinkFormula(props), 'tr').at(-1);
  assert.match(visibleText(missing), /数据不全/);
  assert.equal(nodesOfType(missing, 'strong')[0].props.children, '-');
  props.parameter = { ...props.parameter, rawTarget: 100, lowLimit: 200, highLimit: 600, result: 200 };
  assert.match(visibleText(nodesOfType(FaceLinkFormula(props), 'tr').at(-1)), /已抬至下限/);
});

test('formula cards separate calculations from source columns without changing numeric precision', () => {
  const props = chartFormulaProps({ useParameterFdszRaForExif: true });
  props.exif = { ...props.exif, rawTarget: 1509.9675516224188, result: 1509.9675516224188, lowLimit: 66.09375, highLimit: 6609.375 };
  const tree = FaceLinkFormula(props), row = nodesOfType(tree, 'tr')[1];
  const help = nodesOfType(tree, 'FormulaHeader')[0];
  const card = formulaCards(tree)[0], hint = visibleText(card);
  const sections = nodesOfType(card, 'section');
  assert.equal(sections.length, 4);
  for (const [index, heading] of ['[1] 加权计算', '[2] 极值范围', '[3] 最终结果', '数值来源'].entries()) assert.ok(visibleText(sections[index]).startsWith(heading));
  assert.match(hint, /limit\(1510\.0, 66\.1, 6609\.4\) = 1510\.0/);
  const sourceRows = nodesOfType(nodesOfType(card, 'dl')[0], 'div');
  assert.equal(sourceRows.length, 5);
  assert.deepEqual(nodesOfType(sourceRows[1], 'dt').map(visibleText), ['FDSZ_RA']);
  assert.match(visibleText(sourceRows[1]), /FDSZ_RA512\.0AE.cpp · face_sz: \[0\]\[4\]\[1\]\[47\]/);
  assert.match(visibleText(sourceRows[0]), /AE_Target1024\.0EXIF · AE_TAG_AE_TARGET/);
  assert.doesNotMatch(hint, /\d+\.\d{2,}/, 'no long floating-point expansions in the formula hint');
  assert.ok(nodesOfType(row, 'td').every(cell => !/\d+\.\d+/.test(visibleText(cell))), 'all summary cells use integers');
  assert.ok(nodesOfType(tree, 'Link').every(link => /当前值 \d+\.\d）/.test(link.props['aria-label'])));
  const comparison = help.props.sources.find(entry => entry.name === 'FDSZ_RA');
  assert.equal(comparison.exif.value, props.exif.weight);
  assert.equal(comparison.parameter.value, props.parameter.weight);
  assert.match(comparison.exif.source, /face_sz/);
  assert.equal(nodesOfType(tree, 'Tooltip').length, 0);
});

test('monospaced tooltip styling is opt-in and leaves ordinary tooltips unchanged', () => {
  const { TooltipPortal, readGlobalTooltipMonospace } = loadSelected('../src/components/common/HoverTooltip.tsx', ['TooltipPortal', 'readGlobalTooltipMonospace'], {
    createPortal: node => node, document: { body: {} },
  });
  assert.equal(readGlobalTooltipMonospace({ getAttribute: () => null }), false);
  assert.equal(readGlobalTooltipMonospace({ getAttribute: () => 'true' }), true);
  assert.equal(readGlobalTooltipMonospace({ getAttribute: () => 'false' }), false);
  const props = { refNode: { current: null }, content: 'raw = 1510.0', coords: { left: 20, top: 20, placement: 'below', arrowLeft: 12 },
    theme: { background: 'var(--colorNeutralBackground1)', borderColor: 'var(--colorNeutralStroke2)', color: 'var(--colorNeutralForeground1)', boxShadow: 'none' },
    wrap: true, maxWidth: 720 };
  const formula = TooltipPortal({ ...props, monospace: true });
  assert.equal(formula.props.style.fontFamily, 'var(--luxe-font-monospace)');
  assert.equal(formula.props.style.fontVariantNumeric, 'tabular-nums');
  assert.match(formula.props.className, /text-xs leading-5/);
  assert.equal(formula.props.style.whiteSpace, 'pre-wrap');
  const ordinary = TooltipPortal(props);
  assert.equal(ordinary.props.style.fontFamily, undefined);
  assert.match(ordinary.props.className, /text-\[11px\] leading-4/);
});

test('both parameter hyperlinks switch to parameter mapping with the exact path and draft token', async () => {
  const panePath = '../src/views/mtk/isp6s/ImagePane/ImagePane.tsx';
  const parsed = ts.createSourceFile(panePath, readFileSync(new URL(panePath, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'handleSourceJump') handler = node;
    ts.forEachChild(node, visit);
  };
  visit(parsed); assert.ok(handler);
  const events = [], globals = { runSourceNavigation: sourceTransitionRuntime().transitions.runSourceNavigation,
    activeFilePath: 'C:/tuning/AE.cpp', useCallback: callback => callback,
    setSourceOverride: value => events.push(['selection', value]), onMode: value => events.push(['mode', value]) };
  const module = { exports: {} };
  const { outputText } = ts.transpileModule(`const ${handler.getText(parsed)}; module.exports = handleSourceJump;`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  new Function('module', ...Object.keys(globals), outputText)(module, ...Object.values(globals));
  const low = field('[0][4][1].19', 90, 0), high = field('[0][4][1].20', 9000, 1);
  high.line = low.line; // Same-line source values must select different tokens.
  const currentSource = { ...source, fields: [low, high], cwrBounds: { low: 95, high: 8800, fields: [low, high] } };
  const tree = FaceLinkFormula(chartFormulaProps({ currentSource, lowBoundField: low, highBoundField: high,
    sourceDraftTextRef: { current: '95, 8800,' }, onSourceJump: module.exports }));
  const links = nodesOfType(tree, 'Link');
  assert.ok(links.every(link => link.props.as === 'button' && !link.props.disabled));
  assert.deepEqual(links.map(link => visibleText(link)), ['95', '8800'], 'the displayed coefficient itself is the jump control');
  links[0].props.onClick(); links[1].props.onClick();
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.deepEqual(events.filter(([kind]) => kind === 'mode'), [['mode', 'param_map'], ['mode', 'param_map']]);
  const selections = events.filter(([kind]) => kind === 'selection').map(([, value]) => value);
  assert.deepEqual(selections.map(value => value.spec), [
    { paths: ['[0][4][1].19'], jump_to: 'first', highlight: 'ranges' },
    { paths: ['[0][4][1].20'], jump_to: 'first', highlight: 'ranges' },
  ]);
  assert.deepEqual(selections.map(value => value.details.selection), [
    { line: 1, value: '95', ordinal: 0 }, { line: 1, value: '8800', ordinal: 1 },
  ]);
  assert.ok(selections.every(value => value.filePath === globals.activeFilePath));
});

test('missing source fields or jump capability cannot create an active parameter link', () => {
  const links = nodesOfType(FaceLinkFormula(chartFormulaProps()), 'Link');
  assert.ok(links.every(link => link.props.disabled && !link.props.onClick));
  const low = field('[0][4][1].19', 90), high = field('[0][4][1].20', 9000);
  const withoutHandler = FaceLinkFormula(chartFormulaProps({ lowBoundField: low, highBoundField: high }));
  assert.ok(nodesOfType(withoutHandler, 'Link').every(link => link.props.disabled));
  const invalidLine = FaceLinkFormula(chartFormulaProps({ lowBoundField: { ...low, line: 0 }, highBoundField: { ...high, line: 0 }, onSourceJump: () => {} }));
  assert.ok(nodesOfType(invalidLine, 'Link').every(link => link.props.disabled));
  const switched = chartFormulaProps({ useParameterFdszRaForExif: true });
  assert.match(switched.exif.weightSource, /face_sz: \[0\]\[4\]\[1\]\[47\].*face_sz_ra: \[0\]\[4\]\[1\]\[48\]/);
  assert.match(switched.exif.lowBoundSource, /AE_TAG_FACE_LOW_BOUND/);
  assert.match(switched.exif.highBoundSource, /AE_TAG_FACE_HIGH_BOUND/);
  const calls = [];
  chart.jumpToFaceCwrBoundSource((...args) => calls.push(args), source, '[0][4][1].19', '');
  chart.jumpToFaceCwrBoundSource((...args) => calls.push(args), source, '[0][4][1][19]', '');
  assert.equal(calls.length, 0);
});

test('all five summary locales have complete matching keys and interpolation fields', () => {
  let shape;
  for (const locale of ['zh_CN', 'zh_TW', 'en_US', 'ja_JP', 'tr_TR']) {
    const values = JSON.parse(readFileSync(new URL(`../src-tauri/resources/translations/${locale}.json`, import.meta.url), 'utf8'));
    const keys = Object.keys(values).filter(key => key.startsWith('face_link_formula.')).sort();
    assert.equal(keys.length, 22);
    const current = keys.map(key => [key, [...values[key].matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1]).sort()]);
    if (shape) assert.deepEqual(current, shape, locale); else shape = current;
  }
});

test('image list requests all three extra fields needed by the shared clamp calculator', () => {
  const { FACE_LINK_TARGET_IMAGE_KEYS } = loadSelected('../src/views/mtk/isp6s/TablePane/TablePane.tsx', ['FACE_LINK_TARGET_IMAGE_KEYS']);
  for (const key of ['AE_TAG_AE_TARGET', 'AE_TAG_FACE_LOW_BOUND', 'AE_TAG_FACE_HIGH_BOUND']) assert.ok(FACE_LINK_TARGET_IMAGE_KEYS.includes(key), key);
});

const normal = loadSelected(chartPath, [
  'readNormalTargetFormulaSource', 'calculateNormalTargetFormula', 'calculateParameterNormalTargetFormula',
  'previewHsWeightSourceFromDraft', 'previewHsAreaSourceFromDraft',
  'interpolateHsWeightSource', 'interpolateHsAreaSource', 'hsWeightChannelIndex',
  'HS_TARGET_INPUTS', 'HS_TARGET_WEIGHT_TONE_BY_ID', 'HS_BRIGHT_AREA_SOURCE_CONFIG',
  'HS_MIDDLE_AREA_SOURCE_CONFIG', 'HS_DARK_AREA_SOURCE_CONFIG', 'HS_MIDDLE_CORR_B2M_KEY',
  'HS_WEIGHT_BV_PATH', 'HS_WEIGHT_DR_B2D_PATH', 'HS_WEIGHT_MID_PATH', 'HS_WEIGHT_VALUE_PATH',
  'MAIN_TARGET_CWV_KEY', 'MTWV_VALUE_KEY',
]);
const normalExifData = {
  AE_TAG_MTV6_MAINT_TARGET: '90', AE_TAG_HSV6_MAINT_WET: '435',
  AE_TAG_HSV6_BT_TARGET: '130', AE_TAG_HSV6_MT_TARGET: '230', AE_TAG_HSV6_DT_TARGET: '330',
  AE_TAG_HSV6_BT_WET: '335', AE_TAG_HSV6_MT_WET: '235', AE_TAG_HSV6_DT_WET: '135',
  AE_TAG_HSV6_HS_TARGET: '250', AE_TAG_HSV6_HS_WET: '705',
  AE_TAG_NS_FINAL_TARGET: '400', AE_TAG_NS_PROB: '512',
};
const sourceValue = (formula, name) => formula.sourceValues.find(entry => entry.name === name);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('Normal Target keeps six HS details and uses the recorded aggregate tags exactly once', () => {
  const formula = normal.calculateNormalTargetFormula(normal.readNormalTargetFormulaSource(normalExifData));
  for (const [tone, target, weight] of [['BT', 130, 335], ['MT', 230, 235], ['DT', 330, 135]]) {
    assert.equal(sourceValue(formula, `HS_${tone}_Tar`).value, target);
    assert.equal(sourceValue(formula, `HS_${tone}_Wt`).value, weight);
  }
  assert.equal(sourceValue(formula, 'HS_Tar').source, 'EXIF · AE_TAG_HSV6_HS_TARGET');
  assert.equal(sourceValue(formula, 'HS_Wt').source, 'EXIF · AE_TAG_HSV6_HS_WET');
  close(formula.mtHsTarget, (90 * 435 + 250 * 705) / 1140);
  close(formula.finalTarget, ((90 * 435 + 250 * 705) / 1140 + 400) / 2);
  const older = { ...normalExifData };
  delete older.AE_TAG_HSV6_HS_TARGET; delete older.AE_TAG_HSV6_HS_WET;
  const fallback = normal.calculateNormalTargetFormula(normal.readNormalTargetFormulaSource(older));
  close(fallback.mtHsTarget, (90 * 435 + 130 * 335 + 230 * 235 + 330 * 135) / 1140);
  assert.match(sourceValue(fallback, 'HS_Tar').source, /HS_BT_Tar/);
  assert.notEqual(fallback.finalTarget, formula.finalTarget);
});

test('Normal Target does not turn missing active inputs into zero, and ignores inactive branches', () => {
  const input = { mainTarget: 100, mainWeight: 435, hsTargets: [130, 230, 330], hsWeights: [335, 235, 135], nsTarget: 400, nsProb: 512 };
  const calculate = normal.calculateParameterNormalTargetFormula;
  for (const changes of [{ mainTarget: NaN }, { mainWeight: NaN }, { hsTargets: [NaN, 230, 330] },
    { hsWeights: [NaN, 235, 135] }, { hsWeights: [-1, 235, 135] }, { nsTarget: NaN }, { nsProb: NaN }, { nsProb: 1025 }]) {
    assert.ok(Number.isNaN(calculate({ ...input, ...changes }).finalTarget));
  }
  assert.equal(calculate({ ...input, hsTargets: [NaN, NaN, NaN], hsWeights: [0, 0, 0], nsProb: 0, nsTarget: NaN }).finalTarget, 100);
  assert.equal(calculate({ ...input, mainTarget: NaN, mainWeight: NaN, hsWeights: [NaN, NaN, NaN], nsProb: 1024 }).finalTarget, 400);
  assert.equal(calculate({ ...input, mainTarget: 0, hsTargets: [0, 0, 0], nsProb: 0 }).finalTarget, 0);
  const missingTag = normal.calculateNormalTargetFormula({ ...normal.readNormalTargetFormulaSource(normalExifData), hsTarget: '-' });
  assert.ok(Number.isNaN(missingTag.finalTarget), 'an explicitly invalid aggregate must not silently fall back');
});

// Real HS parser paths, with nonconstant values on all three weight axes and
// both area axes. Only unrelated Face/MainT/NS source loading is stubbed.
function hsFixture(edit = '') {
  const groups = new Map(), fields = [];
  const add = (prefix, path, value) => {
    const entry = field(path, value, fields.length);
    fields.push(entry);
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push(entry);
  };
  for (const path of [normal.HS_WEIGHT_BV_PATH, normal.HS_WEIGHT_MID_PATH]) {
    [0, 10].forEach((value, i) => add(path, `${path}.${i}`, value));
  }
  for (let bv = 0; bv < 2; bv++) {
    [0, 10].forEach((value, dr) => add(normal.HS_WEIGHT_DR_B2D_PATH, `${normal.HS_WEIGHT_DR_B2D_PATH}[${bv}].${dr}`, value));
    for (let dr = 0; dr < 2; dr++) for (let mid = 0; mid < 2; mid++) {
      [400, 100, 200, 300].forEach((base, channel) => add(normal.HS_WEIGHT_VALUE_PATH,
        `${normal.HS_WEIGHT_VALUE_PATH}[${bv}][${dr}][${mid}].${channel}`,
        base + bv * 40 + dr * 20 + mid * 10 + (edit === 'weight' && channel === 1 ? 200 : 0)));
    }
  }
  [normal.HS_BRIGHT_AREA_SOURCE_CONFIG, normal.HS_MIDDLE_AREA_SOURCE_CONFIG, normal.HS_DARK_AREA_SOURCE_CONFIG].forEach((config, tone) => {
    [config.rowHeaderPath, config.columnHeaderPath].forEach(path => {
      [0, 10].forEach((value, i) => add(path, `${path}.${i}`, value));
    });
    for (let bv = 0; bv < 2; bv++) for (let axis = 0; axis < 2; axis++) {
      add(config.valuePath, `${config.valuePath}[${bv}].${axis}`, (tone + 1) * 10 + bv * 4 + axis * 2 + (edit === ['bright', 'middle', 'dark'][tone] ? 10 : 0));
    }
  });
  return { groups, fields, draft: fields.map(entry => `${entry.value},`).join('\n') };
}

test('HS Y source reads the requested dynamic range paths and tolerates missing fields', async () => {
  const calls = [];
  const sourceFields = new Map([
    ['[0][3][1][34].0', [field('[0][3][1][34].0', '225', 0)]],
    ['[0][3][1][34].1', [field('[0][3][1][34].1', '875', 1)]],
    ['[0][3][1].102', [field('[0][3][1].102', '210', 2)]],
    ['[0][3][1].97', [field('[0][3][1].97', '500', 3)]],
  ]);
  const api = loadSelected(chartPath, ['loadHsYSource'], {
    loadFieldEntriesAtPath: async (filePath, path) => { calls.push([filePath, path]); return filePath === 'AE.cpp' ? sourceFields.get(path) ?? [] : []; },
    firstNumericFieldEntry: fields => fields.find(entry => Number.isFinite(Number(entry.value))) ?? null,
  });
  const source = await api.loadHsYSource('AE.cpp');
  assert.deepEqual(calls, [
    ['AE.cpp', '[0][3][1][34].0'],
    ['AE.cpp', '[0][3][1][34].1'],
    ['AE.cpp', '[0][3][1].102'],
    ['AE.cpp', '[0][3][1].97'],
    ['AE.cpp', '[0][3][1][25]'],
    ['AE.cpp', '[0][3][1][26]'],
    ['AE.cpp', '[0][3][1][29]'],
    ['AE.cpp', '[0][3][1][31]'],
    ['AE.cpp', '[0][3][1][32]'],
  ]);
  assert.deepEqual([source.midLowField.value, source.midHighField.value, source.darkHighField.value], ['225', '875', '210']);
  assert.equal(source.fields.length, 4);
  assert.equal(source.ltmBlendField.value, '500');
  const missing = await api.loadHsYSource('older.cpp');
  assert.deepEqual([missing.midLowField, missing.midHighField, missing.darkHighField, missing.ltmBlendField], [null, null, null, null]);
});

test('HS Pseudo_Y heatmap matches interpolation corners, deduplicates paths and clamps endpoints', () => {
  const { hsYPseudoHeatmapData } = loadSelected(chartPath, ['hsYPseudoHeatmapData']);
  const point = (path, bv, clip) => ({ path, bv, clip, deltaY: 20, selected: false });
  const data = hsYPseudoHeatmapData([0, 10], [4, 20], [
    point('exact', 0, 4), point('middle', 5, 12), point('middle', 5, 12), point('high', 50, 100),
    point('invalid', NaN, 4), point('missing', 0, NaN),
  ]);
  assert.deepEqual(data.paths.map(row => row.map(cell => [...cell])), [
    [['exact', 'middle'], ['middle']], [['middle'], ['middle', 'high']],
  ]);
  assert.equal(data.max, 2);
  assert.equal(hsYPseudoHeatmapData([0, NaN], [4, 20], [point('partial', 0, 4)]).max, 0);
});

test('HS Y zero parameters retain numeric and active colors without changing legacy HS Weight zero styling', () => {
  const { HsYParameterCell, HsWeightEditableCell, hsDarkAreaDataCellStyle, HS_WEIGHT_ZERO_TEXT_COLOR } = loadSelected(chartPath,
    ['HsYParameterCell', 'HsWeightEditableCell', 'hsDarkAreaDataCellStyle', 'HS_WEIGHT_ZERO_TEXT_COLOR'], {
      EditableNumberTableCell: 'NumberCell',
    });
  for (const active of [false, true]) {
    const style = hsDarkAreaDataCellStyle(active);
    const field = { path: '[0][3][1][32].0', value: '0', line: 1 };
    const parameter = HsYParameterCell({ field, style, editing: { source: { fields: [field] }, editable: true } });
    assert.equal(parameter.props.dimZero, false);
    for (const draftValue of ['0', '0.0', '-0', '256']) {
      const numericCell = HsWeightEditableCell(parameter.props);
      const frame = numericCell.props.frameStyle({ focused: false, draftValue });
      assert.equal(frame.color, style.color);
      assert.equal(numericCell.props.inputStyle({ editable: true }).color, 'inherit');
    }
    const weightCell = HsWeightEditableCell({ value: '0', editable: true, title: '', style });
    assert.equal(weightCell.props.frameStyle({ focused: false, draftValue: '0' }).color, HS_WEIGHT_ZERO_TEXT_COLOR);
  }
});

test('HS Area shorter grids reserve header height so all three rounded frames align at the bottom', () => {
  const { hsAreaHeaderExtraRows, hsDarkAreaGridStyle } = loadSelected(chartPath, ['hsAreaHeaderExtraRows', 'hsDarkAreaGridStyle'], {
    HS_WEIGHT_FRAME_BORDER: 'frame',
  });
  assert.equal(hsAreaHeaderExtraRows(9, 9), 0);
  assert.equal(hsAreaHeaderExtraRows(7, 9), 2);
  assert.equal(hsAreaHeaderExtraRows(undefined, 9), 8);
  const bright = hsDarkAreaGridStyle(7, 0, 9);
  const middle = hsDarkAreaGridStyle(7, 2, 7);
  const dark = hsDarkAreaGridStyle(5, 2, 7);
  assert.equal(bright.gridTemplateRows, '24px repeat(9, 24px)');
  assert.equal(middle.gridTemplateRows, '72px repeat(7, 24px)');
  assert.equal(dark.gridTemplateRows, middle.gridTemplateRows);
  assert.equal(bright.height, '100%');
  assert.equal(bright.flex, '1 1 auto');
  assert.equal(dark.borderRadius, '0 0 11px 11px');

  // HS Y parameter tables reuse the column/frame styles but must keep natural row sizing.
  const hsY = hsDarkAreaGridStyle(4);
  assert.equal(hsY.gridAutoRows, '24px');
  assert.equal(hsY.height, undefined);
  assert.equal(hsY.flex, undefined);
});

test('HS Y tables own the lower frame without a second rounded card outline', () => {
  const { hsYRangeCardStyle, hsYHistogramCardStyle, hsYFinalTableStyle, hsYBrightTablesStyle,
    hsYFinalComparisonTitleStyle, hsYBrightInterpolationTitleStyle, hsYClipConversionStyle } = loadSelected(chartPath,
    ['hsYRangeCardStyle', 'hsYHistogramCardStyle', 'hsYFinalTableStyle', 'hsYBrightTablesStyle',
      'hsYFinalComparisonTitleStyle', 'hsYBrightInterpolationTitleStyle', 'hsYClipConversionStyle']);
  assert.equal(hsYRangeCardStyle.border, undefined);
  assert.equal(hsYRangeCardStyle.borderRadius, undefined);
  assert.equal(hsYHistogramCardStyle.border, undefined);
  assert.equal(hsYFinalTableStyle.borderRadius, '0 0 7px 7px');
  assert.equal(hsYFinalTableStyle.border, '1.5px solid color-mix(in srgb, var(--normal-sheet-line) 56%, var(--colorNeutralStroke2))');
  assert.equal(hsYBrightTablesStyle.border, hsYFinalTableStyle.border);
  assert.equal(hsYBrightTablesStyle.borderRadius, '0 0 7px 7px');
  assert.equal(hsYFinalComparisonTitleStyle.borderRadius, '7px 7px 0 0');
  assert.equal(hsYBrightInterpolationTitleStyle.borderRadius, '7px 7px 0 0');
  assert.equal(hsYClipConversionStyle.borderBottom, 0);
});

test('HS Y histogram removes the summary gap and fills its content width when expanded', () => {
  const source = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const histogramRegion = source.match(/\.chart-map-hs-y-histogram\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(histogramRegion, /margin:\s*-10px -12px 0/);
  assert.match(histogramRegion, /border-bottom:\s*1px solid var\(--colorNeutralStroke2\)/);
  assert.doesNotMatch(histogramRegion, /border-top:/);
  assert.doesNotMatch(histogramRegion, /padding(?:-inline|Left|Right)?:/);
  assert.match(source, /\{expanded && <>[\s\S]*?<div className="chart-map-hs-y-histogram">/);
  const { hsYHistogramCardStyle, hsYHistogramSvgStyle } = loadSelected(chartPath, ['hsYHistogramCardStyle', 'hsYHistogramSvgStyle']);
  assert.equal(hsYHistogramCardStyle.width, '100%');
  assert.equal(hsYHistogramSvgStyle.width, '100%');
  assert.equal(hsYHistogramSvgStyle.aspectRatio, '760 / 250');
});

test('HS Y histogram and paired tables bleed to the body edges and align at the top', () => {
  const source = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const histogramRegion = source.match(/\.chart-map-hs-y-histogram\s*\{([^}]*)\}/)?.[1] ?? '';
  const tableRegion = source.match(/\.chart-map-hs-y-panels\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(histogramRegion, /margin:\s*-10px -12px 0/);
  assert.match(tableRegion, /margin:\s*0 -12px -12px/);
  assert.match(tableRegion, /grid-template-columns:\s*minmax\(0,\s*0\.9fr\)\s+minmax\(0,\s*1\.6fr\)/);
  assert.match(tableRegion, /align-items:\s*stretch/);
  assert.match(source, /const hsYBodyStyle: CSSProperties = \{\s*display:\s*"flex",\s*flexDirection:\s*"column"/);
});

test('HS idle icon buttons share the source button background and source hints are Chinese', () => {
  const { sourceButtonStyle, groupSourceButtonStyle, hsSourceButtonStyle } = loadSelected(chartPath,
    ['sourceButtonStyle', 'groupSourceButtonStyle', 'hsSourceButtonStyle']);
  for (const enabled of [true, false]) {
    const expected = groupSourceButtonStyle(enabled).background;
    assert.equal(hsSourceButtonStyle(enabled).background, expected);
  }
  assert.equal(sourceButtonStyle(true).background, 'var(--colorNeutralBackground3)');
  assert.match(readFileSync(new URL(chartPath, import.meta.url), 'utf8'), /data-chart-tab="HS"\] button:has\(> svg\):not\(\[aria-pressed="true"\]\)[\s\S]*?background: var\(--colorNeutralBackground1\) !important/);
  const chart = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const hsArea = chart.slice(chart.indexOf('function HsAreaCard('), chart.indexOf('function HsAreaGrid('));
  const hsWeight = chart.slice(chart.indexOf('function HsWeightCard('), chart.indexOf('function HsAreaHitPaths('));
  assert.match(hsArea, /title={`跳转到\$\{title\}源码`}/);
  assert.match(hsWeight, /title="跳转到 HS Weight 源码"/);
});

test('HS Pseudo_Y image projection converts OE into the table axis and rejects missing coordinates', () => {
  const { hsYPseudoImagePoint } = loadSelected(chartPath, ['hsYPseudoImagePoint']);
  const data = { AE_TAG_OEV6_Final_OE: '1193', AE_TAG_HSV6_BT_ORIG_Y: '3288', AE_TAG_HSV6_BT_OECORR_Y: '3393' };
  const point = hsYPseudoImagePoint('image.toml', -402, data, true);
  assert.equal(point.clip, 11.93);
  assert.equal(point.deltaY, 105);
  assert.equal(point.selected, true);
  assert.equal(hsYPseudoImagePoint('missing.toml', -402, {}, false), null);
  assert.equal(hsYPseudoImagePoint('missing-bv.toml', NaN, data, false), null);
  assert.equal(hsYPseudoImagePoint('no-delta.toml', 0, { AE_TAG_OEV6_Final_OE: '0' }, false).clip, 0);
});

test('HS Pseudo_Y scatter maps BV/Clip values to table cells and selects nearest points', () => {
  const { hsYPseudoScatterPoints, nearestFaceScatterPoint } = loadSelected(chartPath,
    ['hsYPseudoScatterPoints', 'nearestFaceScatterPoint']);
  const points = hsYPseudoScatterPoints([
    { path: 'a.toml', bv: -1000, clip: 4, deltaY: 105, selected: false },
    { path: 'b.toml', bv: 8000, clip: 200, deltaY: 200, selected: true },
  ], [-1000, 8000], [4, 200]);
  assert.deepEqual(points.map(({ x, y, selected, dr }) => ({ x, y, selected, dr })), [
    { x: 25, y: 25, selected: false, dr: 4 },
    { x: 75, y: 75, selected: true, dr: 200 },
  ]);
  assert.equal(nearestFaceScatterPoint(points, 25, 25, 800, 500).path, 'a.toml');
  assert.equal(nearestFaceScatterPoint(points, 50, 50, 800, 500), null);
  const chartSource = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const table = chartSource.slice(chartSource.indexOf('function HsYPseudoTable('));
  assert.match(table, /className=\{showScatter \? "hs-y-pseudo-scatter-grid"/);
  assert.match(table, /gridRow: `3 \/ \$\{3 \+ rows\.length\}`/);
  assert.match(table, /onClickCapture=\{showScatter \?/);
  assert.match(table, /face-bv-dr-scatter-canvas/);
  assert.doesNotMatch(table, /<HsYPseudoScatter/);
});

test('HS Pseudo_Y hover stays in the caption and the conversion table preserves source precision rules', () => {
  const { hsYFormatOeClipPair } = loadSelected(chartPath, ['hsYFormatOeClipPair'], {
    formatComputedNumber: value => String(value),
  });
  assert.equal(hsYFormatOeClipPair(31292, 312.92), '31292(313%)');
  assert.equal(hsYFormatOeClipPair(31292.5, 312.925), '31293(313%)');
  assert.equal(hsYFormatOeClipPair(NaN, 12), '-');
  const { hsYClipConversionHeaderCellStyle, hsYClipConversionGridStyle, hsYClipConversionLabelStyle,
    hsYClipConversionValueStyle, hsYClipConversionOeStyle } = loadSelected(chartPath,
    ['hsYClipConversionHeaderCellStyle', 'hsYClipConversionGridStyle', 'hsYClipConversionLabelStyle', 'hsYClipConversionValueStyle', 'hsYClipConversionOeStyle']);
  assert.equal(hsYClipConversionOeStyle.textAlign, 'center');
  assert.equal(hsYClipConversionHeaderCellStyle.borderBottom, '1px solid var(--colorNeutralStroke2)');
  assert.equal(hsYClipConversionLabelStyle.borderBottom, hsYClipConversionHeaderCellStyle.borderBottom);
  assert.equal(hsYClipConversionValueStyle.borderBottom, hsYClipConversionHeaderCellStyle.borderBottom);
  assert.equal(hsYClipConversionLabelStyle.whiteSpace, 'nowrap');
  assert.equal(hsYClipConversionGridStyle.gridTemplateColumns,
    'minmax(48px, 0.55fr) minmax(130px, 1.55fr) minmax(84px, 1fr) minmax(88px, 1.05fr) minmax(50px, 0.6fr)');

  const source = readFileSync(new URL(chartPath, import.meta.url), 'utf8');
  const table = source.slice(source.indexOf('function HsYPseudoTable('));
  assert.match(table, /role="status" aria-live="polite"/);
  assert.match(table, /BV \$\{formatComputedNumber\(hoveredScatterPoint\.bv\)\} \/ Clip%.*ΔY/);
  assert.match(table, /\[t\("hs_y\.clip_formula_source"\), "Final_LTM_OE\(Clip%\)", "Pseudo Delta-Y", "GreenS Delta-Y", "BT_Y"\]/);
  assert.match(table, /hsYClipConversionHeaderCellStyle, whiteSpace: "nowrap"/);
  assert.match(table, /value: formatComputedNumber\(finalY\.greenSuppressDelta\)/);
  assert.match(table, /value: formatOneDecimalNumber\(finalY\.parameterBtFinalY\)/);
  assert.doesNotMatch(table, /face-bv-dr-scatter-tooltip/);

  const localeDir = new URL('../src-tauri/resources/translations/', import.meta.url);
  for (const locale of ['zh_CN', 'zh_TW', 'en_US', 'ja_JP', 'tr_TR']) {
    const messages = JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
    assert.ok(messages['hs_y.clip_conversion_exif'], `${locale} has the conversion EXIF label`);
  }
  const chinese = JSON.parse(readFileSync(new URL('zh_CN.json', localeDir), 'utf8'));
  assert.equal(chinese['hs_y.clip_conversion_exif'], 'EXIF数值');
});

test('HS Pseudo_Y count cells select hit images and block loading or failed results', () => {
  const { hsYPseudoHeatmapData } = loadSelected(chartPath, ['hsYPseudoHeatmapData']);
  for (const blocked of ['', 'loading', 'failed']) {
    const selected = [], jumps = [];
    const events = heatmapCellEvents('HsYPseudoTable', {
      heatmapLoading: blocked === 'loading', heatmapFailed: blocked === 'failed', validAxes: true,
      paths: hsYPseudoHeatmapData([0], [4], [{ path: 'hit', bv: 0, clip: 4 }]).paths[0][0],
      onSelectHeatmapImages: paths => selected.push(paths),
      field: { value: '123' }, editing: { onSourceJump: field => jumps.push(field.value) },
    });
    events.onClick();
    assert.deepEqual(selected, blocked ? [] : [['hit']]);
    let prevented = false;
    events.onContextMenu({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.deepEqual(jumps, ['123']);
  }
});

test('HS Y is inserted below the target for legacy order while saved custom order remains intact', () => {
  const { sanitiseHsMetricOrder } = loadSelected(chartPath, ['sanitiseHsMetricOrder']);
  assert.deepEqual(sanitiseHsMetricOrder(['hsTarget', 'hsWeight', 'hsBright', 'hsMiddle', 'hsDark']),
    ['hsTarget', 'hsY', 'hsWeight', 'hsBright', 'hsMiddle', 'hsDark']);
  assert.deepEqual(sanitiseHsMetricOrder(['hsWeight', 'hsY', 'hsTarget', 'hsDark', 'hsMiddle', 'hsBright']),
    ['hsWeight', 'hsY', 'hsTarget', 'hsDark', 'hsMiddle', 'hsBright']);
});

test('HS Y histogram marks exact EXIF Y values with distinct DT/MT/BT guides', () => {
  const styles = Object.fromEntries([
    'hsYHistogramCardStyle', 'hsYHistogramHeaderStyle', 'hsYHistogramHeaderActionsStyle', 'hsYHistogramHintStyle', 'hsYHistogramSvgStyle', 'hsYHistogramStageStyle',
    'hsYRangeLegendStyle', 'hsYAxisStyle', 'hsYArrowStyle', 'hsYDarkZoneStyle', 'hsYMiddleZoneStyle', 'hsYBrightZoneStyle',
    'hsYCurveStyle', 'hsYLabelTextStyle', 'hsYZoneTextStyle',
  ].map(name => [name, {}]));
  const { HsYHistogramCard } = loadSelected(chartPath, ['HsYHistogramCard'], {
    ...styles,
    useTranslation: () => ({ t }),
    useState: value => [value, () => {}],
    sourceButtonStyle: () => ({}),
    ChevronUp24Regular: 'Up', ChevronDown24Regular: 'Down',
    formatComputedNumber: value => String(value),
  });
  const tree = HsYHistogramCard({ expanded: true, onExpandedChange: () => {}, values: { DT: 200, MT: 500, BT: 850 }, darkMetering: '200', middleMetering: '200/850', brightMetering: '50.0' });
  assert.equal(nodesOfType(tree, 'svg')[0].props['aria-label'], 'HS Y value histogram visualization');
  const labels = nodesOfType(tree, 'text').map(node => node.props.children).filter(Boolean);
  assert.ok(labels.includes('DR_DT_Y: 200'));
  assert.ok(labels.includes('DR_MT_Y: 500'));
  assert.ok(labels.includes('DR_BT_Y: 850'));
  const guides = nodesOfType(tree, 'line').filter(node => node.props.strokeDasharray === '3 3');
  assert.equal(guides.length, 3);
  const left = 24, plotW = 760 - 24 - 38;
  const x = value => left + value / 1024 / 1.1 * plotW;
  assert.deepEqual(guides.map(node => node.props.x1), [left + plotW * 0.1, left + plotW * 0.5, x(850)]);
});

test('HS Y card shows EXIF values, pending parameter results and requested range defaults', () => {
  const styles = Object.fromEntries([
    'thresholdCardStyle', 'thresholdHeaderStyle', 'thresholdTitleStyle', 'thresholdGroupActionsStyle', 'sourceButtonStyle',
    'hsYBodyStyle', 'hsYSummaryStyle', 'hsYPanelsStyle', 'hsYRangeCardStyle', 'hsYSubcardTitleStyle',
    'hsYTableHeaderStyle', 'hsYReadOnlyCellStyle', 'hsYComputedValueStyle', 'hsYHistogramCardStyle',
  ].map(name => [name, {}]));
  const { HsYCard } = loadSelected(chartPath, ['HsYCard'], {
    ...styles,
    hsYRangeLegendStyle: {}, hsYRangeLegendDarkCellStyle: {}, hsYRangeLegendMiddleStyle: {}, hsYRangeLegendMidCellStyle: {},
    hsYRangeLegendBrightCellStyle: {}, hsYRangeLegendDarkValueStyle: {}, hsYRangeLegendValueStyle: {},
    useTranslation: () => ({ t }),
    useState: value => [value, () => {}], useEffect: () => {},
    useRef: value => ({ current: value }),
    sourceButtonStyle: () => ({}),
    readTomlValue: (data, key) => data[key] ?? null,
    formatHsYValue: value => value ?? '-',
    FaceTableSaveButton: 'Save', HsYFinalComparisonTable: 'FinalComparison', HsYParameterCell: 'ParameterCell',
    HsYHistogramCard: 'Histogram', HsYBrightInterpolationTable: 'BrightInterpolation', ChevronUp24Regular: 'Up', ChevronDown24Regular: 'Down',
    HsYDynamicRangeLegend: 'RangeLegend',
  });
  const tree = HsYCard({
    tomlData: { AE_TAG_HSV6_DT_FINAL_Y: '100', AE_TAG_HSV6_MT_FINAL_Y: '200', AE_TAG_HSV6_BT_FINAL_Y: '300' },
    source: null,
    bvValue: null,
    initialExpanded: true,
  });
  const text = visibleText(tree);
  assert.match(text, /EXIF: DT_Y 100 \/ MT_Y 200 \/ BT_Y 300/);
  assert.match(text, /参数: DT_Y - \/ MT_Y - \/ BT_Y -/);
  assert.equal(nodesOfType(tree, 'Histogram').length, 1);
  const rangeProps = nodesOfType(tree, 'Histogram')[0].props.rangeLegend.props;
  const { HsYDynamicRangeLegend } = loadSelected(chartPath, ['HsYDynamicRangeLegend'], {
    hsYRangeLegendStyle: {}, hsYRangeLegendDarkCellStyle: {}, hsYRangeLegendMiddleStyle: {}, hsYRangeLegendMidCellStyle: {},
    hsYRangeLegendBrightCellStyle: {}, hsYRangeLegendDarkValueStyle: {}, hsYRangeLegendValueStyle: {},
    HsYParameterCell: 'ParameterCell',
  });
  const range = HsYDynamicRangeLegend(rangeProps);
  assert.deepEqual(nodesOfType(range, 'ParameterCell').map(cell => cell.props.fallback), ['200', '200', '850']);
  assert.equal(nodesOfType(range, 'div').find(node => node.props['aria-label'] === 'Bright-Tone Y metering interpolation result')?.props.children, '-');
});

test('HS Y GreenS Delta-Y is reused for Final_Y parameter result', () => {
  const styleNames = [
    'hsYRangeCardStyle', 'hsYSubcardTitleStyle', 'hsYFinalComparisonTitleStyle', 'hsYFinalTableStyle', 'hsYFinalHeaderStyle', 'hsYFinalParameterStyle',
    'hsYFinalLabelStyle', 'hsYReadOnlyCellStyle', 'hsYMechanismHeaderStyle', 'hsYMechanismHelpButtonStyle',
    'hsYFinalGroupedTintedParameterStyle', 'hsYFinalGroupedTintedLabelStyle', 'hsYFinalGroupedTintedCellStyle',
    'hsYFinalGroupedPlainParameterStyle', 'hsYFinalGroupedPlainLabelStyle', 'hsYFinalGroupedPlainCellStyle', 'hsYFinalMergedInputStyle',
  ];
  const { HsYFinalComparisonTable, hsYFinalYComparison } = loadSelected(chartPath, ['HsYFinalComparisonTable', 'hsYFinalYComparison'], {
    ...Object.fromEntries(styleNames.map(name => [name, {}])),
    useTranslation: () => ({ t }),
    parseFiniteNumber: value => value == null || value === '' ? NaN : Number(value),
    readTomlValue: (data, key) => data[key] ?? null,
    formatComputedNumber: value => Number.isFinite(value) ? String(value) : '-',
    formatOneDecimalNumber: value => Number.isFinite(value) ? value.toFixed(1) : '-',
    hsYComparisonDeltaStyle: () => undefined,
    HsYParameterCell: 'ParameterCell', FormulaHelpPopover: 'FormulaHelpPopover',
  });
  const data = {
    AE_TAG_HSV6_BT_ORIG_Y: '4092',
    AE_TAG_HSV6_BT_OECORR_Y: '5708',
    AE_TAG_HSV6_BT_FINAL_Y: '6525',
    AE_TAG_OEV6_Final_OE: '8316', AE_TAG_OEV6_RGBMax_OE: '8400', AE_TAG_OEV6_LTM_OE: '0',
  };
  const finalY = hsYFinalYComparison(data, 1621);
  const table = HsYFinalComparisonTable({ tomlData: data, source: null, finalY, editing: {} });
  const rows = nodesOfType(table, 'div').filter(node => node.props.role === 'row');
  const deltaRow = rows.find(node => visibleText(node).includes('GreenS Delta-Y'));
  const finalRow = rows.find(node => visibleText(node).includes('HSV6_BT_Final_Y'));
  assert.equal(visibleText(deltaRow), 'GreenS Delta-Y817817');
  assert.equal(visibleText(finalRow), 'HSV6_BT_Final_Y65256530.0');

  const missingData = { ...data, AE_TAG_HSV6_BT_FINAL_Y: undefined };
  const missing = HsYFinalComparisonTable({ tomlData: missingData, source: null,
    finalY: hsYFinalYComparison(missingData, 1621), editing: {} });
  const missingFinalRow = nodesOfType(missing, 'div').find(node => node.props.role === 'row' && visibleText(node).includes('HSV6_BT_Final_Y'));
  assert.equal(visibleText(missingFinalRow), 'HSV6_BT_Final_Y--');
});

const fixtureData = {
  ...normalExifData, AE_TAG_CWV: '1000', [normal.MAIN_TARGET_CWV_KEY]: '2000',
  [normal.MTWV_VALUE_KEY]: '1000', AE_TAG_REALBVX1000: '5', AE_TAG_DRV6_B2D: '5', AE_TAG_DRV6_MIDRATIO: '5',
  [normal.HS_MIDDLE_CORR_B2M_KEY]: '5', AE_TAG_HS_EVD: '5', AE_TAG_DRV6_CORR_MIDRATIO: '0',
  AE_TAG_HSV6_BT_Final_Y: '100', AE_TAG_HSV6_MT_Final_Y: '100', AE_TAG_HSV6_DT_Final_Y: '100',
  AE_TAG_NS_STS_CDF: '5', AE_TAG_NS_EVD: '5',
  NS_LOWBND_THD: '40', NS_LOWBND_Y: '100', NS_Y: '100', NS_BrightTone_Y: '100',
};
const areaSource = { bvValues: [0, 10], thdValues: [40, 40], flatSettings: { flatThd: { value: 40 } }, flatProb: { x0: 0, x1: 10, y0: 0, y1: 0 } };
const hsPipeline = loadSelected(chartPath, ['loadFaceLinkTargetCalculator', 'loadHsWeightSource', 'loadHsBrightAreaSource', 'loadHsMiddleAreaSource', 'loadHsDarkAreaSource'], {
  cppGetFieldsAtPath: async (path, prefix) => hsFixture(path === 'base' ? '' : path).groups.get(prefix) ?? [],
  loadFaceFbtSource: async () => ({ ...source, cwrBounds: { low: 0, high: 5000 } }),
  loadMainTargetThreshold: async () => ['BV', 'Base', 'Exp'].map((label, i) => ({ label, values: [String([0, 50, 0][i])] })),
  loadMainTargetMidCurve: async () => null,
  loadNsLowBndBounds: async path => path.startsWith('ns-dt-')
    ? { low: Number(path.slice(6)), limit: 280 } : { low: 0, limit: 1000 },
  loadNsProbabilityCurveSource: async () => ({ bv: { x0: 0, x1: 10, y0: 512, y1: 512 }, cdf: { x0: 0, x1: 10, y0: 1024, y1: 1024 } }),
  loadNsNorTSource: async () => areaSource, loadNsBTSource: async () => areaSource,
});

async function hsSources(path) {
  return Promise.all([hsPipeline.loadHsWeightSource(path), hsPipeline.loadHsBrightAreaSource(path), hsPipeline.loadHsMiddleAreaSource(path), hsPipeline.loadHsDarkAreaSource(path)]);
}
function hsCardFormula([weight, ...areas]) {
  const wet = tone => normal.interpolateHsWeightSource(weight, normal.hsWeightChannelIndex(tone), 5, 5, 5);
  return normal.calculateParameterNormalTargetFormula({
    mainTarget: 100, mainWeight: wet('target'),
    hsTargets: areas.map(area => 1000 * normal.interpolateHsAreaSource(area, 5, 5) / 100),
    hsWeights: ['bright', 'middle', 'dark'].map(wet), nsTarget: 400, nsProb: 512,
  });
}

test('HS interpolated six-term values and directory Normal_new share full precision', async () => {
  const sources = await hsSources('base');
  const formula = hsCardFormula(sources);
  for (const [tone, target, weight] of [['BT', 130, 335], ['MT', 230, 235], ['DT', 330, 135]]) {
    assert.equal(sourceValue(formula, `HS_${tone}_Tar`).value, target);
    assert.equal(sourceValue(formula, `HS_${tone}_Wt`).value, weight);
    assert.match(sourceValue(formula, `HS_${tone}_Tar`).source, /Area THD.*interp.*Final_Y/);
    assert.match(sourceValue(formula, `HS_${tone}_Wt`).source, /HS Weight.*interp/);
  }
  close(sourceValue(formula, 'HS_Tar').value, 142150 / 705);
  assert.equal(sourceValue(formula, 'HS_Wt').value, 705);
  close(formula.finalTarget, ((100 * 435 + 142150) / 1140 + 400) / 2);
  const calculate = await hsPipeline.loadFaceLinkTargetCalculator('base');
  const result = calculate(fixtureData, 'AE_TAG_REALBVX1000');
  assert.equal(result.normal.calculated, formula.finalTarget);
  const metrics = loadSelected('../src/views/mtk/isp6s/TablePane/imageTableMetrics.ts', ['deltaEv', 'formatDeltaEv']);
  const { imageFaceTargetValues, imageTableFormulaAlias } = loadSelected('../src/views/mtk/isp6s/TablePane/TablePane.tsx', ['imageFaceTargetValues', 'imageTableFormulaAlias'], metrics);
  const values = imageFaceTargetValues(result);
  assert.equal(values.normalCwr, '294(281)');
  assert.equal(imageTableFormulaAlias('Normal_old', values, true), '294');
  assert.equal(imageTableFormulaAlias('Normal_new', values, true), '281');
  const noMainCwv = { ...fixtureData };
  delete noMainCwv[normal.MAIN_TARGET_CWV_KEY];
  assert.ok(Number.isNaN(calculate(noMainCwv, 'AE_TAG_REALBVX1000').normal.calculated), 'MainT cannot borrow the Face CWV fallback');
  const hsFallback = { ...fixtureData };
  delete hsFallback.AE_TAG_CWV;
  close(calculate(hsFallback, 'AE_TAG_REALBVX1000').normal.calculated, ((100 * 435 + 2 * 142150) / 1140 + 800) / 2);
  const noFile = await hsPipeline.loadFaceLinkTargetCalculator(null);
  assert.ok(Number.isNaN(noFile(fixtureData, 'AE_TAG_REALBVX1000').normal.calculated));
});

for (const edit of ['bright', 'middle', 'dark', 'weight']) {
  test(`editing HS ${edit} updates draft/card and applied list Normal_new while preserving Normal_old`, async () => {
    const original = await hsSources('base');
    const baseline = hsCardFormula(original);
    const draft = hsFixture(edit).draft;
    const projected = [normal.previewHsWeightSourceFromDraft(original[0], draft), ...original.slice(1).map(area => normal.previewHsAreaSourceFromDraft(area, draft))];
    const updated = hsCardFormula(projected);
    assert.notEqual(updated.finalTarget, baseline.finalTarget);
    assert.equal(hsCardFormula(original).finalTarget, baseline.finalTarget, 'preview does not mutate loaded sources');
    const calculate = await hsPipeline.loadFaceLinkTargetCalculator(edit);
    const before = (await hsPipeline.loadFaceLinkTargetCalculator('base'))(fixtureData, 'AE_TAG_REALBVX1000');
    const after = calculate(fixtureData, 'AE_TAG_REALBVX1000');
    close(after.normal.calculated, updated.finalTarget);
    assert.equal(after.normal.exif, before.normal.exif);
    const reverted = [normal.previewHsWeightSourceFromDraft(original[0], hsFixture().draft), ...original.slice(1).map(area => normal.previewHsAreaSourceFromDraft(area, hsFixture().draft))];
    assert.equal(hsCardFormula(reverted).finalTarget, baseline.finalTarget);
  });
}

test('HS area axis drafts recompute interpolation and same-line tokens stay independent', async () => {
  const [, area] = await hsSources('base');
  const lines = hsFixture().draft.split('\n');
  lines[area.rowHeaderFields[1].line - 1] = '20,';
  const updated = normal.previewHsAreaSourceFromDraft(area, lines.join('\n'));
  assert.equal(normal.interpolateHsAreaSource(updated, 5, 5), 12);
  assert.equal(normal.interpolateHsAreaSource(area, 5, 5), 13);
  const first = field('[0][3][1][28][0].0', 10, 0), second = { ...field('[0][3][1][28][0].1', 12, 1), line: 1 };
  const inline = { ...area, fields: [first, second], rowHeaderFields: [], columnHeaderFields: [], valueFields: [[first, second]], values: [[10, 12]] };
  assert.deepEqual(normal.previewHsAreaSourceFromDraft(inline, '14, 18,').values, [[14, 18]]);
});

test('HS Weight BV/B2D/Mid axis drafts change the same trilinear interpolation used by Normal Target', async () => {
  const [weight] = await hsSources('base');
  const interpolate = entry => normal.interpolateHsWeightSource(entry, normal.hsWeightChannelIndex('bright'), 5, 5, 5);
  assert.equal(interpolate(weight), 335);
  for (const [entry, expected] of [[weight.bvAxisFields[1], 325], [weight.drB2dFields[0][1], 332.5], [weight.midAxisFields[1], 332.5]]) {
    const lines = hsFixture().draft.split('\n');
    lines[entry.line - 1] = '20,';
    assert.equal(interpolate(normal.previewHsWeightSourceFromDraft(weight, lines.join('\n'))), expected);
    assert.equal(interpolate(weight), 335);
  }
  assert.equal(normal.previewHsWeightSourceFromDraft(weight, hsFixture().draft), weight, 'unchanged drafts retain the loaded object');
});

test('HS and NS keep source identity across temporary draft revisions but isolate a different file', () => {
  const parsed = ts.createSourceFile(chartPath, readFileSync(new URL(chartPath, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'sourceIdentity') callback = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(callback);
  const identity = new Function('filePath', 'sourceBasePath', 'sourceRevision', 'tab', 'isFaceTab', 'sourceEditor', `return (${callback.getText(parsed)})();`);
  const original = identity('AE.cpp', 'AE.cpp', 0, 'HS', false);
  assert.equal(identity('temp.cpp', 'AE.cpp', 1, 'HS', false), original);
  assert.equal(identity('temp.cpp', 'AE.cpp', 0, 'HS', false), original, 'pending temp write must preserve HS state too');
  assert.equal(identity('temp.cpp', 'AE.cpp', 2, 'HS', false), original);
  const nsOriginal = identity('AE.cpp', 'AE.cpp', 0, 'NS', false);
  assert.equal(identity('temp.cpp', 'AE.cpp', 1, 'NS', false), nsOriginal);
  assert.equal(identity('temp.cpp', 'AE.cpp', 0, 'NS', false), nsOriginal);
  assert.notEqual(identity('other.cpp', 'other.cpp', 0, 'NS', false), nsOriginal);
  assert.notEqual(identity('other.cpp', 'other.cpp', 0, 'HS', false), original);
  assert.notEqual(identity('AE.cpp', 'AE.cpp', 0, 'MainT', false), identity('temp.cpp', 'AE.cpp', 1, 'MainT', false));
});

test('HS Weight BV edits retain row reconciliation keys and do not restart resize subscriptions', async () => {
  const [source] = await hsSources('base');
  const dependencies = [];
  const { HsWeightGrid, previewHsWeightSourceTarget } = loadSelected(chartPath, ['HsWeightGrid', 'previewHsWeightSourceTarget'], {
    useRef: () => ({ current: null }), useState: value => [value, () => {}],
    useLayoutEffect: (_, deps) => { dependencies.push(deps); }, Fragment: 'fragment', HsWeightEditableCell: 'HsWeightEditableCell',
  });
  const selected = { bvIndexes: new Set(), midIndexes: new Set(), drIndexesByBv: new Map() };
  const render = value => HsWeightGrid({ source: value, selected, editable: true });
  const rowKeys = tree => nodesOfType(tree, 'div').filter(node => node.props.children?.[0]?.props?.title === 'BV').map(node => node.key);
  const before = render(source);
  const after = render(previewHsWeightSourceTarget(source, { kind: 'bv', bvIndex: 0 }, '250'));
  assert.equal(rowKeys(before).length, 2);
  assert.deepEqual(rowKeys(after), rowKeys(before), 'typing a BV value must not replace that group of inputs');
  assert.deepEqual(dependencies[0], dependencies[1], 'numeric edits must not disconnect and reattach the layout observer');
});

test('HS Weight save tracks all axes/channels, focused previews, committed edits and saved state', async () => {
  const [source] = await hsSources('base');
  const saved = hsFixture().draft;
  const api = loadSelected(chartPath, [
    'hsWeightHasUnsavedChanges', 'previewHsWeightSourceTarget', 'getHsWeightTargetField', 'replaceHsWeightCellInSourceText',
  ]);
  assert.equal(api.hsWeightHasUnsavedChanges(source, saved, saved), false);
  assert.equal(api.hsWeightHasUnsavedChanges(null, saved, saved), false);
  assert.equal(api.hsWeightHasUnsavedChanges(source, saved, null), false);
  assert.equal(api.hsWeightHasUnsavedChanges(source, saved + '\n// another card edit', saved), false);
  const targets = [
    { kind: 'bv', bvIndex: 0 }, { kind: 'dr', bvIndex: 0, drIndex: 0 }, { kind: 'mid', midIndex: 0 },
    ...[0, 1, 2, 3].map(channelIndex => ({ kind: 'value', bvIndex: 0, drIndex: 0, midIndex: 0, channelIndex })),
  ];
  for (const target of targets) {
    const field = api.getHsWeightTargetField(source, target);
    const preview = api.previewHsWeightSourceTarget(source, target, '999');
    assert.equal(api.hsWeightHasUnsavedChanges(preview, saved, saved), true, `${target.kind}: focused preview enables Save`);
    const committed = api.replaceHsWeightCellInSourceText(saved, source, field, '999');
    assert.ok(committed);
    assert.equal(api.hsWeightHasUnsavedChanges(source, committed, saved), true);
    const current = normal.previewHsWeightSourceFromDraft(source, committed);
    assert.equal(api.hsWeightHasUnsavedChanges(current, committed, committed), false, 'successful save clears dirty state');
    const reverted = api.previewHsWeightSourceTarget(preview, target, field.value);
    assert.equal(api.hsWeightHasUnsavedChanges(reverted, saved, saved), false);
  }
});

function nsFixture() {
  const text = chartDeclarations();
  const names = [...text.matchAll(/^(?:export )?const (NS_\w+_PATH) =/gm)].map(match => match[1]);
  const paths = loadSelected(chartPath, names);
  const groups = new Map(), fields = [], lines = [];
  for (const name of names) {
    const path = paths[name];
    let values = [name.includes('Y1') ? 1024 : name.includes('X1') || name.includes('BRIGHTEST') ? 10
      : name.includes('LIMIT') ? 1000 : name.includes('DARK_Y') ? 100
      : name.includes('FLAT_THD') ? 80 : name.includes('NS_PCNT') ? 20 : name.includes('LOWBND_THD') ? 40 : 0];
    if (name === 'NS_NORT_BV_PATH') values = [0, 10];
    if (name === 'NS_NORT_THD_PATH') values = [40, 80];
    if (name === 'NS_BT_THD_PATH') values = [60, 100];
    if (name === 'NS_NORT_NS_EN_PATH') values = [25, 75];
    const line = lines.length + 1;
    const entries = values.map((value, index) => ({
      path: values.length > 1 ? `${path}.${index}` : path,
      value: String(value), line, index: fields.length + index,
      column_start: values.slice(0, index).join(', ').length + (index ? 2 : 0),
      column_end: values.slice(0, index).join(', ').length + (index ? 2 : 0) + String(value).length,
    }));
    groups.set(path, entries); fields.push(...entries); lines.push(values.join(', ') + ',');
  }
  return { groups, fields, draft: lines.join('\n') };
}

test('NS loaders separate shared flat probability from BT sky probability and use EVD/BV independently', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsNorTSource', 'loadNsBTSource', 'calculateNsAreaComputation'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
  });
  const nort = await api.loadNsNorTSource('AE.cpp'), bt = await api.loadNsBTSource('AE.cpp');
  assert.equal(bt.flatProb.fields.y1.path, '[0][3][1].37');
  assert.equal(bt.skyProb.fields.y1.path, '[0][3][1].46');
  assert.deepEqual(bt.flatProb, nort.flatProb);
  assert.equal(nort.skyProb, undefined);
  const normalValue = api.calculateNsAreaComputation(nort, 7.5, 2.5);
  assert.equal(normalValue.interpolatedThd, 70);
  assert.equal(normalValue.finalThd, 72.5);
  const bright = api.calculateNsAreaComputation(bt, 7.5, 2.5);
  assert.equal(bright.interpolatedThd, 90);
  assert.equal(bright.interpolatedProb, 256, 'flat probability uses NS_EVD=2.5');
  assert.equal(bright.interpolatedSkyProb, 768, 'sky probability uses BV=7.5');
  assert.equal(bright.flatMixedThd, 87.5);
  assert.equal(bright.finalThd, 81.875, 'sky stage consumes the flat-mixed value, without rounding');
});

test('NS BT Skysup display loads the exact .42 scalar as raw text without numeric filtering', async () => {
  const fixture = nsFixture();
  for (const value of ['0', '1', 'MTRUE', 'MFALSE', '0x01', '"SKY_PROFILE"']) {
    const field = { ...fixture.groups.get('[0][3][1].42')[0], value };
    const api = loadSelected(chartPath, ['loadNsBTSource'], {
      cppGetFieldsAtPath: async (_, path) => path === '[0][3][1].42' ? [field] : fixture.groups.get(path) ?? [],
    });
    const source = await api.loadNsBTSource('AE.cpp');
    assert.equal(source.skySuppressionField.value, value);
    assert.equal(source.skySuppressionField.path, '[0][3][1].42');
    assert.equal(source.fields.some(entry => entry.path === '[0][3][1].42'), false,
      'raw display-only field must not change numeric token ordinals');
    const render = nsDtHarness('NsNorTAreaCard');
    const tree = render({ tone: 'bt', source, bvValue: '5', nsEvdValue: '5' });
    const cell = nodesOfType(tree, 'ScalarCell').find(node => node.props.ariaLabel === '[0][3][1].42');
    assert.ok(cell);
    assert.equal(cell.props.value, value);
    assert.equal(cell.props.title, undefined, 'raw value cannot produce a hover preview');
    assert.equal(cell.props.editable, false, 'editing requires a source draft callback');
    assert.match(visibleText(tree), /NS SKY BV Probns_skysup_en/);
    assert.equal(field.value, value);
  }
});

test('NS BT missing .42 cannot borrow .43 or a nested field, and parser refresh updates its text', async () => {
  const fixture = nsFixture();
  let fields = [{ ...fixture.groups.get('[0][3][1].42')[0], path: '[0][3][1].42.0', value: 'MTRUE' }];
  const api = loadSelected(chartPath, ['loadNsBTSource'], {
    cppGetFieldsAtPath: async (_, path) => path === '[0][3][1].42' ? fields : fixture.groups.get(path) ?? [],
  });
  const render = nsDtHarness('NsNorTAreaCard');
  const input = source => nodesOfType(render({ tone: 'bt', source, bvValue: '5', nsEvdValue: '5' }), 'ScalarCell')
    .find(node => node.props.ariaLabel === '[0][3][1].42').props;
  const missing = await api.loadNsBTSource('AE.cpp');
  assert.equal(missing.skySuppressionField, null);
  assert.equal(input(missing).value, '-');
  for (const value of ['MTRUE', 'MFALSE', '0']) {
    fields = [{ ...fixture.groups.get('[0][3][1].42')[0], value }];
    assert.equal(input(await api.loadNsBTSource('AE.cpp')).value, value);
  }
  fields = [];
  assert.equal(input(await api.loadNsBTSource('AE.cpp')).value, '-');
});

test('NS editable flat/sky tables route preview, commit and source jumps to their four curve fields', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsNorTSource', 'loadNsBTSource', 'NsFlatProbabilityTable', 'NsSkyBvTable'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
    NsProbabilityTableValueCell: 'ProbabilityCell', EditableNumberTableCell: 'Cell',
  });
  const Cell = loadSelected(chartPath, ['NsProbabilityTableValueCell'], { EditableNumberTableCell: 'Cell' }).NsProbabilityTableValueCell;
  const normal = await api.loadNsNorTSource('AE.cpp'), bright = await api.loadNsBTSource('AE.cpp');
  for (const [component, curve, source, paths, sourceLabel] of [
    [api.NsFlatProbabilityTable, normal.flatProb, normal, ['.34', '.36', '.35', '.37'], 'NS.NorT'],
    [api.NsFlatProbabilityTable, bright.flatProb, bright, ['.34', '.36', '.35', '.37'], 'NS.BT'],
    [api.NsSkyBvTable, bright.skyProb, bright, ['.43', '.45', '.44', '.46'], 'NS.BT'],
  ]) {
    const jumps = [], previews = [], commits = [];
    const props = { curve, sourceFields: source.fields, sourceLabel, editable: true, onSourceJump: (...args) => jumps.push(args),
      onCellPreview: (...args) => previews.push(args), onCellCommit: (...args) => { commits.push(args); return true; } };
    const tree = component(props);
    const inputs = nodesOfType(tree, 'ProbabilityCell').map(node => Cell(node.props));
    assert.equal(inputs.length, 4);
    for (const input of inputs) for (const focused of [false,true]) {
      const style = input.props.frameStyle({ focused });
      assert.equal(style.background, 'transparent');
      assert.equal(style.color, 'inherit');
    }
    assert.deepEqual(inputs.map(input => input.props.value), [curve.x0, curve.x1, curve.y0, curve.y1].map(String));
    for (const [i, input] of inputs.entries()) {
      assert.equal(input.props.editable, true);
      input.props.onPreview(String(i + 100));
      assert.equal(input.props.onCommit(String(i + 100)), true);
      input.props.onSourceJump(input.props.value);
    }
    assert.deepEqual(previews, ['x0','x1','y0','y1'].map((fieldId, i) => [fieldId, String(i + 100)]));
    assert.deepEqual(commits, previews);
    assert.deepEqual(jumps.map(jump => jump[1].paths[0]), paths.map(path => `[0][3][1]${path}`));
    for (const [i, jump] of jumps.entries()) {
      assert.ok(jump[0].startsWith(`${sourceLabel}.`));
      const field = source.fields.find(field => field.path === `[0][3][1]${paths[i]}`);
      assert.equal(jump[2].selection.line, field.line);
      assert.equal(jump[2].selection.value, inputs[i].props.value);
    }
    const missing = component({ ...props, curve: { ...curve, fields: { ...curve.fields, x0: null } } });
    const missingCell = Cell(nodesOfType(missing, 'ProbabilityCell')[0].props);
    assert.equal(missingCell.props.onSourceJump, undefined);
    assert.equal(missingCell.props.editable, false);
  }
});

test('NS Skysup edits preserve source delimiters/comments, support boolean/macros/strings and reject expressions', () => {
  const api = loadSelected(chartPath, ['replaceNsSkySuppressionValue', 'locateNsSkySuppressionToken', 'isNsSourceScalarText']);
  const text = '/* 中文 */ true, 1024, 0, // true must remain\r';
  const start = new TextEncoder().encode('/* 中文 */ ').length;
  const field = { path: '[0][3][1].42', value: 'true', line: 1, index: 42, column_start: start, column_end: start + 4 };
  for (const value of ['false', 'MFALSE', '0', '1', '"SKY_PROFILE"']) {
    const result = api.replaceNsSkySuppressionValue(text, field, value);
    assert.equal(result.text, text.replace('true,', `${value},`));
    assert.equal(result.field.value, value);
    assert.equal(result.field.column_start, start);
    assert.equal(result.field.column_end, start + new TextEncoder().encode(value).length);
    assert.equal(api.locateNsSkySuppressionToken(result.text, result.field).value, value);
  }
  for (const invalid of ['', 'true,false', 'true;}', 'x + 1', '"unterminated', 'a\nb']) {
    assert.equal(api.isNsSourceScalarText(invalid), false);
    assert.equal(api.replaceNsSkySuppressionValue(text, field, invalid), null);
  }
  assert.equal(api.replaceNsSkySuppressionValue('false, false,', { ...field, value: 'false', column_start: 999 }, 'true'), null,
    'ambiguous changed coordinates cannot replace a guessed token');
});

test('NS raw Skysup draft changes participate in dirty/save state and do not shift neighboring numeric edits', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsBTSource', 'previewNsNorTSourceFromDraft', 'nsTableHasUnsavedChanges',
    'replaceNsNorTCellInSourceText'], { cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [] });
  const initial = await api.loadNsBTSource('AE.cpp');
  const raw = { ...initial.skySuppressionField, value: 'true', column_start: 0, column_end: 4 };
  const lines = fixture.draft.split('\n'); lines[raw.line - 1] = 'true,';
  const saved = lines.join('\n');
  const source = { ...initial, skySuppressionField: raw };
  assert.equal(api.nsTableHasUnsavedChanges(source, saved, saved), false);
  lines[raw.line - 1] = 'false,';
  const draft = lines.join('\n');
  const projected = api.previewNsNorTSourceFromDraft(source, draft);
  assert.equal(projected.skySuppressionField.value, 'false');
  assert.equal(api.nsTableHasUnsavedChanges(projected, draft, saved), true);
  assert.equal(api.nsTableHasUnsavedChanges(projected, draft, draft), false);
  const numeric = { ...source.skyProb.fields.x0, line: 1, column_start: 3, column_end: 7, index: 43, value: '1024' };
  const sameLine = { ...source, fields: [numeric], skySuppressionField: { ...raw, line: 1, value: '0', column_end: 1 } };
  assert.equal(api.replaceNsNorTCellInSourceText('0, 1024, // leave this', sameLine, numeric, '512'), '0, 512, // leave this');
  assert.equal(api.replaceNsNorTCellInSourceText('true, 1024, // leave this', { ...sameLine, skySuppressionField: { ...raw, line: 1 } }, numeric, '512'),
    'true, 512, // leave this');
});

test('NS raw scalar editor validates input, cancels Escape without blur commit and commits a boolean', () => {
  const { isNsSourceScalarText } = loadSelected(chartPath, ['isNsSourceScalarText']);
  const render = nsDtHarness('EditableNumberTableCell');
  const previews = [], commits = [];
  const props = { value: 'true', editable: true, ariaLabel: 'skysup', validateValue: isNsSourceScalarText,
    inputMode: 'text', frameStyle: () => ({}), inputStyle: () => ({}),
    onPreview: value => previews.push(value), onCommit: value => { commits.push(value); return true; } };
  const input = () => nodesOfType(render(props), 'input')[0].props;
  input().onChange({ target: { value: 'false' } });
  const draft = input();
  assert.equal(draft.value, 'false'); assert.equal(draft.title, undefined);
  draft.onKeyDown({ key: 'Escape', preventDefault() {}, currentTarget: { blur: () => draft.onBlur() } });
  assert.deepEqual(commits, []); assert.equal(input().value, 'true');
  input().onChange({ target: { value: 'false' } }); input().onBlur();
  assert.deepEqual(commits, ['false']);
  input().onChange({ target: { value: 'false, 1' } }); input().onBlur();
  assert.deepEqual(commits, ['false'], 'a delimiter cannot modify another scalar');
});

test('NS EVD Darkest reads/edits/jumps to scalar .33 and Brightest to .32, preserving the other column', async () => {
  const fixture = nsFixture(), lines = fixture.draft.split('\n');
  for (const [path, value] of [['[0][3][1].33', '120'], ['[0][3][1].32', '360']]) {
    const entry = fixture.groups.get(path)?.[0];
    assert.ok(entry, `required scalar ${path}`);
    entry.value = value; entry.column_end = entry.column_start + value.length;
    lines[entry.line - 1] = `${value},`;
  }
  fixture.draft = lines.join('\n');
  const queries = [];
  const api = loadSelected(chartPath, [
    'loadNsNorTSource', 'previewNsNorTSourceFromDraft', 'nsTableHasUnsavedChanges', 'NsNorTEvdDefineTable',
  ], {
    cppGetFieldsAtPath: async (_, path) => { queries.push(path); return fixture.groups.get(path) ?? []; },
    EditableNumberTableCell: 'Cell',
  });
  const source = await api.loadNsNorTSource('AE.cpp');
  assert.deepEqual(source.nsEvdIntervalValues, [120, 360]);
  assert.deepEqual(source.nsEvdIntervalFields.map(field => field.path), ['[0][3][1].33', '[0][3][1].32']);
  assert.equal(queries.includes('[0][3][1].5') || queries.includes('[0][3][1].6'), false);
  let draft = fixture.draft;
  const jumps = [];
  const render = nsDtHarness('NsNorTAreaCard');
  const props = { source, bvValue: '5', nsEvdValue: '5', nsNormalFinalThdValue: '120', sourceDraftText: draft,
    onSourceDraftTextChange: value => { draft = value; return true; }, onSourceJump: (...args) => jumps.push(args) };
  const cells = () => nodesOfType(api.NsNorTEvdDefineTable(nodesOfType(render(props), 'EvdDefine')[0].props), 'Cell');
  for (const cell of cells()) {
    assert.equal(cell.props.frameStyle({focused:false}).background,'transparent');
    assert.equal(cell.props.frameStyle({focused:true}).color,'inherit');
  }
  assert.deepEqual(cells().map(cell => [cell.props.ariaLabel, cell.props.value]), [
    ['[0][3][1].33', '120'], ['[0][3][1].32', '360'],
  ]);
  for (const cell of cells()) cell.props.onSourceJump(cell.props.value);
  assert.deepEqual(jumps.map(jump => jump[1].paths), [['[0][3][1].33'], ['[0][3][1].32']]);
  cells()[0].props.onPreview('180');
  assert.equal(cells()[0].props.onCommit('180'), true);
  let projected = api.previewNsNorTSourceFromDraft(source, draft);
  assert.deepEqual(projected.nsEvdIntervalValues, [180, 360]);
  props.source = projected; props.sourceDraftText = draft;
  assert.equal(cells()[1].props.onCommit('480'), true);
  projected = api.previewNsNorTSourceFromDraft(source, draft);
  assert.deepEqual(projected.nsEvdIntervalValues, [180, 480]);
  assert.deepEqual(projected.nsEvdDefineValues, source.nsEvdDefineValues, 'unrelated .23 fields must stay unchanged');
  assert.equal(api.nsTableHasUnsavedChanges(projected, draft, fixture.draft), true);
  assert.equal(api.nsTableHasUnsavedChanges(projected, draft, draft), false);
  assert.deepEqual(source.nsEvdIntervalValues, [120, 360], 'parser snapshot remains immutable');
});

test('missing NS EVD .33/.32 stays unavailable instead of using old .5/.6 or the opposite column', async () => {
  const fixture = nsFixture();
  for (const missing of ['[0][3][1].33', '[0][3][1].32']) {
    const api = loadSelected(chartPath, ['loadNsNorTSource', 'NsNorTEvdDefineTable'], {
      cppGetFieldsAtPath: async (_, path) => path === missing ? [] : fixture.groups.get(path) ?? [],
      EditableNumberTableCell: 'Cell',
    });
    const source = await api.loadNsNorTSource('AE.cpp');
    const index = missing.endsWith('.33') ? 0 : 1;
    assert.equal(source.nsEvdIntervalFields[index], null);
    assert.ok(Number.isNaN(source.nsEvdIntervalValues[index]));
    const render = nsDtHarness('NsNorTAreaCard');
    const props = nodesOfType(render({ source, bvValue: '5', nsEvdValue: '5', sourceDraftText: fixture.draft,
      onSourceDraftTextChange() {} }), 'EvdDefine')[0].props;
    const cells = nodesOfType(api.NsNorTEvdDefineTable(props), 'Cell');
    assert.equal(cells[index].props.ariaLabel, missing);
    assert.equal(cells[index].props.value, '', 'missing numeric field is blank and read-only');
    assert.equal(cells[index].props.editable, false);
    assert.equal(cells[1 - index].props.editable, true);
  }
});

test('NS two-stage mixing handles zero/full probabilities and rejects missing active inputs', () => {
  const { calculateNsAreaComputation: calculate } = loadSelected(chartPath, ['calculateNsAreaComputation']);
  const curve = prob => ({ x0: 0, x1: 10, y0: prob, y1: prob });
  const source = { bvValues: [0, 10], thdValues: [800, 1000], flatSettings: { flatThd: { value: 200 } } };
  for (const [flat, sky, expected] of [[0, 0, 900], [0, 1024, 200], [1024, 0, 200], [512, 256, 462.5]]) {
    const input = { ...source, flatProb: curve(flat), skyProb: curve(sky) };
    assert.equal(calculate(input, 5, 2).finalThd, expected, `flat=${flat}, sky=${sky}`);
  }
  const input = { ...source, flatProb: curve(512), skyProb: curve(256) };
  for (const [area, bv, evd] of [
    [null, 5, 2], [input, NaN, 2], [input, 5, NaN],
    [{ ...input, flatProb: { ...curve(512), x1: 0 } }, 5, 2],
    [{ ...input, skyProb: { ...curve(256), y1: NaN } }, 5, 2],
    [{ ...input, flatSettings: { flatThd: { value: NaN } } }, 5, 2],
  ]) assert.ok(Number.isNaN(calculate(area, bv, evd).finalThd));
  assert.equal(calculate({ ...input, flatSettings: { flatThd: { value: 0 } } }, 5, 2).finalThd, 337.5);
});

test('NS shared field previews update both areas while keeping committed tokens available for Escape', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, [
    'loadNsNorTSource', 'loadNsBTSource', 'previewNsNorTSourceFromDraft', 'calculateNsAreaComputation',
    'replaceNsNorTCellInSourceText',
  ], { cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [] });
  const nort = await api.loadNsNorTSource('AE.cpp'), bt = await api.loadNsBTSource('AE.cpp');
  const originals = structuredClone([nort, bt]);
  const preview = { field: nort.flatProb.fields.y1, value: '512' };
  const normalPreview = api.previewNsNorTSourceFromDraft(nort, fixture.draft, preview);
  const brightPreview = api.previewNsNorTSourceFromDraft(bt, fixture.draft, preview);
  assert.equal(normalPreview.flatProb.y1, 512);
  assert.equal(brightPreview.flatProb.y1, 512);
  assert.equal(normalPreview.flatProb.fields.y1.value, '1024', 'focused input must still be cancellable');
  assert.equal(brightPreview.skyProb.y1, 1024, 'shared flat probability cannot overwrite sky probability');
  assert.equal(api.calculateNsAreaComputation(brightPreview, 7.5, 2.5).finalThd, 82.1875);
  assert.equal(api.previewNsNorTSourceFromDraft(nort, fixture.draft), nort, 'cancel returns to committed source');
  const draft = api.replaceNsNorTCellInSourceText(fixture.draft, nort, preview.field, preview.value);
  for (const source of [nort, bt]) {
    const committed = api.previewNsNorTSourceFromDraft(source, draft);
    assert.equal(committed.flatProb.y1, 512);
    assert.equal(committed.flatProb.fields.y1.value, '512');
  }
  const flatPreview = { field: bt.flatSettings.flatThd.field, value: '20' };
  for (const source of [nort, bt]) assert.equal(api.previewNsNorTSourceFromDraft(source, fixture.draft, flatPreview).flatSettings.flatThd.value, 20);
  const onlyNorT = { field: nort.thdFields[0], value: '20' };
  assert.equal(api.previewNsNorTSourceFromDraft(bt, fixture.draft, onlyNorT), bt);
  assert.equal(api.previewNsNorTSourceFromDraft(null, draft, preview), null);
  assert.deepEqual([nort, bt], originals, 'loaded source snapshots are immutable');
});

function chartLocalValue(name, globals) {
  const parsed = ts.createSourceFile(chartPath, readFileSync(new URL(chartPath, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === name) declaration = node;
    ts.forEachChild(node, visit);
  };
  visit(parsed); assert.ok(declaration, name);
  const code = ts.transpileModule(`return ${declaration.initializer.getText(parsed)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function(...Object.keys(globals), code)(...Object.values(globals));
}

test('Night Scene arrows read exact final-THD EXIF keys independently of aliases and interpolated values', () => {
  const api = loadSelected(chartPath, ['NS_TARGET_INPUTS', 'readTomlValue', 'readFirstTomlValue', 'NightSceneTargetCard'], {
    useState: initial => [initial, () => {}], useEffect: () => {},
    useSensors: () => [], useSensor: () => null, PointerSensor: null,
    DndContext: 'Dnd', SortableContext: 'Sort', SortableHsTargetTermCard: 'Term',
    closestCenter: null, rectSortingStrategy: null, ChevronUp24Regular: 'Up', ChevronDown24Regular: 'Down',
  });
  const tomlData = { NS_OE_THD: '999', NS_BrightTone_THD: '888', AE_TAG_NS_NORMAL_FINAL_THD: '2092', AE_TAG_NS_BT_FINAL_THD: '726',
    NS_Y: '2980', NS_BrightTone_Y: '892' };
  const original = structuredClone(tomlData);
  const props = { cwvValue: '435', lowBndBounds: { low: 16, limit: 280 },
    areaComputations: { NorT: { interpolatedThd: 1111, finalThd: 2092.1 }, BT: { interpolatedThd: 741.7, finalThd: 725.9 } } };
  const render = data => api.NightSceneTargetCard({ ...props, inputs: chartLocalValue('nsTargetInputs', { ...api, tomlData: data, useMemo: fn => fn() }) });
  const tree = render(tomlData);
  const term = id => visibleText(nodesOfType(tree, 'Term').find(node => node.props.id === id));
  assert.match(term('NorT'), /NS_OE_THD: 2092 -> 2092\.1/);
  assert.match(term('BT'), /NS_BT_THD: 726 -> 725\.9/);
  assert.match(term('BT'), /THD726Y892/);
  for (const key of ['AE_TAG_NS_NORMAL_FINAL_THD', 'AE_TAG_NS_BT_FINAL_THD']) {
    const missing = { ...tomlData }; delete missing[key];
    assert.match(visibleText(render(missing)), key.includes('NORMAL') ? /NS_OE_THD: - -> 2092\.1/ : /NS_BT_THD: - -> 725\.9/);
  }
  assert.deepEqual(tomlData, original);
});

test('NS area headers keep only the THD comparison and place full calculation in click-only help', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsNorTSource', 'loadNsBTSource'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
  });
  const details = loadSelected('../src/views/mtk/isp6s/ImagePane/NsAreaFormulaDetails.tsx', ['NsAreaFormulaDetails'], {
    useTranslation: () => ({ t }),
  });
  for (const [tone, source, expected] of [
    ['normal', await api.loadNsNorTSource('AE.cpp'), 'NS_OE_THD = NS_Normal_THD'],
    ['bt', await api.loadNsBTSource('AE.cpp'), "NS_BrightTone_THD' = NS_BrightTone_THD"],
  ]) {
    const render = nsDtHarness('NsNorTAreaCard');
    const tree = render({ tone, source, bvValue: '7.5', nsEvdValue: '2.5', nsNormalFinalThdValue: '726' });
    const secondRow = tree.props.children[1];
    assert.ok(!visibleText(secondRow).includes(expected), 'full formulas are hidden in the ordinary header');
    assert.equal(nodesOfType(secondRow, 'FormulaHelpPopover').length, 1);
    const content = details.NsAreaFormulaDetails(nodesOfType(secondRow, 'NsAreaFormulaDetails')[0].props);
    const summaryTables = nodesOfType(content, 'table');
    assert.equal(summaryTables.length, 2);
    assert.equal(nodesOfType(content, 'details')[0].props.open, undefined, 'the long derivation is collapsed initially');
    const rows = nodesOfType(summaryTables[0], 'tr');
    assert.equal(nodesOfType(rows[1], 'td')[0].props.children, '-', 'EXIF has no recorded interpolation value');
    assert.equal(nodesOfType(rows[2], 'td')[1].props.children, '25.0%');
    const processRows = nodesOfType(summaryTables[1], 'tr').slice(1);
    assert.equal(processRows.length, tone === 'bt' ? 5 : 3);
    assert.match(visibleText(processRows[2]), tone === 'bt' ? /90 × \(1 − 0\.25\) \+ 80 × 0\.2587\.5/ : /70 × \(1 − 0\.25\) \+ 80 × 0\.2572\.5/);
    assert.match(visibleText(content), /Pflat = 256 \/ 1024 = 0\.25/);
    assert.match(visibleText(content), /ΔTHD/);
    if (tone === 'bt') {
      assert.match(visibleText(content), /NS_BrightTone_THD' = NS_BrightTone_THD − ΔTHD × P = 90 − \(2\.5\) = 87\.5/);
      assert.match(visibleText(content), /NS_BT_THD = NS_BrightTone_THD' − ΔTHD × P = 87\.5 − \(5\.625\) = 81\.875/);
      assert.equal(nodesOfType(content, 'section').length, 6);
    } else {
      assert.equal(nodesOfType(content, 'section').length, 4);
    }
  }
});

test('NS interpolation explanation matches the real numeric curve for interior, endpoints, reversed and missing nodes', () => {
  const { nsInterpolationTrace: trace } = loadSelected('../src/views/mtk/isp6s/ImagePane/NsAreaFormulaDetails.tsx', ['nsInterpolationTrace']);
  const { interpolateNumericCurve: calculate } = loadSelected(chartPath, ['interpolateNumericCurve']);
  for (const [x, xs, ys] of [
    [-3517, [-4000, -3000], [2016, 2048]], [-3517, [-5000, -2500], [1024, 0]],
    [-3000, [-4000, -3000], [2016, 2048]], [-9000, [-4000, -3000], [2016, 2048]],
    [1000, [-4000, -3000], [2016, 2048]], [4, [10, 0], [100, 0]], [4, [0, 0, 10], [0, 10, 100]],
    [5, [0, NaN, 10], [0, 100, 100]], [5, [2], [30]], [5, [], []], [NaN, [0, 10], [0, 10]],
  ]) {
    const result = calculate(x, xs, ys), explained = trace(x, xs, ys);
    if (Number.isNaN(result)) assert.equal(explained, null);
    else close(explained.result, result);
  }
  const screenshot = trace(-3517, [-4000, -3000], [2016, 2048]);
  close(screenshot.ratio, 0.483); close(screenshot.result, 2031.456);
});

test('shared formula help stays closed until click and mounts detailed content only when open', () => {
  let open = false;
  const { FormulaHelpPopover } = loadSelected('../src/views/mtk/isp6s/ImagePane/FormulaHeader.tsx', ['FormulaHelpPopover'], {
    useState: () => [open, value => { open = value; }], useTranslation: () => ({ t }),
    Popover: 'Popover', PopoverTrigger: 'Trigger', PopoverSurface: 'Surface', Button: 'Button',
    QuestionCircle20Regular: 'Question', Dismiss20Regular: 'Dismiss',
  });
  const render = () => FormulaHelpPopover({ label: 'NS calculation', children: 'full steps' });
  assert.equal(visibleText(render()).includes('full steps'), false);
  const trigger = nodesOfType(render(), 'Button')[0];
  assert.equal(trigger.props['aria-expanded'], false);
  assert.equal(trigger.props.onMouseEnter, undefined);
  render().props.onOpenChange(null, { open: true });
  assert.equal(nodesOfType(render(), 'Button')[0].props['aria-expanded'], true);
  assert.match(visibleText(render()), /full steps/);
  nodesOfType(render(), 'Button')[1].props.onClick();
  assert.equal(visibleText(render()).includes('full steps'), false);
});

test('all five locales provide matching NS calculation help strings', () => {
  const locales = ['zh_CN', 'zh_TW', 'en_US', 'ja_JP', 'tr_TR'];
  const keys = ['details','thd_interpolation','flat_probability','flat_blend','sky_probability','sky_blend','result','endpoint','unavailable','precision',
    'summary','steps_table','step','substitution','table_thd','flat_probability_short','sky_probability_short','endpoint_short','full_details'];
  for (const locale of locales) {
    const resource = JSON.parse(readFileSync(new URL(`../src-tauri/resources/translations/${locale}.json`, import.meta.url), 'utf8'));
    for (const key of keys) assert.ok(resource[`ns_area.${key}`]?.trim(), `${locale}: ${key}`);
    for (const key of ['ns_probability.parameters_title','ns_probability.summary','ns_probability.bv_interpolation','ns_probability.cdf_interpolation','ns_probability.blend',
      'ns_dt.image_exif','ns_dt.parameter']) assert.ok(resource[key]?.trim(), `${locale}: ${key}`);
  }
});

test('NS Probability header compares recorded EXIF with interpolated probability, and help follows edits', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsProbabilityCurveSource'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
  });
  const source = await api.loadNsProbabilityCurveSource('AE.cpp');
  const render = nsDtHarness('NsProbabilityCard');
  let computed;
  const props = { source, bvValue: '2.5', cdfValue: '7.5', probValue: '123', bvProbValue: '100', cdfProbValue: '200',
    sourceDraftText: fixture.draft, onSourceDraftTextChange() {}, onComputedChange: value => { computed = value; } };
  const tree = render(props), summary = tree.props.children[1];
  assert.match(visibleText(summary), /NS Prob:123->192\.0/);
  assert.equal(nodesOfType(summary, 'FormulaHelpPopover').length, 1);
  assert.equal(computed, 192);
  const helpers = loadSelected('../src/views/mtk/isp6s/ImagePane/NsAreaFormulaDetails.tsx', ['nsFormulaNumber','probabilityTrace']);
  const { NsProbabilityFormulaDetails } = loadSelected('../src/views/mtk/isp6s/ImagePane/NsProbabilityFormulaDetails.tsx', ['NsProbabilityFormulaDetails'], {
    ...helpers, useTranslation: () => ({ t }),
  });
  const content = NsProbabilityFormulaDetails(nodesOfType(summary, 'NsProbabilityFormulaDetails')[0].props);
  assert.match(visibleText(content), /256 × 768 \/ 1024192\.0/);
  assert.match(visibleText(content), /EXIF100\.0200\.0123\.0/);
  const table = nodesOfType(tree, 'InterpolationTable')[0];
  table.props.onCellPreview({ curveId: 'bv', fieldId: 'y1' }, '512');
  const updated = render(props);
  assert.match(visibleText(updated.props.children[1]), /NS Prob:123->96\.0/);
  assert.equal(computed, 96);
  assert.equal(props.probValue, '123');
});

test('NS Probability interpolation tables keep eight exact fields and isolate BV and CDF editing', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsProbabilityCurveSource', 'NsProbabilityInterpolationTable'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [], NsProbabilityTableValueCell: 'Cell',
  });
  const Cell = loadSelected(chartPath, ['NsProbabilityTableValueCell'], { EditableNumberTableCell: 'Input' }).NsProbabilityTableValueCell;
  const source = await api.loadNsProbabilityCurveSource('AE.cpp');
  for (const curveId of ['bv', 'cdf']) {
    const previews = [], commits = [], jumps = [];
    const props = { curveId, curve: source[curveId], sourceFields: source.fields, editable: true,
      onCellPreview: (...args) => previews.push(args), onCellCommit: (...args) => { commits.push(args); return true; },
      onSourceJump: (...args) => jumps.push(args) };
    const cells = nodesOfType(api.NsProbabilityInterpolationTable(props), 'Cell').map(cell => Cell(cell.props));
    assert.equal(cells.length, 4);
    for (const [index, fieldId] of ['x0', 'x1', 'y0', 'y1'].entries()) {
      const field = source[curveId].fields[fieldId], cell = cells[index].props;
      assert.equal(cell.value, field.value);
      assert.equal(cell.ariaLabel, `${curveId}.${fieldId}.${field.path}`);
      cell.onPreview('512'); assert.equal(cell.onCommit('512'), true); cell.onSourceJump('512');
      assert.deepEqual(previews[index], [{ curveId, fieldId }, '512']);
      assert.deepEqual(commits[index], previews[index]);
      assert.equal(jumps[index][0], `NS.Probability.${curveId}.${fieldId}`);
      assert.deepEqual(jumps[index][1].paths, [field.path]);
      assert.equal(jumps[index][2].selection.value, '512');
    }
    const missing = nodesOfType(api.NsProbabilityInterpolationTable({ ...props, curve: null }), 'Cell').map(cell => Cell(cell.props));
    assert.ok(missing.every(cell => !cell.props.editable && cell.props.onSourceJump === undefined));
  }
});

test('NS table highlights follow interpolation endpoints while keeping axes separate from data', () => {
  const api = loadSelected(chartPath, ['NsProbabilityInterpolationTable', 'NsFlatProbabilityTable', 'NsSkyBvTable'], {
    NsProbabilityTableValueCell: 'Cell',
  });
  const fields = Object.fromEntries(['x0','x1','y0','y1'].map(id => [id, { path: id, value: '0' }]));
  for (const component of [api.NsProbabilityInterpolationTable, api.NsFlatProbabilityTable, api.NsSkyBvTable]) {
    for (const [x0, x1, input, selected] of [[0,10,-1,[0]], [0,10,0,[0]], [0,10,5,[0,1]], [0,10,10,[1]],
      [0,10,11,[1]], [10,0,5,[0,1]], [10,0,-1,[1]], [0,10,NaN,[]], [0,0,0,[]]]) {
      const tree = component({ curveId: 'bv', curve: { x0, x1, y0: 1024, y1: 0, fields }, currentValue: input, sourceFields: [] });
      const cells = nodesOfType(tree, 'Cell');
      assert.equal(cells.length, 4);
      assert.deepEqual(cells.map(cell => cell.props.axisHeader), [true,true,false,false]);
      assert.deepEqual(cells.map(cell => cell.props.active), [0,1,0,1].map(index => selected.includes(index)), `${component.name}: ${x0}/${x1}/${input}`);
      assert.deepEqual(cells.map(cell => cell.props.fieldId), ['x0','x1','y0','y1']);
    }
  }
});

test('NS current-point labels align stacked rows and fall back to a bounded compact readout', () => {
  const { layoutNsProbabilityPointLabel: layout } = loadSelected(chartPath, ['layoutNsProbabilityPointLabel']);
  const input = { width: 330, axisY: 248, pointX: 150, pointY: 140, axisLabel: 'BV', input: '801', probability: '497.1', obstacles: [] };
  const stacked = layout(input);
  assert.equal(stacked.mode, 'stacked');
  assert.ok(stacked.y + stacked.height < input.pointY);
  const high = layout({ ...input, pointY: 36 });
  assert.equal(high.mode, 'compact');
  assert.equal(high.text, 'BV,P:801,497.1');
  for (const axisLabel of ['BV','CDF','NS_EVD']) for (const width of [180,240,430]) for (const pointX of [16,width/2,width-28]) {
    const label = layout({ ...input, axisLabel, width, pointX, pointY: 25 });
    assert.equal(label.mode, 'compact');
    assert.ok(label.x >= 8 && label.x + label.width <= width-8+.001);
    assert.ok(label.y >= 6 && label.y + label.height < input.axisY);
  }
  const collision = layout({ ...input, obstacles: [{ left: 0, right: 330, top: 80, bottom: 100 }] });
  assert.equal(collision.mode, 'compact', 'an endpoint guide in the first row cannot be covered by stacked text');
  assert.ok(collision.y >= 100);
});

test('BV/CDF parameter values suppress their backgrounds while other NS probability tables keep the theme', () => {
  const { NsProbabilityInterpolationTable } = loadSelected(chartPath, ['NsProbabilityInterpolationTable'], { NsProbabilityTableValueCell: 'Cell' });
  const { NsProbabilityTableValueCell } = loadSelected(chartPath, ['NsProbabilityTableValueCell'], { EditableNumberTableCell: 'Input' });
  const field = { path: 'x0', value: '12', line: 1 };
  const curve = { x0: 12, x1: 20, y0: 1024, y1: 0, fields: { x0: field,x1:field,y0:field,y1:field } };
  const tree = NsProbabilityInterpolationTable({ curveId:'bv',curve,currentValue:12,sourceFields:[],editable:true });
  for (const node of nodesOfType(tree,'Cell')) {
    const cell = NsProbabilityTableValueCell(node.props);
    assert.equal(cell.props.frameStyle({focused:false}).background,'transparent');
    assert.equal(cell.props.frameStyle({focused:true}).background,'transparent');
  }
  const original = NsProbabilityTableValueCell({fieldId:'y0',field,value:1024,ariaLabel:'other',sourceLabel:'NS',sourceFields:[],active:true});
  assert.notEqual(original.props.frameStyle({focused:false}).background,'transparent');
});

test('NS DT summary uses image EXIF on the left and current parameter bounds on the right', () => {
  const render = nsDtHarness('NsDtAreaCard');
  const tree = render({ source: { thdValue: 16, limitValue: 28, darkYValue: 500, fields: [] },
    imageThdValue: '160', imageLimitValue: '280' });
  const summary = tree.props.children[1];
  assert.equal(visibleText(summary.props.children[0]), '图片EXIF: THD 160 / Limit 280');
  assert.equal(visibleText(summary.props.children[1]), '参数: THD 16 / Limit 28');
  assert.deepEqual(summary.props.children[0].props.style, summary.props.children[1].props.style);
  const missing = render({ source: null, imageThdValue: null, imageLimitValue: null });
  assert.match(visibleText(missing.props.children[1]), /图片EXIF: THD - \/ Limit -参数: THD - \/ Limit -/);
});

test('NS DT Dark Y label reads the exact image key independently of metering parameters and aliases', () => {
  const { readTomlValue } = loadSelected(chartPath, ['readTomlValue']);
  const { NsDtLowBndChart } = loadSelected(chartPath, ['NsDtLowBndChart'], {
    useRef: () => ({ current: null }), useId: () => 'dt-y-fixture',
    useState: initial => [initial, () => {}], useLayoutEffect: () => {},
  });
  const render = nsDtHarness();
  for (const [value, expected] of [['68', '68'], ['0', '0'], ['135.5', '135.5'], [undefined, '-'], ['invalid', '-']]) {
    const tomlData = { NS_LOWBND_Y: '999', AE_TAG_NS_DT_Y: value };
    const imageYValue = chartLocalValue('nsDtImageYValue', { tomlData, readTomlValue, useMemo: fn => fn() });
    const props = { source: { thdValue: 160, limitValue: 280, darkYValue: 500, fields: [] },
      imageThdValue: '160', imageLimitValue: '280', imageYValue };
    const chart = () => nodesOfType(render(props), 'Chart')[0].props;
    assert.equal(visibleText(nodesOfType(NsDtLowBndChart(chart()), 'text')[1]), `Dark Y ${expected}`);
    nodesOfType(render(props), 'Param')[0].props.onPreview('250');
    assert.equal(chart().darkY, 250);
    assert.equal(visibleText(nodesOfType(NsDtLowBndChart(chart()), 'text')[1]), `Dark Y ${expected}`);
    assert.equal(tomlData.NS_LOWBND_Y, '999', 'a conflicting legacy alias must not replace the requested label source');
  }
});

test('NS directory application uses both BT stages and preserves recorded EXIF', async () => {
  const fixture = nsFixture();
  const constantProbability = { x0: 0, x1: 10, y0: 1024, y1: 1024 };
  const api = loadSelected(chartPath, ['loadFaceLinkTargetCalculator'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
    loadFaceFbtSource: async () => source,
    loadMainTargetThreshold: async () => null, loadMainTargetMidCurve: async () => null,
    loadHsWeightSource: () => hsPipeline.loadHsWeightSource('base'),
    loadHsBrightAreaSource: () => hsPipeline.loadHsBrightAreaSource('base'),
    loadHsMiddleAreaSource: () => hsPipeline.loadHsMiddleAreaSource('base'),
    loadHsDarkAreaSource: () => hsPipeline.loadHsDarkAreaSource('base'),
    loadNsLowBndBounds: async () => ({ low: 0, limit: 1000 }),
    loadNsProbabilityCurveSource: async () => ({ bv: constantProbability, cdf: constantProbability }),
  });
  const calculate = await api.loadFaceLinkTargetCalculator('AE.cpp');
  const data = { ...fixtureData, AE_TAG_REALBVX1000: '7.5', AE_TAG_NS_EVD: '2.5', NS_Y: '1000000',
    AE_TAG_NS_NORMAL_FINAL_THD: '2092', AE_TAG_NS_BT_FINAL_THD: '726' };
  const original = structuredClone(data);
  assert.equal(calculate(data, 'AE_TAG_REALBVX1000').normal.calculated, 818.75);
  assert.equal(calculate({ ...data, AE_TAG_NS_EVD: '7.5' }, 'AE_TAG_REALBVX1000').normal.calculated, 806.25);
  assert.deepEqual(data, original);
});

test('NS DT uses parameter THD for raw target and clamp, including the screenshot case', () => {
  const { calculateNsTargetTerm: calculate } = loadSelected(chartPath, ['calculateNsTargetTerm']);
  const input = { id: 'DT', thd: '160', y: '68' };
  const before = calculate(432, input, { low: 160, limit: 280 }, null);
  close(before.rawTarget, 432 * 160 / 68);
  assert.equal(before.target, 280);
  const after = calculate(432, input, { low: 16, limit: 280 }, null);
  assert.equal(after.thd, 16, 'EXIF THD cannot overwrite edited parameter');
  close(after.rawTarget, 432 * 16 / 68);
  close(after.target, 101.6470588235294);
  assert.equal(calculate(432, input, { low: 16, limit: 80 }, null).target, 80);
  assert.equal(calculate(1, input, { low: 16, limit: 280 }, null).target, 16);
  assert.equal(calculate(432, input, { low: 0, limit: 280 }, null).target, 0);
  assert.equal(calculate(432, input, { low: 280, limit: 16 }, null).target, 280);
  for (const bounds of [null, { low: NaN, limit: 280 }, { low: 16, limit: NaN }]) {
    assert.ok(Number.isNaN(calculate(432, input, bounds, null).target));
  }
  for (const y of [null, '-', '0', '-1']) {
    assert.ok(Number.isNaN(calculate(432, { ...input, y }, { low: 16, limit: 280 }, null).target));
  }
  assert.equal(calculate(432, { id: 'NorT', thd: '160', y: '68' }, null, { finalThd: 20 }).thd, 20);
});

test('DT draft projection updates threshold and limit before reparse without mutating source', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsDtSource', 'previewNsDtSourceFromDraft', 'replaceSourceFieldInSourceText'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
  });
  const source = await api.loadNsDtSource('AE.cpp');
  assert.equal(api.previewNsDtSourceFromDraft(source, fixture.draft), source);
  const draft = api.replaceSourceFieldInSourceText(fixture.draft, source.fields, source.thdField, '16');
  const updated = api.previewNsDtSourceFromDraft(source, draft);
  assert.equal(updated.thdValue, 16);
  assert.equal(updated.thdField.value, '16');
  assert.equal(source.thdValue, 40);
  const limited = api.replaceSourceFieldInSourceText(draft, source.fields, source.limitField, '280');
  assert.equal(api.previewNsDtSourceFromDraft(source, limited).limitValue, 280);
  assert.equal(api.previewNsDtSourceFromDraft(null, limited), null);
  assert.equal(api.previewNsDtSourceFromDraft(source, null), source);
});

test('Night Scene Target renders edited DT metrics and keeps the larger BT as Max', () => {
  const { NightSceneTargetCard } = loadSelected(chartPath, ['NightSceneTargetCard'], {
    useState: initial => [initial, () => {}], useEffect: () => {},
    useSensors: () => [], useSensor: () => null, PointerSensor: null,
    DndContext: 'Dnd', SortableContext: 'Sort', SortableHsTargetTermCard: 'Term',
    closestCenter: null, rectSortingStrategy: null, ChevronUp24Regular: 'Up', ChevronDown24Regular: 'Down',
  });
  const props = { cwvValue: '432', lowBndBounds: { low: 16, limit: 280 },
    areaComputations: { NorT: { finalThd: 295.6 / 432 * 3056 }, BT: { finalThd: 349.9 / 432 * 896 } },
    inputs: [
      { id: 'NorT', label: 'NorT', thd: '2091', y: '3056', thdLabel: 'NS_OE_THD', yLabel: 'NS_Y' },
      { id: 'BT', label: 'BT', thd: '726', y: '896', thdLabel: 'NS_BT_THD', yLabel: 'NS_BT_Y', targetValue: '350' },
      { id: 'DT', label: 'DT', thd: '160', y: '68', thdLabel: 'NS_LOWBND_THD', yLabel: 'NS_LOWBND_Y', targetValue: '280' },
    ] };
  const tree = NightSceneTargetCard(props);
  const terms = nodesOfType(tree, 'Term');
  assert.match(visibleText(terms.find(term => term.props.id === 'DT')), /101\.6\[16\.0, 280\.0\].*THD16Y68/);
  assert.match(visibleText(terms.find(term => term.props.id === 'DT')), /Inactive/);
  assert.match(visibleText(terms.find(term => term.props.id === 'BT')), /Max/);
  assert.equal(tree.props.children[1].props.children[1].props.children, '349.9', 'DT update need not change total when BT remains largest');
});

test('NS DT applied list calculator shares the parameter threshold while preserving EXIF', async () => {
  const data = { ...fixtureData, AE_TAG_CWV: '432', NS_LOWBND_THD: '160', NS_LOWBND_Y: '68',
    NS_Y: '1000000', NS_BrightTone_Y: '1000000' };
  const original = structuredClone(data);
  const before = (await hsPipeline.loadFaceLinkTargetCalculator('ns-dt-160'))(data, 'AE_TAG_REALBVX1000');
  const after = (await hsPipeline.loadFaceLinkTargetCalculator('ns-dt-16'))(data, 'AE_TAG_REALBVX1000');
  close(before.normal.calculated - after.normal.calculated, (280 - 432 * 16 / 68) / 2);
  assert.equal(after.normal.exif, before.normal.exif);
  assert.deepEqual(data, original);
});

function nsDtHarness(componentName = 'NsDtAreaCard') {
  const slots = [], deps = [];
  let index = 0, dirty = false, effects = [];
  const hooks = {
    useState(initial) {
      const at = index++;
      if (!(at in slots)) slots[at] = initial;
      return [slots[at], value => {
        const next = typeof value === 'function' ? value(slots[at]) : value;
        if (!Object.is(next, slots[at])) { slots[at] = next; dirty = true; }
      }];
    },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useEffect(effect, dependencies) {
      const at = index++;
      if (!deps[at] || dependencies.some((value, i) => !Object.is(value, deps[at][i]))) {
        deps[at] = dependencies; effects.push(effect);
      }
    },
  };
  const { useSourceInputBuffer } = loadSourceInputRuntime(hooks);
  const hasUnsavedChanges = componentName === 'NsProbabilityCard'
    ? loadSelected(chartPath, ['nsTableHasUnsavedChanges']).nsTableHasUnsavedChanges : undefined;
  const component = loadSelected(chartPath, [componentName], { ...hooks, useSourceInputBuffer,
    useMemo: fn => fn(),
    useTranslation: () => ({ t }), FormulaHelpPopover: 'FormulaHelpPopover', NsAreaFormulaDetails: 'NsAreaFormulaDetails',
    NsProbabilityFormulaDetails: 'NsProbabilityFormulaDetails',
    NsProbabilityCurveChart: 'ProbabilityChart',
    NsProbabilityInterpolationTable: 'InterpolationTable',
    ...(componentName === 'NsNorTAreaCard' ? { EditableNumberTableCell: 'ScalarCell' } : {}),
    NsNorTEvdDefineTable: 'EvdDefine',
    Panel: 'Panel', PanelGroup: 'PanelGroup', ResizeHandle: 'ResizeHandle',
    NsNorTParamTable: 'Param', NsDtLowBndChart: 'Chart', ChevronUp24Regular: 'Up', ChevronDown24Regular: 'Down', Code24Regular: 'Code',
  })[componentName];
  return props => {
    let tree;
    for (let turns = 0; turns < 10; turns++) {
      index = 0; dirty = false; effects = []; tree = component(componentName === 'NsProbabilityCard'
        ? { ...props, hasUnsavedChanges } : props);
      effects.forEach(effect => effect());
      if (!dirty) return tree;
    }
    throw new Error('DT component did not settle');
  };
}

test('Escape restores numeric preview without blur committing the cancelled value', () => {
  const render = nsDtHarness('EditableNumberTableCell');
  const previews = [], commits = [];
  const props = { value: '160', editable: true, ariaLabel: 'Dark THD', frameStyle: () => ({}), inputStyle: () => ({}),
    onPreview: value => previews.push(value), onCommit: value => { commits.push(value); return true; }, commitPreviewedValue: true };
  const input = () => nodesOfType(render(props), 'input')[0].props;
  input().onChange({ target: { value: '16' } });
  const editing = input();
  assert.equal(editing.value, '16');
  editing.onKeyDown({ key: 'Escape', preventDefault() {}, currentTarget: { blur: () => editing.onBlur() } });
  assert.deepEqual(commits, []);
  assert.deepEqual(previews, ['16', '160']);
  assert.equal(input().value, '160');
  input().onChange({ target: { value: '32' } });
  input().onBlur();
  assert.deepEqual(commits, ['32'], 'a subsequent ordinary blur still commits');
});

test('DT callbacks propagate focused preview, commit, cancel and parser refresh to live bounds', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, ['loadNsDtSource', 'previewNsDtSourceFromDraft'], {
    cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [],
  });
  const source = await api.loadNsDtSource('AE.cpp');
  const render = nsDtHarness();
  let bounds, draft = fixture.draft;
  const props = { source, sourceDraftText: draft, imageThdValue: '160', imageLimitValue: '280',
    onBoundsChange: value => { bounds = value; }, onSourceDraftTextChange: value => { draft = value; return true; } };
  const cell = (props, label) => nodesOfType(render(props), 'Param').find(node => node.props.label === label).props;
  cell(props, 'Dark THD').onPreview('16');
  render(props);
  assert.equal(bounds.low, 16);
  assert.equal(draft, fixture.draft);
  for (const invalid of ['', '-', '1e', '16oops']) cell(props, 'Dark THD').onPreview(invalid);
  render(props);
  assert.equal(bounds.low, 16, 'partial input cannot become zero or a valid numeric prefix');
  const reparsed = { ...props, source: { ...source } };
  render(reparsed);
  assert.equal(bounds.low, 16, 'earlier parser reply cannot erase focused preview');
  cell(reparsed, 'Dark THD').onPreview('40');
  render(reparsed);
  assert.equal(bounds.low, 40);
  cell(reparsed, 'Dark THD').onPreview('16');
  assert.equal(cell(reparsed, 'Dark THD').onCommit('16'), true);
  assert.notEqual(draft, fixture.draft);
  const committed = { ...props, source: api.previewNsDtSourceFromDraft(source, draft), sourceDraftText: draft };
  render(committed);
  assert.equal(bounds.low, 16);
  cell(committed, 'Up Limit').onPreview('80');
  render(committed);
  assert.deepEqual(bounds, { low: 16, limit: 80 });
  cell(committed, 'Pcnt%').onPreview('500');
  render(committed);
  assert.deepEqual(bounds, { low: 16, limit: 80 }, 'percentile alone cannot invent a new recorded Y');
  render({ ...props, source: null });
  assert.equal(bounds, null);
});

test('NS save covers probability curves and both area tables, including focused previews', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, [
    'loadNsProbabilityCurveSource', 'loadNsNorTSource', 'loadNsBTSource', 'nsTableHasUnsavedChanges',
    'previewNsProbabilitySourceTarget', 'previewNsNorTSourceTarget',
    'getNsProbabilityTargetField', 'getNsNorTTargetField',
    'nsProbabilityPatch', 'replaceNsNorTCellInSourceText',
    'updateNsProbabilitySourceField', 'updateNsNorTSourceTarget',
  ], { cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [] });
  const probability = await api.loadNsProbabilityCurveSource('AE.cpp', { sessionId: 1, revision: 0, text: fixture.draft });
  const normalArea = await api.loadNsNorTSource('AE.cpp');
  const btArea = await api.loadNsBTSource('AE.cpp');
  const saved = fixture.draft;
  const curveTargets = ['bv', 'cdf'].flatMap(curveId => ['x0', 'x1', 'y0', 'y1'].map(fieldId => ({ curveId, fieldId })));
  const areaTargets = source => [
    ...['bv', 'thd'].flatMap(row => source.bvValues.map((_, index) => ({ kind: 'thdTable', row, index }))),
    ...['interval', 'pcnt'].flatMap(row => source.nsEvdDefineFields.map((_, index) => ({ kind: 'evdDefine', row, index }))),
    ...Object.entries(source.flatSettings).filter(([, setting]) => setting.field).map(([id]) => ({ kind: 'flatSetting', id })),
    ...['x0', 'x1', 'y0', 'y1'].map(fieldId => ({ kind: 'flatProb', fieldId })),
    ...(source.skyProb ? ['x0', 'x1', 'y0', 'y1'].map(fieldId => ({ kind: 'skyProb', fieldId })) : []),
  ];
  for (const [source, targets, preview, getField, replace, update] of [
    [probability, curveTargets, api.previewNsProbabilitySourceTarget, api.getNsProbabilityTargetField, (text, source, field, value) => {
      const target = curveTargets.find(target => api.getNsProbabilityTargetField(source, target) === field);
      const transaction = api.nsProbabilityPatch(source, [{ target, value }]);
      return transaction ? sourcePatches.applySourcePatches(text, transaction, transaction.sessionId, transaction.revision) : null;
    },
      (src, target, field, value) => api.updateNsProbabilitySourceField(src, field, value)],
    ...[normalArea, btArea].map(source => [source, areaTargets(source), api.previewNsNorTSourceTarget,
      api.getNsNorTTargetField, api.replaceNsNorTCellInSourceText, api.updateNsNorTSourceTarget]),
  ]) {
    assert.equal(api.nsTableHasUnsavedChanges(source, saved, saved), false);
    assert.equal(api.nsTableHasUnsavedChanges(source, saved + '\n// unrelated', saved), false);
    for (const target of targets) {
      const field = getField(source, target);
      assert.ok(field);
      const value = String(Number(field.value) + 1);
      const pending = preview(source, target, value);
      assert.equal(api.nsTableHasUnsavedChanges(pending, saved, saved), true, JSON.stringify(target));
      const committed = replace(saved, source, field, value);
      assert.ok(committed, `must locate every editable source token: ${JSON.stringify(target)}`);
      assert.equal(api.nsTableHasUnsavedChanges(source, committed, saved), true);
      const current = update(pending, target, field, value);
      assert.equal(api.nsTableHasUnsavedChanges(current, committed, committed), false, 'saving clears all preview metadata');
      assert.equal(api.nsTableHasUnsavedChanges(preview(source, target, field.value), saved, saved), false);
    }
  }
  const secondDefine = normalArea.nsEvdDefineFields[1];
  assert.ok(normalArea.fields.some(field => field.path === secondDefine.path), 'NorT must retain the second same-line percentage field');
  const updated = api.replaceNsNorTCellInSourceText(saved, normalArea, secondDefine, '90');
  assert.equal(updated.split('\n')[secondDefine.line - 1], '25, 90,', 'editing the second percentage must preserve the first token');
  assert.equal(api.nsTableHasUnsavedChanges(null, saved, saved), false);
  assert.equal(api.nsTableHasUnsavedChanges(normalArea, saved, null), false);
  const uniqueThd = api.replaceNsNorTCellInSourceText(saved, normalArea, normalArea.thdFields[0], '99');
  assert.equal(api.nsTableHasUnsavedChanges(btArea, uniqueThd, saved), false, 'NorT-only THD does not dirty BT');
  const sharedBv = api.replaceNsNorTCellInSourceText(saved, normalArea, normalArea.bvFields[0], '2');
  assert.equal(api.nsTableHasUnsavedChanges(normalArea, sharedBv, saved), true);
  assert.equal(api.nsTableHasUnsavedChanges(btArea, sharedBv, saved), true, 'the shared BV axis belongs to both cards');
});

test('NS background parse updates preserve the current input preview and clear it on source removal', async () => {
  const fixture = nsFixture();
  const api = loadSelected(chartPath, [
    'loadNsProbabilityCurveSource', 'loadNsNorTSource', 'previewNsProbabilitySourceTarget', 'previewNsNorTSourceTarget',
  ], { cppGetFieldsAtPath: async (_, path) => fixture.groups.get(path) ?? [] });
  const parsed = ts.createSourceFile(chartPath, chartDeclarations(), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const syncSource = (name, globals) => {
    const declaration = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
    let callback;
    const visit = node => {
      if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'useEffect'
        && node.arguments[0]?.getText(parsed).includes('const preview = cellPreviewRef.current')) callback = node.arguments[0];
      ts.forEachChild(node, visit);
    };
    visit(declaration);
    assert.ok(callback, name);
    const code = ts.transpileModule(`return (${callback.getText(parsed)})();`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    return new Function(...Object.keys(globals), code)(...Object.values(globals));
  };
  for (const [name, source, target, readValue] of [
    ['useNsProbabilityController', await api.loadNsProbabilityCurveSource('AE.cpp'), { curveId: 'cdf', fieldId: 'y1' }, source => source.cdf.y1],
    ['NsNorTAreaCard', await api.loadNsNorTSource('AE.cpp'), { kind: 'flatSetting', id: 'nsPcnt' }, source => source.flatSettings.nsPcnt.value],
  ]) {
    let current;
    const ref = { current: { target, value: '257' } };
    const apply = source => syncSource(name, { source, cellPreviewRef: ref, setSkySuppressionPreview() {},
      setEditableSource: next => { current = next; }, ...api });
    apply({ ...source }); // Previous save's parser result arrives during the next edit.
    assert.equal(readValue(current), 257);
    assert.notEqual(readValue(source), 257, 'loaded source remains immutable');
    ref.current = null;
    apply(source);
    assert.equal(current, source, 'committed or cancelled input no longer overlays new parser data');
    ref.current = { target, value: '258' };
    apply(null);
    assert.equal(current, null);
    assert.equal(ref.current, null, 'a different/removed source cannot inherit the old preview');
  }
});

test('Normal formula comparison retains six parameter paths and both EXIF aggregate sources', () => {
  const { NormalTargetFormula } = loadSelected('../src/views/mtk/isp6s/ImagePane/DerivedTargetFormula.tsx', ['NormalTargetFormula'], {
    useTranslation: () => ({ t }), DerivedTargetFormula: 'DerivedTargetFormula',
  });
  const exif = normal.calculateNormalTargetFormula(normal.readNormalTargetFormulaSource(normalExifData));
  const parameter = normal.calculateParameterNormalTargetFormula({ mainTarget: 100, mainWeight: 435, hsTargets: [130, 230, 330], hsWeights: [335, 235, 135], nsTarget: 400, nsProb: 512 });
  const tree = NormalTargetFormula({ exif, parameter });
  for (const tone of ['BT', 'MT', 'DT']) for (const suffix of ['Tar', 'Wt']) {
    const row = tree.props.sources.find(entry => entry.name === `HS_${tone}_${suffix}`);
    assert.ok(Number.isFinite(row.parameter.value));
    assert.match(row.parameter.source, /interp/);
  }
  assert.equal(tree.props.sources.find(entry => entry.name === 'HS_Tar').exif.source, 'EXIF · AE_TAG_HSV6_HS_TARGET');
  assert.equal(tree.props.sources.find(entry => entry.name === 'HS_Wt').exif.source, 'EXIF · AE_TAG_HSV6_HS_WET');
  const { FACE_LINK_TARGET_IMAGE_KEYS } = loadSelected('../src/views/mtk/isp6s/TablePane/TablePane.tsx', ['FACE_LINK_TARGET_IMAGE_KEYS']);
  for (const key of ['AE_TAG_HSV6_HS_TARGET', 'AE_TAG_HSV6_HS_WET', normal.MAIN_TARGET_CWV_KEY]) assert.ok(FACE_LINK_TARGET_IMAGE_KEYS.includes(key), key);
});

// Execute the actual FaceTabContent declarations before evaluating its JSX props.
// This catches a caller wired to the recorded Normal value despite correct helpers.
function faceTabNormalBindings(metricInputs) {
  const parsed = ts.createSourceFile(chartPath, readFileSync(new URL(chartPath, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const component = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'FaceTabContent');
  assert.ok(component?.body);
  const names = new Set(['normalFormula', 'parameterNormalFormula', 'exifNormalTarget', 'parameterNormalTarget']);
  const statements = component.body.statements.filter(node => ts.isVariableStatement(node)
    && node.declarationList.declarations.some(declaration => ts.isIdentifier(declaration.name)
      ? names.has(declaration.name.text)
      : declaration.name.elements.some(element => element.name?.getText(parsed) === 'rawBackSceneTarget')));
  assert.equal(statements.length, 5);
  const exports = statements.flatMap(statement => statement.declarationList.declarations.flatMap(declaration =>
    ts.isIdentifier(declaration.name) ? [declaration.name.text] : declaration.name.elements.map(element => element.name.getText(parsed))));
  const globals = {
    ...normal, ...chart, ...loadSelected(chartPath, ['parseFiniteNumber']), ...metricInputs,
    currentSource: source,
    normalTargetSource: normal.readNormalTargetFormulaSource({
      AE_TAG_MTV6_MAINT_TARGET: '814', AE_TAG_HSV6_MAINT_WET: '1024', AE_TAG_HSV6_HS_WET: '0', AE_TAG_NS_PROB: '0',
    }),
    normalTargetParameterValues: { mainTarget: 809, mainWeight: 1024, hsTargets: [NaN, NaN, NaN], hsWeights: [0, 0, 0], nsTarget: NaN, nsProb: 0 },
    faceStsSizeValue: String(metricInputs.faceStsSize), faceStsLocValue: String(metricInputs.faceStsLoc),
    fddrValue: String(metricInputs.fddr), fdszValue: String(metricInputs.fdsz), fdszRaValue: String(metricInputs.exifFdszRa),
  };
  const code = statements.map(statement => statement.getText(parsed)).join('\n') + `\nmodule.exports = { ${exports.join(', ')} };`;
  const { outputText } = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  for (const name of exports) delete globals[name];
  new Function('module', ...Object.keys(globals), outputText)(module, ...Object.values(globals));
  return module.exports;
}

test('Back Scene caller, summary and derivation use Normal 814 from EXIF and 809 from parameters', () => {
  const bindings = faceTabNormalBindings({ ...inputs, fltMode: false });
  assert.equal(bindings.exifNormalTarget, 814);
  assert.equal(bindings.parameterNormalTarget, 809);
  close(bindings.rawExifBackSceneTarget, (1000 * 512 + 814 * 512) / 1024);
  close(bindings.rawBackSceneTarget, (1000 * 512 + 809 * 512) / 1024);
  const props = chartFormulaProps(bindings, 'BackSceneTargetFormula');
  const { BackSceneTargetFormula } = loadSelected('../src/views/mtk/isp6s/ImagePane/DerivedTargetFormula.tsx', ['BackSceneTargetFormula'], {
    useTranslation: () => ({ t }), DerivedTargetFormula: 'DerivedTargetFormula',
  });
  const tree = BackSceneTargetFormula(props);
  const [exifRow, parameterRow] = tree.props.rows;
  assert.equal(exifRow.values[2], 814);
  assert.equal(parameterRow.values[2], 809);
  assert.match(exifRow.steps[0].substitution, /814\.0/);
  assert.match(parameterRow.steps[0].substitution, /809\.0/);
  const entry = tree.props.sources.find(entry => entry.name === 'Normal_Target');
  assert.match(entry.exif.source, /Cal_final_tar\(EXIF\)/);
  assert.match(entry.parameter.source, /Cal_final_tar\(AE.cpp\)/);
});

test('Face Link caller uses separate Normal results in raw, clamp and source details', () => {
  const bindings = faceTabNormalBindings(inputs);
  const props = chartFormulaProps(bindings);
  assert.equal(props.exif.normalTarget, bindings.normalFormula.finalTarget);
  assert.equal(props.parameter.normalTarget, bindings.parameterNormalFormula.finalTarget);
  close(props.exif.rawTarget, (1000 + 814) / 2);
  close(props.parameter.rawTarget, (1000 + 809) / 2);
  assert.equal(props.exif.result, 600, 'existing EXIF clamp still applies after mixing');
  assert.equal(props.parameter.result, 500, 'existing parameter clamp still applies after mixing');
  const tree = FaceLinkFormula(props);
  const entry = nodesOfType(tree, 'FormulaHeader')[0].props.sources.find(entry => entry.name === 'Normal_Target');
  assert.equal(entry.exif.value, 814);
  assert.equal(entry.parameter.value, 809);
  assert.match(entry.exif.source, /Cal_final_tar\(EXIF\)/);
  assert.match(entry.parameter.source, /Cal_final_tar\(AE.cpp\)/);
  assert.match(visibleText(formulaCards(tree)[0]), /814\.0/);
  assert.match(visibleText(formulaCards(tree)[1]), /809\.0/);
});

for (const fltMode of [false, true]) {
  test(`${fltMode ? 'Face Link' : 'Back Scene'} Normal inputs stay independent and missing parameters never borrow EXIF`, () => {
    const wide = { ...source, cwrBounds: { low: 0, high: 5000 } };
    const data = { ...inputs, fltMode, exifNormalTarget: 814, parameterNormalTarget: 809 };
    const baseline = chart.calculateFaceTargetMetrics(wide, data);
    const changed = chart.calculateFaceTargetMetrics(wide, { ...data, parameterNormalTarget: 700 });
    assert.equal(changed.exifBackSceneTarget, baseline.exifBackSceneTarget);
    close(changed.backSceneTarget - baseline.backSceneTarget, (700 - 809) / 2);
    const unavailable = chart.calculateFaceTargetMetrics(wide, { ...data, parameterNormalTarget: NaN });
    assert.ok(Number.isNaN(unavailable.rawBackSceneTarget));
    assert.ok(Number.isNaN(unavailable.backSceneTarget));
    assert.equal(unavailable.exifBackSceneTarget, baseline.exifBackSceneTarget);
    const noExif = chart.calculateFaceTargetMetrics(wide, { ...data, exifNormalTarget: NaN });
    assert.ok(Number.isNaN(noExif.exifBackSceneTarget));
    assert.equal(noExif.backSceneTarget, baseline.backSceneTarget);
  });
}

test('applied HS edits propagate through Normal_new to BackTar_new/FLinkTar_new in the directory calculator', async () => {
  const data = {
    ...fixtureData,
    AE_TAG_FACE_20_NORMAL_TARGET: '9999', // Recorded legacy scalar must not short-circuit the Normal card.
    AE_TAG_FBT_DR: '0', AE_TAG_FLT_DR: '0', AE_TAG_FBT_FDY: '1024', AE_TAG_FLT_FDY: '1024',
    AE_TAG_FBT_OE_SYS: '1024', AE_TAG_FLT_OE_SYS: '1024', AE_TAG_FBT_FDDR: '0', AE_TAG_FLT_FDDR: '0', AE_TAG_FLT_FDSZ: '0',
    AE_TAG_FBT_TARGET: '1024', AE_TAG_FLT_TARGET: '1024', AE_TAG_FACE_PROB: '512', AE_TAG_FLT_FDSZ_RA: '512',
    AE_TAG_FACE_STS_SIZE: '0', AE_TAG_FACE_STS_LOC: '0', AE_TAG_AE_TARGET: '1024',
    AE_TAG_FACE_LOW_BOUND: '0', AE_TAG_FACE_HIGH_BOUND: '5000',
  };
  const before = (await hsPipeline.loadFaceLinkTargetCalculator('base'))(data, 'AE_TAG_REALBVX1000');
  const after = (await hsPipeline.loadFaceLinkTargetCalculator('bright'))(data, 'AE_TAG_REALBVX1000');
  assert.notEqual(before.normal.calculated, after.normal.calculated);
  for (const result of [before, after]) {
    const faceTarget = Number(data[normal.MAIN_TARGET_CWV_KEY]);
    close(result.backScene.exif, (faceTarget + result.normal.exif) / 2);
    close(result.backScene.calculated, (faceTarget + result.normal.calculated) / 2);
    close(result.faceLink.exif, result.backScene.exif);
    close(result.faceLink.calculated, result.backScene.calculated);
  }
  assert.equal(before.backScene.exif, after.backScene.exif);
  assert.equal(before.faceLink.exif, after.faceLink.exif);
  close(after.backScene.calculated - before.backScene.calculated, (after.normal.calculated - before.normal.calculated) / 2);
  close(after.faceLink.calculated - before.faceLink.calculated, (after.normal.calculated - before.normal.calculated) / 2);
  const metrics = loadSelected('../src/views/mtk/isp6s/TablePane/imageTableMetrics.ts', ['deltaEv', 'formatDeltaEv']);
  const { imageFaceTargetValues, imageTableFormulaAlias } = loadSelected('../src/views/mtk/isp6s/TablePane/TablePane.tsx', ['imageFaceTargetValues', 'imageTableFormulaAlias'], metrics);
  for (const [key, pair] of [['Normal', 'normal'], ['BackTar', 'backScene'], ['FLinkTar', 'faceLink']]) {
    const values = imageFaceTargetValues(after);
    assert.equal(imageTableFormulaAlias(`${key}_old`, values, false), String(Math.round(after[pair].exif)));
    assert.equal(imageTableFormulaAlias(`${key}_new`, values, false), String(Math.round(after[pair].calculated)));
  }
});
