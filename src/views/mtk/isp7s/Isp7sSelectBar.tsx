import "./isp7s.css";
import { useEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { FolderOpen24Regular } from "@fluentui/react-icons";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useTranslation } from "react-i18next";
import { ISP_TABS } from "@/features/mtk/config/ispTabs";
import { Isp7sIspSelect } from "./Isp7sIspSelect";
import type { IspId } from "@/features/mtk/model/isp";

export function Isp7sSelectBar({ tabIdx, directory, loading, onDirectory, onIspChange, onTabChange }: {
  tabIdx: number; directory: string | null; loading: boolean; onDirectory: (path: string) => void;
  onIspChange: (isp: IspId) => void; onTabChange: (index: number) => void;
}) {
  const { t } = useTranslation();
  const target = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (tabIdx !== 0) return;
    let disposed = false, stop: (() => void) | undefined;
    void getCurrentWindow().onDragDropEvent(({ payload }) => {
      if (payload.type === "leave") { setDragging(false); return; }
      const rect = target.current?.getBoundingClientRect();
      const scale = window.devicePixelRatio || 1;
      const inside = rect && payload.position.x / scale >= rect.left && payload.position.x / scale <= rect.right
        && payload.position.y / scale >= rect.top && payload.position.y / scale <= rect.bottom;
      if (payload.type === "drop") {
        setDragging(false);
        if (inside && payload.paths.length === 1) onDirectory(payload.paths[0]);
      } else setDragging(Boolean(inside));
    }).then(unlisten => { if (disposed) unlisten(); else stop = unlisten; }).catch(console.warn);
    return () => { disposed = true; stop?.(); };
  }, [onDirectory, tabIdx]);
  async function pick() {
    const picked = await open({ directory: true, multiple: false, title: t("isp7s.ae_import") });
    if (typeof picked === "string") onDirectory(picked);
  }
  return <div className="isp7s-import-bar">
    <Isp7sIspSelect onSelect={onIspChange} />
    <div className="flex h-full shrink-0 items-stretch" role="tablist" aria-label="ISP7S">
      {ISP_TABS.ISP7S.map((tab, index) => <Button key={tab.label} appearance="subtle" role="tab" aria-selected={index === tabIdx}
        className={index === tabIdx ? "isp7s-top-tab-active" : undefined} onClick={() => onTabChange(index)}>{tab.label}</Button>)}
    </div>
    {tabIdx === 0 && <div ref={target} className={`isp7s-directory-picker ${dragging ? "isp7s-directory-picker-drop" : ""}`}>
      <Button appearance="subtle" icon={<FolderOpen24Regular />} onClick={() => void pick()} title={directory ?? t("isp7s.ae_import")}
        aria-label={t("isp7s.ae_import")}>
        <span className="min-w-0 truncate">{t("isp7s.ae_import")}{directory ? ` · ${directory}` : ""}</span>
      </Button>
      {loading && <span role="status">{t("isp7s.ae_scanning")}</span>}
    </div>}
  </div>;
}
