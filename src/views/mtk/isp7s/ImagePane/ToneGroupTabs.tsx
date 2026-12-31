import type { ReactNode } from "react";
import type { Isp7sToneTab } from "@/types/isp7s";
import { tabButtonStyle } from "./chartMapTabStyles";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { IMAGE_TABLE_HEADER_HEIGHT } from "../workspaceLayout";

export function ToneGroupTabs({ selected, onSelect, subTabs }: { selected: Isp7sToneTab; onSelect?: (tab: Isp7sToneTab) => void; subTabs?: ReactNode }) {
  return <div className="isp7s-chart-map-tab-strip shrink-0 overflow-x-auto overflow-y-hidden px-3" style={{ height: IMAGE_TABLE_HEADER_HEIGHT,
    boxSizing: "border-box", background: metricHeaderBackground, borderBottom: "1px solid var(--colorNeutralStroke2)", scrollbarWidth: "none" }}>
    <div className="flex h-full min-w-max items-center gap-2">
      <div className="flex h-full items-center gap-0.5" role="tablist" aria-label="ISP7S Tone">
        {(["LTM", "TNC"] as const).map(tab => <button key={tab} type="button" role="tab" data-source-input-barrier aria-selected={selected === tab}
          style={{ ...tabButtonStyle(selected === tab), height: IMAGE_TABLE_HEADER_HEIGHT - 2 }} onClick={() => onSelect?.(tab)}>{tab}</button>)}
      </div>
      {subTabs}
    </div>
  </div>;
}
