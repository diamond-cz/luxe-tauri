import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

function load(path, imports) {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  new Function("require", "exports", outputText)(id => imports[id] ?? require(id), exports);
  return exports;
}

function* elements(node) {
  if (Array.isArray(node)) {
    for (const child of node) yield* elements(child);
  } else if (node?.props) {
    yield node;
    yield* elements(node.props.children);
  }
}

test("General settings place the telemetry card after fonts and updates", () => {
  const { GeneralPanel } = load("src/views/settings/GeneralPanel.tsx", {
    "@fluentui/react-components": { Select: "select", Button: "button", Input: "input", Switch: "switch" },
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "@tauri-apps/plugin-dialog": {},
    "@/stores/settingsStore": { useSettingsStore: select => select({ settings: {} }) },
    "@/ipc/shell": {},
    "@/locales": { LANGUAGE_LOCALES: [], localeAt: () => "zh_CN" },
    "@/locales/i18n": {},
    "@/components/settings/SectionTitle": { SectionTitle: "h2" },
    "@/components/settings/SettingRow": { SettingRow: "row" },
    "./FontSettings": { FontSettings: "font-settings" },
    "./TelemetrySettings": { TelemetrySettings: "telemetry-settings" },
  });
  const children = GeneralPanel().props.children;
  assert.equal(children.at(-1).type, "telemetry-settings");
  assert.equal(children.at(-2).props.children[0].props.title, "sec_update");
  assert.equal(children.at(-3).props.children[0].props.title, "font_section_title");
});

test("the single telemetry switch controls the full report table and sends only the opt-out value", async () => {
  const requests = [];
  const debug = { eventName: "app_started", attempt: { state: "rejected", code: 403 }, sentToday: false, lastAcceptedAt: null };
  const status = { enabled: false, machineCode: "fixture-code",
    storageAvailable: true, analyticsAvailable: true, debug,
    event: { name: "app_started", osName: "Windows", appVersion: "0.2.21", sdkVersion: "aptabase-luxe@1", isDebug: false },
    hardware: { manufacturer: "Vendor", model: "Test PC", processor: "CPU name" },
    analyticsDevice: { windowsMajor: "11", architecture: "x86_64", cpuVendor: "intel", logicalCores: "9-16", memoryGiBRange: ">16-32" } };
  const ipc = load("src/ipc/telemetry.ts", { "./client": { call: async (...args) => { requests.push(args); return status; } } });
  const react = {
    useState: initial => [initial === null ? status : initial, () => {}],
    useId: () => "id",
    useRef: initial => ({ current: initial }),
    useEffect: () => {},
  };
  const { TelemetrySettings } = load("src/views/settings/TelemetrySettings.tsx", {
    react,
    "@fluentui/react-components": { Button: "button", Card: "article", Switch: "switch", Text: "span" },
    "react-i18next": { useTranslation: () => ({ t: (key, options) => options?.code ? key + " " + options.code : key, i18n: { language: "en_US" } }) },
    "@/components/settings/SectionTitle": { SectionTitle: "h2" },
    "@/ipc/shell": { openUrl: () => {} },
    "@/ipc/telemetry": ipc,
  });
  const withinCard = () => {
    const cards = [...elements(TelemetrySettings())].filter(node => node.type === "article");
    assert.equal(cards.length, 1);
    return [...elements(cards[0])];
  };
  const disabled = withinCard();
  assert.equal(disabled.find(node => node.type === "switch").props.checked, false);
  assert.equal(disabled.some(node => node.type === "table" || node.props.debug), false);
  assert.equal(disabled.filter(node => node.type === "switch").length, 1);

  status.enabled = true;
  status.debug = null;
  const release = withinCard();
  assert.equal(release.find(node => node.type === "switch").props.checked, true);
  const values = release.filter(node => node.type === "td" && typeof node.props.children === "string").map(node => node.props.children);
  for (const value of ["app_started", "0.2.21", "Release", "Windows 11", ">16-32", "Vendor", "Test PC", "CPU name", "fixture-code"]) {
    assert.ok(values.includes(value), value);
  }
  assert.equal(release.filter(node => node.type === "table").length, 1);
  assert.equal(release.some(node => node.type === "form" || node.type === "input"), false);
  assert.equal(release.filter(node => node.type === "switch").length, 1);
  status.analyticsDevice = null;
  assert.ok(withinCard().some(node => node.type === "table"));
  assert.equal(release.some(node => node.props.debug), false);

  status.debug = debug;
  const panel = withinCard().find(node => node.props.debug === debug);
  const diagnostics = [...elements(panel.type(panel.props))];
  assert.ok(diagnostics.some(node => node.props.role === "status" && node.props.children.at(-1) === "telemetry.debug.state.rejected 403"));
  assert.deepEqual(diagnostics.filter(node => node.type === "button").map(node => node.props.children),
    ["telemetry.debug.refresh", "telemetry.debug.dashboard"]);
  diagnostics.find(node => node.props.children === "telemetry.debug.refresh").props.onClick();
  await new Promise(setImmediate);
  withinCard().find(node => node.type === "switch").props.onChange(undefined, { checked: false });
  await new Promise(setImmediate);
  assert.deepEqual(requests, [
    ["telemetry_status"],
    ["telemetry_set_preferences", { enabled: false }],
  ]);
});

test("each supported language covers the telemetry diagnostics with matching interpolation fields", () => {
  const entries = locale => {
    const bundle = JSON.parse(read("src-tauri/resources/translations/" + locale + ".json"));
    return Object.fromEntries(Object.entries(bundle)
      .filter(([key]) => key.startsWith("telemetry."))
      .map(([key, value]) => [key, value.match(/\{\{\w+\}\}/g)]));
  };
  const baseline = entries("zh_CN");
  for (const locale of ["zh_TW", "en_US", "ja_JP", "tr_TR"]) assert.deepEqual(entries(locale), baseline, locale);
  assert.deepEqual(baseline["telemetry.debug.state.rejected"], ["{{code}}"]);
  assert.ok(Object.hasOwn(baseline, "telemetry.fields.memory"));
  assert.ok(Object.hasOwn(baseline, "telemetry.fields.machine_code"));
  assert.equal(Object.hasOwn(baseline, "telemetry.hardware.enable"), false);
  assert.equal(Object.hasOwn(baseline, "telemetry.machine.enable"), false);
  for (const key of ["details", "privacy", "network_privacy"]) {
    assert.equal(Object.hasOwn(baseline, "telemetry.fields." + key), false);
  }
  assert.equal(Object.hasOwn(baseline, "telemetry.machine"), false);
  assert.equal(Object.hasOwn(baseline, "telemetry.alias"), false);
  assert.equal(Object.hasOwn(baseline, "telemetry.debug.mcp_details"), false);
});
