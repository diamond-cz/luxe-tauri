import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { tabButtonStyle, tabStripWrapStyle } from "./chartMapTabStyles";

export const ISP7S_CHART_TABS = ["CAE", "MainT", "HS", "NS", "ABL", "Face", "Face_FLT", "Touch"] as const;

export function AeChartTabs() {
  const selected = useIsp7sVisualStore(state => state.visual.chart_map_tab);
  const patch = useIsp7sVisualStore(state => state.patch);
  return <div className="isp7s-chart-map-tab-strip h-8 shrink-0 overflow-x-auto overflow-y-hidden px-3" style={tabStripWrapStyle}>
    <div className="flex h-full min-w-max items-center gap-0.5" role="tablist" aria-label="ISP7S AE">
      {ISP7S_CHART_TABS.map(tab => <button key={tab} type="button" role="tab" aria-selected={selected === tab}
        style={tabButtonStyle(selected === tab)} onClick={() => { void runSourceNavigation(() => patch({ chart_map_tab: tab })); }}>{tab}</button>)}
    </div>
  </div>;
}
