import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight20Regular, Dismiss24Regular } from "@fluentui/react-icons";
import { Button, Dialog, DialogSurface, Input } from "@fluentui/react-components";
import { useTranslation } from "react-i18next";

import { listSystemFonts } from "@/ipc/shell";
import { useSettingsStore } from "@/stores/settingsStore";
import type { Settings, SystemFont } from "@/types/ipc";
import { SettingRow } from "@/components/settings/SettingRow";
import {
  DEFAULT_INTERFACE_FONT, DEFAULT_MONOSPACE_FONT, filterFontFamilies,
  interfaceFontStack, monospaceFontStack, type FontKind,
} from "@/theme/fonts";

type FontSettingKey = "font_family" | "monospace_font_family";

export function FontSettings({ settings, onSave }: {
  settings: Settings;
  onSave: (settings: Settings) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<FontKind | null>(null);
  const [draft, setDraft] = useState("");
  const [fonts, setFonts] = useState<SystemFont[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const busy = useRef(false);
  const titleId = "luxe-font-dialog-title";
  const isInterface = kind === "interface";
  const defaultFont = isInterface ? DEFAULT_INTERFACE_FONT : DEFAULT_MONOSPACE_FONT;
  const effectiveFamily = draft || defaultFont;
  const options = useMemo(() => filterFontFamilies(fonts, kind ?? "interface", search), [fonts, kind, search]);
  const previewFont = isInterface ? interfaceFontStack(draft) : monospaceFontStack(draft);

  // The open picker owns names only; no completed-request cache or font bytes retained.
  useEffect(() => {
    if (!kind) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void listSystemFonts().then((items) => {
      if (active) {
        setFonts(items);
        setLoadFailed(items.length === 0);
      }
    }).catch((error) => {
      console.warn("load system fonts", error);
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [kind]);

  const close = () => {
    setKind(null);
    setFonts([]);
    triggerRef.current?.focus();
  };

  const openPicker = (next: FontKind, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setSearch("");
    setLoadFailed(false);
    setSaveFailed(false);
    setDraft(next === "interface" ? settings.font_family : settings.monospace_font_family);
    setKind(next);
  };

  const save = async (target: FontKind, family: string, dismiss: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      const key: FontSettingKey = target === "interface" ? "font_family" : "monospace_font_family";
      await onSave({ ...useSettingsStore.getState().settings, [key]: family });
      if (dismiss) close();
    } catch (error) {
      console.warn("save font setting", error);
      setSaveFailed(true);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return <>
    {(["interface", "monospace"] as const).map((target) => {
      const family = target === "interface" ? settings.font_family : settings.monospace_font_family;
      const fallback = target === "interface" ? DEFAULT_INTERFACE_FONT : DEFAULT_MONOSPACE_FONT;
      return <SettingRow key={target} className="luxe-font-setting-row"
        icon={target === "interface" ? "ic_fluent_text_font_regular" : "ic_fluent_code_regular"}
        title={t(`font_${target}_title`)} desc={t(`font_${target}_desc`)}>
        <Button appearance="secondary" className="luxe-font-setting-trigger" icon={<ChevronRight20Regular />} iconPosition="after"
          disabled={saving} onClick={(event) => openPicker(target, event.currentTarget)}
          title={family || t("font_default_named", { font: fallback })}>
          <span className="truncate">{family || t("font_default_named", { font: fallback })}</span>
        </Button>
        <Button appearance="secondary" disabled={saving || !family} onClick={() => void save(target, "", false)}>
          {t("font_restore_default")}
        </Button>
      </SettingRow>;
    })}
    {saveFailed && !kind && <p role="alert" className="luxe-font-error">{t("font_save_failed")}</p>}

    <Dialog open={kind !== null} onOpenChange={(_, data) => { if (!data.open && !saving) close(); }}>
      <DialogSurface className="luxe-font-dialog" backdrop={{ className: "luxe-font-dialog-backdrop" }}
        aria-labelledby={titleId} aria-describedby="luxe-font-dialog-description"
        style={{ display: "flex", flexDirection: "column", gap: 16, width: "min(720px, calc(100vw - 32px))",
          maxWidth: 720, padding: "20px 24px 0", overflow: "hidden" }}>
        <header className="luxe-font-dialog-header">
          <div>
            <h2 id={titleId}>{t(isInterface ? "font_interface_title" : "font_monospace_title")}</h2>
            <p id="luxe-font-dialog-description">{t(isInterface ? "font_interface_dialog_desc" : "font_monospace_dialog_desc")}</p>
          </div>
          <Button appearance="subtle" icon={<Dismiss24Regular />} aria-label={t("font_cancel")}
            disabled={saving} onClick={close} />
        </header>

        <Input value={search} onChange={(_, data) => setSearch(data.value)}
          placeholder={t("font_search")} aria-label={t("font_search")} />

        <div className="luxe-font-dialog-content">
          <div className="luxe-font-list" role="group" aria-label={t("font_available_list")} onKeyDown={(event) => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
              : Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
            event.preventDefault();
            buttons[next]?.focus();
            buttons[next]?.click();
          }}>
            <button type="button" aria-pressed={!draft} className={!draft ? "is-selected" : ""}
              onClick={() => setDraft("")}>{t("font_default_named", { font: defaultFont })}</button>
            {draft && !fonts.some((font) => font.family === draft) && !loading && <button type="button" aria-pressed="true"
              className="is-selected" onClick={() => setDraft(draft)}>{draft}</button>}
            {options.map((family) => <button key={family} type="button" aria-pressed={draft === family}
              className={draft === family ? "is-selected" : ""} onClick={() => setDraft(family)}>{family}</button>)}
            {loading && <div className="luxe-font-list-message" role="status">{t("font_loading")}</div>}
            {!loading && options.length === 0 && <div className="luxe-font-list-message">{t("font_no_results")}</div>}
          </div>
          <div className="luxe-font-preview" style={{ fontFamily: previewFont }}>
            <div className="luxe-font-preview-family">{effectiveFamily}</div>
            {isInterface ? <>
              <strong>{t("font_preview_heading")}</strong>
              <p>{t("font_preview_body")}</p>
              <small>0123456789 · 4.7% · 1.50 GB</small>
            </> : <>
              <p>C:\Windows\System32\svchost.exe -k netsvcs -p</p>
              <p>192.0.2.10:443 &gt; 198.51.100.7:51820</p>
              <small>00 1Il &#123;&#125;[]() 0123456789</small>
            </>}
          </div>
        </div>
        {loadFailed && <div className="luxe-font-load-warning" role="status">{t("font_load_failed")}</div>}
        {saveFailed && <div className="luxe-font-error" role="alert">{t("font_save_failed")}</div>}
        <footer className="luxe-font-dialog-footer">
          <Button appearance="primary" disabled={saving || loading} onClick={() => kind && void save(kind, draft, true)}>
            {saving ? t("font_applying") : t("font_apply")}
          </Button>
          <Button appearance="secondary" disabled={saving} onClick={close}>{t("font_cancel")}</Button>
        </footer>
      </DialogSurface>
    </Dialog>
  </>;
}
