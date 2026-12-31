import { memo, useMemo, type CSSProperties } from "react";
import { caeHeatmap, type CaePoint, type SelectCaeImages } from "@/features/mtk/isp7s/ae/caeStatistics";
import { CaeScatter } from "./CaeScatter";
import { EditableNumberTableCell } from "./chartNumberCell";
import type { CaeGainEditing, CaeThdCell, CaeThdEditing, CaeThdTarget } from "./caeThdEditing";
import { brightToneNumber } from "@/features/mtk/isp7s/ae/brightToneThd";

const COLUMN_WIDTHS = {
  regular: { bv: 76, gain: 76, value: 48 },
  compact: { bv: 48, gain: 60, value: 44 },
} as const;
const numberText = (value: number) => Number.isFinite(value) ? String(value) : "—";
const frameStyle = (): CSSProperties => ({ width: "100%", minWidth: 0, height: "100%" });
const inputStyle = ({ focused }: { focused: boolean }): CSSProperties => ({
  width: "100%", minWidth: 0, height: "100%", minHeight: 22, padding: "0 2px", border: 0, borderRadius: 0,
  background: "transparent", color: "inherit", font: "inherit", textAlign: "center", outline: "none",
  boxShadow: focused ? "inset 0 0 0 1.5px var(--colorBrandForeground1)" : undefined,
});

type Heatmap = ReturnType<typeof caeHeatmap>;
type ThdTableProps = {
  columns: readonly number[]; rows: readonly number[]; values: readonly (readonly number[])[]; rowLabel: string; columnLabel: string;
  activeRows: readonly number[]; activeColumns: readonly number[]; placeholder?: boolean; compact?: boolean;
  editing?: CaeThdEditing | null; label?: string; inputKey?: string;
  onPendingChange?: (key: string, pending: boolean) => void;
  heatmapPoints?: readonly CaePoint[];
  showHitCounts?: boolean;
  hitLabel?: (bv: number, axisLabel: string, axis: number, count: number) => string;
  onSelectImages?: SelectCaeImages;
  scatterPoints?: readonly CaePoint[];
  currentImagePath?: string;
  selectedHeatmapPaths?: readonly string[];
  onScatterSelect?: SelectCaeImages;
  maxToneGain?: { values: readonly number[]; activeRows: readonly number[]; editing?: CaeGainEditing | null };
};

export function ThdTable(props: ThdTableProps) {
  const heatmap = props.heatmapPoints && !props.placeholder
    ? caeHeatmap(props.heatmapPoints, { bv: props.rows, b2d: props.columns }) : null;
  return renderThdTable(props, heatmap);
}

const sameIndices = (a: readonly number[], b: readonly number[]) => a === b || a.length === b.length && a.every((index, i) => index === b[i]);

export const MemoThdTable = memo(function ThdTable(props: ThdTableProps) {
  const { heatmapPoints, placeholder, rows, columns } = props;
  const heatmap = useMemo(() => heatmapPoints && !placeholder ? caeHeatmap(heatmapPoints, { bv: rows, b2d: columns }) : null,
    [heatmapPoints, placeholder, rows, columns]);
  return renderThdTable(props, heatmap);
}, (a, b) => {
  const sameGain = a.maxToneGain === b.maxToneGain || Boolean(a.maxToneGain && b.maxToneGain
    && a.maxToneGain.values === b.maxToneGain.values && a.maxToneGain.editing === b.maxToneGain.editing
    && sameIndices(a.maxToneGain.activeRows, b.maxToneGain.activeRows));
  return sameGain && sameIndices(a.activeRows, b.activeRows) && sameIndices(a.activeColumns, b.activeColumns)
    && Object.keys(a).length === Object.keys(b).length
    && (Object.keys(a) as (keyof ThdTableProps)[]).every(key => key === "activeRows" || key === "activeColumns" || key === "maxToneGain" || Object.is(a[key], b[key]));
});

