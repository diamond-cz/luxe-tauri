import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { tabButtonStyle } from "./chartMapTabStyles";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { IMAGE_TABLE_HEADER_HEIGHT } from "../workspaceLayout";
import { ISP7S_CHART_TABS, normalizeIsp7sChartTab } from "@/features/mtk/isp7s/ae/chartTabs";
export { ISP7S_CHART_TABS } from "@/features/mtk/isp7s/ae/chartTabs";

export function AeChartTabs() {
  const selected = normalizeIsp7sChartTab(useIsp7sVisualStore(state => state.visual.chart_map_tab));
  const patch = useIsp7sVisualStore(state => state.patch);
  return <div className="isp7s-chart-map-tab-strip shrink-0 overflow-x-auto overflow-y-hidden px-3" style={{ height: IMAGE_TABLE_HEADER_HEIGHT,
    boxSizing: "border-box", background: metricHeaderBackground, borderBottom: "1px solid var(--colorNeutralStroke2)", scrollbarWidth: "none" }}>
    <div className="flex h-full min-w-max items-center gap-0.5" role="tablist" aria-label="ISP7S AE">
      {ISP7S_CHART_TABS.map(tab => <button key={tab} type="button" role="tab" data-source-input-barrier aria-selected={selected === tab}
        style={{ ...tabButtonStyle(selected === tab), height: IMAGE_TABLE_HEADER_HEIGHT - 2 }} onClick={() => { if (selected !== tab) void runSourceNavigation(() => patch({ chart_map_tab: tab })); }}>{tab}</button>)}
    </div>
  </div>;
}
