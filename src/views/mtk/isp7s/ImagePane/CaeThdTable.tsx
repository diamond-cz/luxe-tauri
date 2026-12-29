import type { CSSProperties } from "react";
import { EditableNumberTableCell } from "./chartNumberCell";
import type { CaeThdEditing, CaeThdTarget } from "./caeThdEditing";
import { brightToneNumber } from "@/features/mtk/isp7s/ae/brightToneThd";

const numberText = (value: number) => Number.isFinite(value) ? String(value) : "—";
const frameStyle = (): CSSProperties => ({ width: "100%", minWidth: 0, height: "100%" });
const inputStyle = ({ focused }: { focused: boolean }): CSSProperties => ({
  width: "100%", minWidth: 0, height: "100%", minHeight: 22, padding: "0 2px", border: 0, borderRadius: 0,
  background: "transparent", color: "inherit", font: "inherit", textAlign: "center", outline: "none",
  boxShadow: focused ? "inset 0 0 0 1.5px var(--colorBrandForeground1)" : undefined,
});

export function ThdTable({ columns, rows, values, rowLabel, columnLabel, activeRows, activeColumns, placeholder = false,
  editing, label = "CAE", inputKey = label, onPendingChange }: {
  columns: readonly number[]; rows: readonly number[]; values: readonly (readonly number[])[]; rowLabel: string; columnLabel: string;
  activeRows: readonly number[]; activeColumns: readonly number[]; placeholder?: boolean;
  editing?: CaeThdEditing | null; label?: string; inputKey?: string;
  onPendingChange?: (key: string, pending: boolean) => void;
}) {
  const number = (value: number, target: CaeThdTarget) => {
    const cell = !placeholder && editing?.cell(target);
    if (!cell || !editing) return numberText(value);
    const key = `${inputKey}:${target.kind}:${target.index}`;
    return <EditableNumberTableCell key={key} value={cell.value} editable ariaLabel={`${label} ${target.kind} ${target.index}`}
      className="isp7s-thd-editable" frameStyle={frameStyle} inputStyle={inputStyle}
      validateValue={text => Number.isFinite(brightToneNumber(text))}
      onCommit={text => editing.commit(target, text)} onSourceJump={() => editing.jump(target, `CAE.${label}`)}
      onPendingChange={pending => onPendingChange?.(key, pending)} />;
  };
  return <div className="isp7s-thd-table-scroll" data-placeholder={placeholder || undefined}><table className="isp7s-thd-table" aria-label={`${rowLabel} / ${columnLabel}`} style={{ "--isp7s-thd-columns": columns.length } as CSSProperties}>
    <colgroup><col style={{ width: 76 }} />{columns.map((_, column) => <col key={column} />)}</colgroup>
    <thead><tr><th className="isp7s-thd-corner" scope="col"><svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" /></svg><span className="isp7s-thd-corner-column">{columnLabel}</span><span className="isp7s-thd-corner-row">{rowLabel}</span></th>
      {columns.map((value, column) => <th key={column} scope="col" data-active={activeColumns.includes(column) || undefined}>{number(value, { kind: "b2d", index: column })}</th>)}
    </tr></thead>
    <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>
      <th scope="row" data-active={activeRows.includes(rowIndex) || undefined}>{number(row, { kind: "bv", index: rowIndex })}</th>
      {columns.map((_, columnIndex) => <td key={columnIndex} data-active={activeRows.includes(rowIndex) && activeColumns.includes(columnIndex) || undefined}>{number(values[rowIndex]?.[columnIndex] ?? NaN, { kind: "values", index: rowIndex * columns.length + columnIndex })}</td>)}
    </tr>)}</tbody>
  </table></div>;
}
