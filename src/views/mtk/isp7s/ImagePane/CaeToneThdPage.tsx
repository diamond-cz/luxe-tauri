import { useState, type CSSProperties } from "react";
import { Button } from "@fluentui/react-components";
import { Code24Regular, DataHistogram24Regular, LayoutColumnTwo24Regular, LayoutRowTwo24Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { BRIGHT_TONE_THD_PATHS, BRIGHT_TONE_CTRL_THD_PATHS, BRIGHT_TONE_CTRL_THD_RECORDED_KEY,
  MIDDLE_TONE_THD_PATHS, DARK_TONE_THD_PATHS, MIDDLE_TONE_THD_EXIF_KEYS, DARK_TONE_THD_RECORDED_KEY,
  brightToneNumber, brightToneReadouts,
  interpolateBrightToneThd, formatBrightToneResult, type BrightToneThdPaths } from "@/features/mtk/isp7s/ae/brightToneThd";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { FaceTableSaveButton } from "./chart/SourceTableSaveButton";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { useBrightToneThdTable } from "./useBrightToneThdTable";

const numberText = (value: number) => Number.isFinite(value) ? String(value) : "—";

export interface CaeToneThdPageProps {
  filePath: string;
  resolvePath: string | null;
  sourceRevision: number;
  sourcePending: boolean;
  sourceLoadError?: string | null;
  tomlData: Readonly<Record<string, string>>;
  imageDataPending: boolean;
  onSourceJump?: Isp7sSourceEditorBinding["onSourceJump"];
}

/** Four independent tables share current-image BV, never axes, values or results. */
export function CaeToneThdPage({ filePath, resolvePath, sourceRevision, sourcePending, sourceLoadError, tomlData, imageDataPending, onSourceJump }: CaeToneThdPageProps) {
  const { t } = useTranslation();
  const [vertical, setVertical] = useState(false);
  const bright = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_THD_PATHS });
  const control = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_CTRL_THD_PATHS });
  const middle = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: MIDDLE_TONE_THD_PATHS });
  const dark = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: DARK_TONE_THD_PATHS });
  const image = brightToneReadouts(tomlData, imageDataPending);
  const readImage = (key: string) => imageDataPending ? NaN : brightToneNumber(tomlData[key]);
  const cards = [
    { title: "Bright Tone", label: "BT_THD", axisLabel: "B2D", axis: image.b2d, recorded: image.recorded,
      paths: BRIGHT_TONE_THD_PATHS, state: bright, sourceTitle: t("isp7s.hs_thd.source") },
    { title: "Bright Tone Ctrl", label: "BTC_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(BRIGHT_TONE_CTRL_THD_RECORDED_KEY),
      paths: BRIGHT_TONE_CTRL_THD_PATHS, state: control, sourceTitle: t("isp7s.hs_thd.ctrl_source") },
    { title: "Middle Tone", label: "MT_THD", axisLabel: "B2M", axis: readImage(MIDDLE_TONE_THD_EXIF_KEYS.axis), recorded: readImage(MIDDLE_TONE_THD_EXIF_KEYS.recorded),
      paths: MIDDLE_TONE_THD_PATHS, state: middle, sourceTitle: t("isp7s.hs_thd.middle_source") },
    { title: "Dark Tone", label: "DT_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(DARK_TONE_THD_RECORDED_KEY),
      paths: DARK_TONE_THD_PATHS, state: dark, sourceTitle: t("isp7s.hs_thd.dark_source") },
  ];
  const actions = (title: string, sourceTitle: string, paths: BrightToneThdPaths) => <div className="isp7s-thd-actions">
    <FaceTableSaveButton dirty={false} className="isp7s-chart-card-action" />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" disabled icon={<DataHistogram24Regular />}
      title={t("isp7s.hs_thd.heatmap_pending")} aria-label={t("isp7s.hs_thd.heatmap_pending")} />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" disabled={!resolvePath || sourcePending || Boolean(sourceLoadError) || !onSourceJump}
      icon={<Code24Regular />} title={sourceTitle} aria-label={sourceTitle}
      onClick={() => onSourceJump?.(`CAE.${title}`, { paths: [paths.bv, paths.b2d, paths.values], jump_to: "first", highlight: "ranges" })} />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" icon={vertical ? <LayoutRowTwo24Regular /> : <LayoutColumnTwo24Regular />}
      title={t("isp7s.hs_thd.layout")} aria-label={t("isp7s.hs_thd.layout")} aria-pressed={vertical} onClick={() => setVertical(value => !value)} />
  </div>;
  return <div className="isp7s-thd-viewport" data-isp7s-chart-scroll="true">
    <div className="isp7s-thd-cards" data-vertical={vertical ? "true" : undefined}>
      {cards.map(card => {
        const { table, loading, error } = card.state;
        const visibleError = sourceLoadError ? "isp7s.hs_thd.read_failed" : error;
        const result = interpolateBrightToneThd(visibleError ? null : table, image.bv, card.axis);
        return <section key={card.title} className="isp7s-thd-card" aria-label={card.title} aria-busy={loading}>
          <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}><strong>{card.title}</strong>{actions(card.title, card.sourceTitle, card.paths)}</header>
          <div className="isp7s-thd-summary">
            <strong>BV {numberText(image.bv)} / {card.axisLabel} {numberText(card.axis)}</strong>
            <span>{card.label}:<span className="isp7s-thd-recorded">{numberText(card.recorded)}</span>|<strong>{formatBrightToneResult(result.value)}</strong></span>
          </div>
          {visibleError && <div className="isp7s-thd-message" role="alert">{t(visibleError, { bvPath: card.paths.bv, b2dPath: card.paths.b2d, valuePath: card.paths.values })}</div>}
          {table && !visibleError ? <ThdTable columns={table.b2d} rows={table.bv} values={table.values} rowLabel="BV" columnLabel={card.axisLabel} activeRows={result.rows} activeColumns={result.columns} />
            : !visibleError && <div className="isp7s-thd-message" role="status">{t(loading ? "isp7s.hs_thd.loading" : "isp7s.ae_select_directory")}</div>}
          <div className="isp7s-thd-message" role="note">{t("isp7s.hs_thd.read_only")}</div>
        </section>;
      })}
    </div>
  </div>;
}

