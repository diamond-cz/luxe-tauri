import type { CSSProperties } from "react";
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

export function ThdTable({ columns, rows, values, rowLabel, columnLabel, activeRows, activeColumns, placeholder = false, compact = false,
  editing, label = "CAE", inputKey = label, onPendingChange, maxToneGain }: {
  columns: readonly number[]; rows: readonly number[]; values: readonly (readonly number[])[]; rowLabel: string; columnLabel: string;
  activeRows: readonly number[]; activeColumns: readonly number[]; placeholder?: boolean; compact?: boolean;
  editing?: CaeThdEditing | null; label?: string; inputKey?: string;
  onPendingChange?: (key: string, pending: boolean) => void;
  maxToneGain?: { values: readonly number[]; activeRows: readonly number[]; editing?: CaeGainEditing | null };
}) {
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
    <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>
      {gainCell(rowIndex)}
      <th scope="row" data-active={activeRows.includes(rowIndex) || undefined}>{number(row, { kind: "bv", index: rowIndex })}</th>
      {columns.map((_, columnIndex) => <td key={columnIndex} data-active={activeRows.includes(rowIndex) && activeColumns.includes(columnIndex) || undefined}>{number(values[rowIndex]?.[columnIndex] ?? NaN, { kind: "values", index: rowIndex * columns.length + columnIndex })}</td>)}
    </tr>)}</tbody>
  </table></div>;
}
