import "./isp7s.css";
import { useEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { FolderOpen24Regular } from "@fluentui/react-icons";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useTranslation } from "react-i18next";
import { ISP_TABS } from "@/features/mtk/config/ispTabs";
import { formatParameterPath } from "@/features/mtk/isp7s/ae/parameterPath";
import { useRootPickerAlignment } from "./useRootPickerAlignment";
import { Isp7sIspSelect } from "./Isp7sIspSelect";
import type { IspId } from "@/features/mtk/model/isp";

export function Isp7sSelectBar({ tabIdx, directory, loading, onDirectory, onIspChange, onTabChange, onRegisterWorkspaceDividerAlign }: {
  tabIdx: number; directory: string | null; loading: boolean; onDirectory: (path: string) => void;
  onIspChange: (isp: IspId) => void; onTabChange: (index: number) => void;
  onRegisterWorkspaceDividerAlign?: (align: ((x: number) => void) | null) => void;
}) {
  const { t } = useTranslation();
  const directoryLabel = directory ? formatParameterPath(directory) : null;
  const { rootRef, navigationWidth } = useRootPickerAlignment(tabIdx <= 1, onRegisterWorkspaceDividerAlign);
  const target = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (tabIdx > 1) return;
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
  const columns = tabIdx > 1 ? "minmax(0, 1fr)"
    : navigationWidth === null ? "minmax(0, 1fr) minmax(0, 1fr)" : `${navigationWidth}px minmax(0, 1fr)`;
  return <div ref={rootRef} className="isp7s-import-bar" style={{ gridTemplateColumns: columns }}>
    <div className="isp7s-toolbar-navigation">
      <Isp7sIspSelect onSelect={onIspChange} />
      <div className="flex h-full shrink-0 items-stretch" role="tablist" aria-label="ISP7S">
        {ISP_TABS.ISP7S.map((tab, index) => <Button key={tab.label} appearance="subtle" role="tab" data-source-input-barrier aria-selected={index === tabIdx}
          className={index === tabIdx ? "isp7s-top-tab-active" : undefined} onClick={() => { if (index !== tabIdx) onTabChange(index); }}>{tab.label}</Button>)}
      </div>
    </div>
    {tabIdx <= 1 && <div ref={target} className={`isp7s-directory-picker ${dragging ? "isp7s-directory-picker-drop" : ""}`}>
      <Button appearance="subtle" icon={<FolderOpen24Regular />} onClick={() => void pick()} title={directoryLabel ?? t("isp7s.ae_import")}
        aria-label={t("isp7s.ae_import")}>
        <span className="min-w-0 truncate">{t("isp7s.ae_import")}{directoryLabel ? ` · ${directoryLabel}` : ""}</span>
      </Button>
      {loading && <span role="status">{t("isp7s.ae_scanning")}</span>}
    </div>}
  </div>;
}
