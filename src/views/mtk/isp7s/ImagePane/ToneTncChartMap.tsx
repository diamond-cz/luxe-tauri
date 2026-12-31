import { useId } from "react";
import { Tab, TabList } from "@fluentui/react-components";
import { useTranslation } from "react-i18next";
import type { Isp7sToneTab } from "@/types/isp7s";
import { ToneGroupTabs } from "./ToneGroupTabs";

const tabs = ["GTM", "BCE"] as const;
const overview = ["scope", "generations", "purpose", "statistics"] as const;
const noteStyle = { color: "var(--colorNeutralForeground2)" };

export function ToneTncChartMap({ onToneTabChange, active = "GTM", onSelect }: {
  onToneTabChange?: (tab: Isp7sToneTab) => void;
  active?: (typeof tabs)[number];
  onSelect?: (tab: (typeof tabs)[number]) => void;
}) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <ToneGroupTabs selected="TNC" onSelect={onToneTabChange} subTabs={
        <TabList size="small" className="shrink-0" aria-label="TNC" selectedValue={active} data-source-input-passive
          onTabSelect={(_, { value }) => { if (value === "GTM" || value === "BCE") onSelect?.(value); }}>
          {tabs.map(tab => <Tab key={tab} value={tab} id={`${id}-${tab}-tab`} aria-controls={`${id}-${tab}-panel`}>{tab}</Tab>)}
        </TabList>
      } />
      <div className="min-h-0 flex-1 overflow-auto p-3" style={{ fontFamily: "var(--luxe-font-interface)" }}>
        <section role="tabpanel" id={`${id}-GTM-panel`} aria-labelledby={`${id}-GTM-tab`} hidden={active !== "GTM"}
          className="max-w-3xl rounded-md border p-4 text-sm" style={{ borderColor: "var(--colorNeutralStroke2)", background: "var(--colorNeutralBackground1)", color: "var(--colorNeutralForeground1)" }}>
          <h3 className="font-semibold">GTM · Global Tone Mapping</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5" style={noteStyle}>
            {overview.map(key => <li key={key}>{t(`isp7s.tone_tnc.gtm_${key}`, { v1: "V1", v25: "V2.5" })}</li>)}
          </ul>
        </section>
        <section role="tabpanel" id={`${id}-BCE-panel`} aria-labelledby={`${id}-BCE-tab`} hidden={active !== "BCE"} className="p-4 text-sm" style={noteStyle}>
          <h3 className="font-semibold">BCE · Block Contrast Enhance</h3>
          <p className="mt-2">{t("isp7s.tone_chart_pending", { tab: "BCE" })}</p>
        </section>
      </div>
    </div>
  );
}
