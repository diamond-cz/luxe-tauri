import { useTranslation } from "react-i18next";
import type { Isp7sParamIdTable } from "@/types/isp7s";

const ROWS_PER_CARD = 40;

/** Read-only rows originate from the exact catalogue generation's ParamID header. */
export function ParamIdPage({ table }: { table: Isp7sParamIdTable | null }) {
  const { t } = useTranslation();
  if (!table || table.rows.length === 0) return <div role="status" className="p-4 text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
    {t(table ? "isp7s.param_ids.empty" : "isp7s.param_ids.missing")}
  </div>;
  const groups = Array.from({ length: Math.ceil(table.rows.length / ROWS_PER_CARD) }, (_, index) => table.rows.slice(index * ROWS_PER_CARD, (index + 1) * ROWS_PER_CARD));
  return <div className="isp7s-param-id-viewport" data-isp7s-chart-scroll="true">
    <div className="isp7s-param-id-grid">
      {groups.map((rows, index) => <section key={index} className="isp7s-param-id-card" aria-label={t("isp7s.param_ids.section", { index: index + 1 })}>
        <header className="isp7s-param-id-header">
          <strong>ae_group_ParamID.h</strong>
          <span className="truncate" title={table.path}>{t("isp7s.param_ids.lines", { start: rows[0].line, end: rows.at(-1)!.line })}</span>
        </header>
        <table className="isp7s-param-id-table" aria-label={t("isp7s.param_ids.section", { index: index + 1 })}>
          <colgroup><col /><col style={{ width: 84 }} /></colgroup>
          <thead className="sr-only"><tr><th scope="col">{t("isp7s.param_ids.name")}</th><th scope="col">ParamID</th></tr></thead>
          <tbody>{rows.map((row, at) => <tr key={`${row.line}:${at}`}>
            <th scope="row" title={`L${row.line}: ${row.label}`}>{row.label}</th>
            <td><span className="isp7s-param-id-value">{row.value}</span></td>
          </tr>)}</tbody>
        </table>
      </section>)}
    </div>
  </div>;
}
