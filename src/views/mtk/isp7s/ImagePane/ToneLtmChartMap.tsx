import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { interpolateLtmLv, isLtmEditValue, LTM_EXIF_LV, LTM_LV_COUNT, ltmVersionMismatch, readLtmExif, type LtmRow } from "@/features/mtk/isp7s/tone/ltmParameters";
import type { FieldEntry } from "@/types/cpp_parser";
import { FaceTableSaveButton } from "./chart/SourceTableSaveButton";
import { EditableNumberTableCell } from "./chartNumberCell";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { useToneLtmSource } from "./useToneLtmSource";

interface Props {
  filePath: string;
  sourceEditor: Isp7sSourceEditorBinding | null;
  sourceFailed: boolean;
  tomlData: Readonly<Record<string, string>>;
  imageDataPending: boolean;
}

const font = { fontFamily: "var(--luxe-font-monospace)" };
const panel = {
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground1)",
  borderColor: "var(--colorNeutralStroke2)",
};
const numberStyle = {
  ...font,
  background: "var(--colorNeutralBackground3)",
  borderColor: "var(--colorNeutralStroke2)",
};
const mismatchColor = "var(--colorPaletteRedForeground1)";
const secondary = { color: "var(--colorNeutralForeground2)" };
const lvIndices = Array.from({ length: LTM_LV_COUNT }, (_, i) => i);
const numberText = (value: number | null | undefined) => value == null ? "—" : String(Number(value.toFixed(3)));
type Source = ReturnType<typeof useToneLtmSource>;
type OnPending = (path: string, pending: boolean) => void;

function Value({ value, mismatch }: { value: string | null; mismatch?: boolean }) {
  return <span className="block min-w-0 rounded border px-2 py-1 tabular-nums [overflow-wrap:anywhere]"
    style={{ ...numberStyle, color: mismatch ? mismatchColor : undefined }}>{value ?? "—"}</span>;
}

function ParameterValue({ field, label, source, onPending, center = false, active = false, mismatch = false }: {
  field: FieldEntry | null | undefined; label: string; source: Source; onPending: OnPending;
  center?: boolean; active?: boolean; mismatch?: boolean;
}) {
  if (!field || !source.canEdit(field)) return <Value value={field?.value ?? null} mismatch={mismatch} />;
  return <div data-ltm-field={field.path} data-ltm-active={active || undefined} onContextMenu={event => {
    event.preventDefault();
    source.jump(field, label);
  }}>
    <EditableNumberTableCell value={field.value} editable active={active} ariaLabel={label}
      className="min-w-0 overflow-hidden rounded border tabular-nums" frameStyle={({ active }) => ({
        ...numberStyle,
        background: active ? "var(--colorBrandBackground2)" : numberStyle.background,
        borderColor: active ? "var(--colorBrandStroke1)" : numberStyle.borderColor,
        color: mismatch ? mismatchColor : undefined,
      })}
      inputStyle={({ focused }) => ({
        display: "block", minWidth: 0, width: "100%", padding: center ? "4px 2px" : "4px 8px",
        textAlign: center ? "center" : "left", background: "transparent", font: "inherit", color: "inherit",
        outline: "none", boxShadow: focused ? "inset 0 0 0 1.5px var(--colorBrandStroke1)" : undefined,
      })}
      validateValue={isLtmEditValue} onCommit={value => source.commit(field, value)}
      onPendingChange={pending => onPending(field.path, pending)} />
  </div>;
}

function Section({ title, children, detail, note }: { title: string; children: ReactNode; detail?: ReactNode; note?: string }) {
  return (
    <section className="isp7s-ltm-section" aria-label={title} style={panel}>
      <header className="isp7s-ltm-section-header">
        <h3 className="font-semibold" style={font}>{title}</h3>
        {detail}
        {note && <p className="isp7s-ltm-section-note" style={secondary}>{note}</p>}
      </header>
      {children}
    </section>
  );
}

function VersionCard({ version, source, dirty, onSave, onPending }: {
  version: string | null; source: Source; dirty: boolean; onSave?: () => Promise<void>; onPending: OnPending;
}) {
  const { t } = useTranslation();
  const field = source.rows?.param_version[0];
  const mismatch = ltmVersionMismatch(version, field?.value);
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border px-3 py-2" style={panel}>
    <div className="isp7s-ltm-version-line flex min-w-0 flex-[1_1_14rem] items-center gap-2" style={font}>
      <span className="shrink-0">EXIF.param_version</span>
      <div className="min-w-0 flex-1"><Value value={version} mismatch={mismatch} /></div>
    </div>
    <div className="isp7s-ltm-version-line flex min-w-0 flex-[1_1_14rem] items-center gap-2" style={font}>
      <span className="shrink-0">param_version</span>
      <div className="min-w-0 flex-1"><ParameterValue field={field} label="param_version" source={source} onPending={onPending} mismatch={mismatch} /></div>
      {onSave && <FaceTableSaveButton dirty={dirty} onSave={onSave} />}
    </div>
    {mismatch && <span role="status" style={{ color: mismatchColor }}>{t("isp7s.tone_ltm.version_mismatch")}</span>}
  </div>;
}