function renderThdTable({ columns, rows, values, rowLabel, columnLabel, activeRows, activeColumns, placeholder = false, compact = false,
  editing, label = "CAE", inputKey = label, onPendingChange, maxToneGain, showHitCounts, hitLabel, onSelectImages,
  scatterPoints, currentImagePath, selectedHeatmapPaths, onScatterSelect }: ThdTableProps, heatmap: Heatmap) {
  const numberContent = (value: number, cell: CaeThdCell | null | undefined, suffix: string,
    commit: (text: string) => boolean, jump: () => void) => {
    if (!cell || placeholder) return numberText(value);
    const key = `${inputKey}:${suffix}`;
    return <EditableNumberTableCell key={key} value={cell.value} editable ariaLabel={`${label} ${suffix.replace(":", " ")}`}
      className="isp7s-thd-editable" frameStyle={frameStyle} inputStyle={inputStyle}
      validateValue={text => Number.isFinite(brightToneNumber(text))}
      onCommit={commit} onSourceJump={jump}
      onPendingChange={pending => onPendingChange?.(key, pending)} />;
  };
  const number = (value: number, target: CaeThdTarget) => numberContent(value, editing?.cell(target), `${target.kind}:${target.index}`,
    text => editing?.commit(target, text) === true, () => editing?.jump(target, `CAE.${label}`));
  const widths = COLUMN_WIDTHS[compact ? "compact" : "regular"];
  const gainColumn = maxToneGain && <col style={{ width: widths.gain }} />;
  const gainHeader = maxToneGain && <th className="isp7s-max-tone-gain" scope="col">MaxGain</th>;
  const gainCell = (rowIndex: number) => maxToneGain && <td className="isp7s-max-tone-gain" data-active={maxToneGain.activeRows.includes(rowIndex) || undefined}>
    {numberContent(maxToneGain.values[rowIndex] ?? NaN, maxToneGain.editing?.cell(rowIndex), `MaxToneGain:${rowIndex}`,
      text => maxToneGain.editing?.commit(rowIndex, text) === true, () => maxToneGain.editing?.jump(rowIndex, `CAE.${label}.MaxToneGain`))}
  </td>;
  return <div className="isp7s-thd-table-scroll" data-placeholder={placeholder || undefined}><table className="isp7s-thd-table" aria-label={`${rowLabel} / ${columnLabel}`}
    data-max-tone-gain={maxToneGain ? "true" : undefined} data-compact={compact || undefined}
    style={{ "--isp7s-thd-columns": columns.length, "--isp7s-thd-axis-width": `${widths.bv}px`,
      "--isp7s-thd-column-min-width": `${widths.value}px`, "--isp7s-thd-extra-width": maxToneGain ? `${widths.gain}px` : "0px" } as CSSProperties}>
    <colgroup>{gainColumn}<col style={{ width: widths.bv }} />{columns.map((_, column) => <col key={column} />)}</colgroup>
    <thead><tr>
      {gainHeader}
      <th className="isp7s-thd-corner" scope="col"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" /></svg><span className="isp7s-thd-corner-column">{columnLabel}</span><span className="isp7s-thd-corner-row">{rowLabel}</span></th>
      {columns.map((value, column) => <th key={column} scope="col" data-active={activeColumns.includes(column) || undefined}>{number(value, { kind: "b2d", index: column })}</th>)}
    </tr></thead>
    <tbody className={scatterPoints?.length ? "isp7s-cae-scatter-body" : undefined}>{rows.map((row, rowIndex) => <tr key={rowIndex}>
      {gainCell(rowIndex)}
      <th scope="row" data-active={activeRows.includes(rowIndex) || undefined}>{number(row, { kind: "bv", index: rowIndex })}</th>
      {columns.map((column, columnIndex) => {
        const hit = heatmap?.counts[rowIndex * columns.length + columnIndex] ?? 0;
        const active = activeRows.includes(rowIndex) && activeColumns.includes(columnIndex);
        const target: CaeThdTarget = { kind: "values", index: rowIndex * columns.length + columnIndex };
        const countMode = Boolean(heatmap && showHitCounts);
        const strength = heatmap?.max ? Math.log1p(hit) / Math.log1p(heatmap.max) : 0;
        const hint = heatmap ? hitLabel?.(row, columnLabel, column, hit) : undefined;
        const content = countMode ? hit && onSelectImages ? <button type="button" className="isp7s-cae-hit-button"
          data-source-input-barrier aria-label={hint} onClick={() => onSelectImages?.(heatmap?.pathsAt(rowIndex, columnIndex) ?? [])}>{hit}</button> : hit
          : number(values[rowIndex]?.[columnIndex] ?? NaN, target);
        const scatter = rowIndex === 0 && columnIndex === 0 && scatterPoints?.length ? <CaeScatter points={scatterPoints}
          label={label} axis={columnLabel} table={{ bv: rows, b2d: columns }} currentImagePath={currentImagePath}
          selectedPaths={selectedHeatmapPaths} onSelectImages={onScatterSelect} /> : null;
        return <td key={columnIndex} data-cae-hit={hit || undefined} data-active={active || undefined} title={hint}
          onContextMenu={countMode && editing?.cell(target) ? event => {
            event.preventDefault();
            editing.jump(target, `CAE.${label}`);
          } : undefined}
          style={heatmap ? {
            background: hit ? `color-mix(in srgb, var(--face-heat-high) ${Math.round(20 + strength * 60)}%, var(--face-heat-low))` : "var(--colorNeutralBackground2)",
            color: hit ? "var(--face-heat-fg)" : "var(--colorNeutralForeground3)",
            boxShadow: active ? "inset 0 0 0 1px var(--colorBrandStroke1)" : undefined,
          } : undefined}>
          {scatter ? <>{content}{scatter}</> : content}
        </td>;
      })}
    </tr>)}</tbody>
  </table></div>;
}
