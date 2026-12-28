import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createStore } from "zustand/vanilla";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const vanilla = { create: () => initializer => {
  const store = createStore(initializer);
  return Object.assign(selector => selector(store.getState()), store);
} };
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

test("ISP7S headers share the Normal Target surface and resolve light #FCF4FB without a fixed dark color", () => {
  const load = tsModuleRuntime();
  const surface = load("src/views/mtk/isp7s/ImagePane/chartSurfaceStyles.ts").metricHeaderBackground;
  assert.equal(surface, "color-mix(in srgb, var(--colorBrandBackground2) 18%, var(--colorNeutralBackground1))");
  const { luxeLightTheme, luxeDarkTheme } = load("src/theme/fluent-tokens.ts");
  const rgb = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16));
  const resolved = theme => rgb(theme.colorBrandBackground2).map((value, i) => Math.round(value * 0.18 + rgb(theme.colorNeutralBackground1)[i] * 0.82));
  assert.deepEqual(resolved(luxeLightTheme), [252, 244, 251]);
  const dark = resolved(luxeDarkTheme);
  assert.ok(dark.every(channel => channel < 64));
  // This validates theme algebra and ownership, not browser screenshot rendering.
  const chart = read("src/views/mtk/isp7s/ImagePane/ChartMapMode.tsx");
  assert.match(chart, /const faceMetricCardBackground = metricHeaderBackground;/);
  assert.match(chart, /const faceTargetSectionHeaderStyle[\s\S]*?background: faceMetricCardBackground/);
  assert.match(read("src/views/mtk/isp7s/ImagePane/ParaCheckMode.tsx"), /const headerStyle[\s\S]*?background: metricHeaderBackground/);
});

test("ABL is not offered or restored, while tab actions and active brand styling remain intact", async () => {
  const load = tsModuleRuntime({ zustand: vanilla,
    "@/services/sourceTransitions": { runSourceNavigation: async fn => { fn(); return true; } } });
  const { normalizeIsp7sChartTab } = load("src/features/mtk/isp7s/ae/chartTabs.ts");
  const store = load("src/stores/isp7sVisualStore.ts").useIsp7sVisualStore;
  store.getState().setVisual({ chart_map_tab: "ABL" });
  assert.equal(store.getState().visual.chart_map_tab, "CAE");
  assert.equal(normalizeIsp7sChartTab("ABL"), "CAE");
  const view = load("src/views/mtk/isp7s/ImagePane/AeChartTabs.tsx").AeChartTabs;
  let tree = view();
  assert.equal(tree.props.style.background, load("src/views/mtk/isp7s/ImagePane/chartSurfaceStyles.ts").metricHeaderBackground);
  const tabs = nodes(tree, n => n.props?.role === "tab");
  assert.deepEqual(tabs.map(n => n.props.children), ["CAE", "MainT", "HS", "NS", "Face", "Face_FLT", "ParamID"]);
  nodes(tree, n => n.props?.role === "tab" && n.props.children === "NS")[0].props.onClick();
  await Promise.resolve(); tree = view();
  const active = nodes(tree, n => n.props?.role === "tab" && n.props.children === "NS")[0];
  assert.equal(active.props["aria-selected"], true);
  assert.equal(active.props.style.background, "var(--colorBrandBackground)");
  store.getState().patch({ chart_map_tab: "ABL" });
  assert.equal(store.getState().visual.chart_map_tab, "CAE");
  const internalTabs = read("src/views/mtk/isp7s/ImagePane/ChartMapMode.tsx").match(/const CHART_TABS: ChartTabId\[\] = \[([^\]]+)\]/)?.[1];
  assert.ok(internalTabs);
  assert.doesNotMatch(internalTabs, /"ABL"/);
});
