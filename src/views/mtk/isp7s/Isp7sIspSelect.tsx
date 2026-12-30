import { useEffect, useRef, useState } from "react";
import { ChevronDown16Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { ISP_LIST } from "@/features/mtk/config/ispTabs";
import type { IspId } from "@/features/mtk/model/isp";

/** ISP7S-owned picker: same 140 x 32 theme chrome as the ISP6S toolbar. */
export function Isp7sIspSelect({ onSelect }: { onSelect: (isp: IspId) => void }) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const highlighted = open || hovered || focused;
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <div ref={root} className="isp7s-isp-select" data-source-input-barrier onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    style={{ background: highlighted ? "var(--colorNeutralBackground3)" : "var(--colorNeutralBackground2)",
      borderColor: highlighted ? "var(--colorNeutralStroke1)" : "var(--colorNeutralStroke2)",
      color: highlighted ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForeground2)" }}>
    <button ref={trigger} type="button" className="isp7s-isp-select-trigger" aria-label={t("isp7s.isp_select")}
      aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(value => !value)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={{ outline: focused ? "1px solid var(--colorBrandStroke1)" : "none", outlineOffset: -1 }}>
      <span>ISP7S</span><ChevronDown16Regular style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }} />
    </button>
    {open && <div role="listbox" aria-label={t("isp7s.isp_select")} className="isp7s-isp-select-list">
      {ISP_LIST.map(isp => <button key={isp.id} type="button" role="option" aria-selected={isp.id === "ISP7S"}
        className="isp7s-isp-select-option" onClick={() => { onSelect(isp.id); setOpen(false); }}>
        {isp.label}
      </button>)}
    </div>}
  </div>;
}
