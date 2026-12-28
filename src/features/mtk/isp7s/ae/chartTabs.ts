export const ISP7S_CHART_TABS = ["CAE", "MainT", "HS", "NS", "Face", "Face_FLT", "ParamID"] as const;
export type Isp7sChartTab = (typeof ISP7S_CHART_TABS)[number];

export function normalizeIsp7sChartTab(value: string | undefined): Isp7sChartTab {
  if (value === "Touch") return "ParamID"; // Preserve the renamed saved tab.
  return ISP7S_CHART_TABS.includes(value as Isp7sChartTab) ? value as Isp7sChartTab : "CAE";
}