function ParameterGrid({ title, labels, source, onPending, axis }: {
  title: string; labels: readonly LtmRow[]; source: Source; onPending: OnPending; axis?: ReturnType<typeof readLtmExif>;
}) {
  const { t } = useTranslation();
  const match = axis ? interpolateLtmLv(source.rows?.[labels[0]], axis.lv) : null;
  const isActive = (index: number) => Boolean(match && (index === match.lower || index === match.upper));
  const detail = axis && <div className="isp7s-ltm-section-detail" style={font}>
    <span style={secondary}>EXIF.{LTM_EXIF_LV}: {numberText(axis.rawLv)} → LV {numberText(axis.lv)}</span>
    <span style={{ color: "var(--colorBrandForeground1)" }}>{t("isp7s.tone_ltm.interpolation", { value: numberText(match?.value) })}</span>
  </div>;
  return (
    <Section title={title} detail={detail}>
      <div className="isp7s-ltm-rows">
        {labels.map(label => <div className="isp7s-ltm-row" role="group" aria-label={label} key={label}>
          <div className="isp7s-ltm-row-label font-medium" style={font}>{label}</div>
          <div className="isp7s-ltm-values">
            {lvIndices.map(index => <div className="min-w-0 text-center" key={index}>
              {axis && <div className="isp7s-ltm-lv-label font-medium" style={{ ...secondary, ...font,
                ...(isActive(index) ? { color: "var(--colorBrandForeground1)", fontWeight: 700 } : {}) }}>LV{index}</div>}
              <ParameterValue field={source.rows?.[label][index]} label={`${label}[${index}]`} source={source}
                onPending={onPending} center active={isActive(index)} />
            </div>)}
          </div>
        </div>)}
      </div>
    </Section>
  );
}

export function ToneLtmChartMap({ filePath, sourceEditor, sourceFailed, tomlData, imageDataPending }: Props) {
  const { t } = useTranslation();
  const source = useToneLtmSource(sourceEditor);
  const image = useMemo(() => readLtmExif(tomlData, imageDataPending), [tomlData, imageDataPending]);
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const onPending = useCallback<OnPending>((path, active) => setPending(previous => {
    if (previous.has(path) === active) return previous;
    const next = new Set(previous);
    if (active) next.add(path); else next.delete(path);
    return next;
  }), []);
  const dirty = pending.size > 0 || Boolean(sourceEditor && sourceEditor.text !== sourceEditor.savedText);
  const failed = source.failed || sourceFailed;
  const status = !filePath ? t("isp7s.tone_ltm.select_header") : failed ? t("isp7s.tone_ltm.read_failed")
    : !source.settled ? t("isp7s.hs_thd.loading") : t("isp7s.tone_ltm.no_values");

  return (
    <div className="isp7s-ltm-viewport h-full overflow-auto" data-isp7s-chart-scroll>
      <div className="flex min-h-full min-w-0 flex-col gap-2 p-2 text-xs">
        <VersionCard version={image.version} source={source} dirty={dirty} onSave={sourceEditor?.onSave} onPending={onPending} />
        {source.rows ? <>
          <ParameterGrid title="Contrast_Control" labels={["contrast_strength_lct", "contrast_strength_y"]} source={source} onPending={onPending} />
          <ParameterGrid title="High_Light_Recovery_Strength" labels={["lct_multiplier"]} source={source} onPending={onPending} axis={image} />
          <Section title="Raw_Clip_Protection" note={t("isp7s.tone_ltm.wb_gain_hint")}>
            <dl className="isp7s-ltm-scalars">
              {(["use_predicted_ct", "predicted_wb_gain"] as const).map(label => <div className="contents" key={label}>
                <dt className="[overflow-wrap:anywhere]" style={font}>{label}</dt>
                <dd className="m-0 min-w-0">
                  <ParameterValue field={source.rows?.[label][0]} label={label} source={source} onPending={onPending} />
                </dd>
              </div>)}
            </dl>
          </Section>
          <ParameterGrid title="Raw_Clip_Protection_LV" labels={["predicted_wb_gain_lv"]} source={source} onPending={onPending} axis={image} />
          <p style={secondary}>{t("isp7s.cae.edit_hint")}</p>
        </> : <div className="flex flex-1 items-center justify-center text-center" role="status" style={secondary}>{status}</div>}
      </div>
    </div>
  );
}
