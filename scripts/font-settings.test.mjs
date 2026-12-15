import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(relative, overrides = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', outputText)(name => overrides[name] ?? require(name), module, module.exports);
  return module.exports;
}
const fonts = load('../src/theme/fonts.ts');

test('font search preserves CJK names, deduplicates families and restricts the fixed-pitch list', () => {
  const system = [
    { family: '微软雅黑', fixed_width: false }, { family: 'Consolas', fixed_width: true },
    { family: 'consolas', fixed_width: true }, { family: '@宋体', fixed_width: true },
    { family: '等线', fixed_width: false }, { family: 'Cascadia Mono', fixed_width: true },
  ];
  assert.equal(fonts.filterFontFamilies(system, 'interface', '').length, 4);
  assert.deepEqual(fonts.filterFontFamilies(system, 'monospace', ''), ['Cascadia Mono', 'consolas']);
  assert.deepEqual(fonts.filterFontFamilies(system, 'interface', '微'), ['微软雅黑']);
  assert.deepEqual(fonts.filterFontFamilies(system, 'monospace', ' CaScAdIa '), ['Cascadia Mono']);
  assert.deepEqual(fonts.filterFontFamilies(system, 'monospace', '微软雅黑'), []);
});

test('font stacks keep fallbacks, safely quote selected names and reset independently', () => {
  assert.match(fonts.interfaceFontStack(), /^"Segoe UI Variable Text"/);
  assert.match(fonts.monospaceFontStack(), /^"Cascadia Mono"/);
  assert.match(fonts.interfaceFontStack('微软雅黑'), /^"微软雅黑",/);
  assert.equal(fonts.quoteFontFamily('a"b\\c\n'), '"a\\"b\\\\c "');
  assert.match(fonts.monospaceFontStack('Missing font'), /^"Missing font", "Cascadia Mono",/);
});

function walk(tree, predicate) {
  if (tree == null || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(child => walk(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...walk(tree.props?.children, predicate)];
}

function pickerHarness({ rejectSave = false } = {}) {
  const state = [], refs = [];
  let cursor = 0, refCursor = 0;
  const settings = { theme: 'dark', scale: 125, font_family: 'Arial', monospace_font_family: 'Consolas' };
  const saved = [];
  const { FontSettings } = load('../src/views/settings/FontSettings.tsx', {
    react: {
      useState(initial) {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = initial;
        return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
      },
      useEffect() {}, useMemo: factory => factory(),
      useRef(initial) { return refs[refCursor++] ??= { current: initial }; },
    },
    '@fluentui/react-icons': { ChevronRight20Regular: 'Chevron', Dismiss24Regular: 'Dismiss' },
    '@fluentui/react-components': { Button: 'Button', Dialog: 'Dialog', DialogSurface: 'Surface', Input: 'Input' },
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '@/ipc/shell': { listSystemFonts: async () => [] },
    '@/stores/settingsStore': { useSettingsStore: { getState: () => ({ settings }) } },
    '@/components/settings/SettingRow': { SettingRow: 'SettingRow' },
    '@/theme/fonts': fonts,
  });
  function render() {
    cursor = 0; refCursor = 0;
    return FontSettings({ settings, onSave: async next => {
      if (rejectSave) throw new Error('write failure');
      saved.push(next); Object.assign(settings, next);
    } });
  }
  const button = (tree, label) => walk(tree, node => node.type === 'Button' && node.props.children === label)[0];
  return { render, state, saved, settings, button };
}

test('font draft preview and cancel never write settings; Apply saves only the chosen family', async () => {
  const app = pickerHarness();
  let tree = app.render();
  const rows = walk(tree, node => node.type === 'SettingRow');
  rows[0].props.children[0].props.onClick({ currentTarget: { focus() {} } });
  // Simulate a returned installed list, then click one family.
  app.state[2] = [{ family: '微软雅黑', fixed_width: false }];
  tree = app.render();
  walk(tree, node => node.type === 'button' && node.props.children === '微软雅黑')[0].props.onClick();
  tree = app.render();
  const preview = walk(tree, node => node.props?.className === 'luxe-font-preview')[0];
  assert.match(preview.props.style.fontFamily, /^"微软雅黑"/);
  assert.equal(app.saved.length, 0);
  app.button(tree, 'font_cancel').props.onClick();
  assert.equal(app.saved.length, 0);
  tree = app.render();
  assert.equal(walk(tree, node => node.type === 'Dialog')[0].props.open, false);

  walk(tree, node => node.type === 'SettingRow')[0].props.children[0].props.onClick({ currentTarget: { focus() {} } });
  app.state[2] = [{ family: '微软雅黑', fixed_width: false }];
  tree = app.render();
  walk(tree, node => node.type === 'button' && node.props.children === '微软雅黑')[0].props.onClick();
  await app.button(app.render(), 'font_apply').props.onClick();
  assert.equal(app.saved[0].font_family, '微软雅黑');
  assert.equal(app.saved[0].monospace_font_family, 'Consolas');
  assert.equal(app.saved[0].scale, 125);
});

test('restoring monospace defaults keeps interface choice and theme', async () => {
  const app = pickerHarness();
  const row = walk(app.render(), node => node.type === 'SettingRow')[1];
  await row.props.children[1].props.onClick();
  // Handler uses void for React; allow the write promise/finally to settle.
  await Promise.resolve();
  assert.equal(app.saved[0].monospace_font_family, '');
  assert.equal(app.saved[0].font_family, 'Arial');
  assert.equal(app.saved[0].theme, 'dark');
});

test('failed font save leaves the picker open and displays an error', async (context) => {
  context.mock.method(console, 'warn', () => {});
  const app = pickerHarness({ rejectSave: true });
  const row = walk(app.render(), node => node.type === 'SettingRow')[0];
  row.props.children[0].props.onClick({ currentTarget: { focus() {} } });
  await app.button(app.render(), 'font_apply').props.onClick();
  await Promise.resolve();
  const tree = app.render();
  assert.equal(app.saved.length, 0);
  assert.equal(app.settings.font_family, 'Arial');
  assert.equal(walk(tree, node => node.type === 'Dialog')[0].props.open, true);
  assert.ok(walk(tree, node => node.props?.role === 'alert' && node.props.children === 'font_save_failed').length);
});

test('font setting strings exist in all languages without replacement characters', () => {
  const codes = ['zh_CN', 'zh_TW', 'en_US', 'ja_JP', 'tr_TR'];
  const bundles = codes.map(code => JSON.parse(readFileSync(new URL(`../src-tauri/resources/translations/${code}.json`, import.meta.url), 'utf8')));
  const keys = Object.keys(bundles[0]).filter(key => key.startsWith('font_'));
  for (const bundle of bundles) for (const key of keys) {
    assert.ok(bundle[key], key);
    assert.doesNotMatch(bundle[key], /\?\?|�/);
  }
  assert.equal(bundles[0].font_interface_title, '界面字体');
});