function ThdTable({ columns, rows, values, rowLabel, columnLabel, activeRows, activeColumns }: {
  columns: readonly number[]; rows: readonly number[]; values: readonly (readonly number[])[]; rowLabel: string; columnLabel: string;
  activeRows: readonly number[]; activeColumns: readonly number[];
}) {
  return <div className="isp7s-thd-table-scroll"><table className="isp7s-thd-table" aria-label={`${rowLabel} / ${columnLabel}`} style={{ "--isp7s-thd-columns": columns.length } as CSSProperties}>
    <colgroup><col style={{ width: 76 }} />{columns.map((_, column) => <col key={column} />)}</colgroup>
    <thead><tr><th className="isp7s-thd-corner" scope="col"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" /></svg><span className="isp7s-thd-corner-column">{columnLabel}</span><span className="isp7s-thd-corner-row">{rowLabel}</span></th>
      {columns.map((value, column) => <th key={column} scope="col" data-active={activeColumns.includes(column) || undefined}>{numberText(value)}</th>)}
    </tr></thead>
    <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>
      <th scope="row" data-active={activeRows.includes(rowIndex) || undefined}>{numberText(row)}</th>
      {columns.map((_, columnIndex) => <td key={columnIndex} data-active={activeRows.includes(rowIndex) && activeColumns.includes(columnIndex) || undefined}>{numberText(values[rowIndex]?.[columnIndex] ?? NaN)}</td>)}
    </tr>)}</tbody>
  </table></div>;
}
