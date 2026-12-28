import { useTranslation } from "react-i18next";
import { nsFormulaNumber, probabilityTrace } from "./NsAreaFormulaDetails";

interface Curve { x0: number; x1: number; y0: number; y1: number }

export function NsProbabilityFormulaDetails({ source, bv, cdf, recorded, calculated }: {
  source: { bv: Curve; cdf: Curve } | null;
  bv: number;
  cdf: number;
  recorded: { bv: number; cdf: number; probability: number };
  calculated: { bv: number; cdf: number; probability: number };
}) {
  const { t } = useTranslation();
  const n = nsFormulaNumber;
  const display = (value: number) => Number.isFinite(value) ? (Math.abs(value) < 0.05 ? 0 : value).toFixed(1) : "-";
  const interpolate = (input: number, curve: Curve | undefined) => {
    const trace = probabilityTrace(input, curve);
    if (!trace) return "-";
    if (trace.mode === "endpoint") return `${t("ns_area.endpoint_short")}: ${n(trace.result)}`;
    const difference = trace.right.y - trace.left.y;
    return `${n(trace.left.y)} ${difference < 0 ? "−" : "+"} ${n(Math.abs(difference))} × ${n(trace.ratio)}`;
  };
  const steps = [
    { label: t("ns_probability.bv_interpolation"), input: `BV = ${n(bv)}`, expression: interpolate(bv, source?.bv), result: display(calculated.bv) },
    { label: t("ns_probability.cdf_interpolation"), input: `CDF = ${n(cdf)}`, expression: interpolate(cdf, source?.cdf), result: display(calculated.cdf) },
    { label: t("ns_probability.blend"), input: "NS Prob", expression: `${n(calculated.bv)} × ${n(calculated.cdf)} / 1024`, result: display(calculated.probability) },
  ];
  const rows = [
    { label: "EXIF", values: [recorded.bv, recorded.cdf, recorded.probability] },
    { label: t("face_link_formula.parameter"), values: [calculated.bv, calculated.cdf, calculated.probability] },
    { label: t("target_formula.difference"), values: [calculated.bv - recorded.bv, calculated.cdf - recorded.cdf, calculated.probability - recorded.probability] },
  ];
  return <div className="isp7s-formula-panel min-w-0 px-4 py-3 text-[13px] leading-5" style={{ color: "var(--colorNeutralForeground1)", overflowWrap: "anywhere" }}>
    <div className="isp7s-formula-expression mb-2 grid gap-1 border-b pb-2" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
      <div>BV Prob = interp(BV); CDF Prob = interp(CDF)</div>
      <div>NS Prob = BV Prob × CDF Prob / 1024</div>
    </div>
    <table className="mb-3 w-full table-fixed border-collapse text-left" aria-label={t("ns_probability.summary")}>
      <thead><tr style={{ color: "var(--colorNeutralForeground3)" }}>
        {[t("face_link_formula.source"), "BV Prob", "CDF Prob", "NS Prob"].map((label) => <th key={label} scope="col" className="break-words px-1.5 pb-1 text-xs font-normal">{label}</th>)}
      </tr></thead>
      <tbody>{rows.map((row) => <tr key={row.label} className="border-t" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
        <th scope="row" className="break-words px-1.5 py-1 font-normal">{row.label}</th>
        {row.values.map((value, index) => <td key={index} className="break-words px-1.5 py-1 tabular-nums">
          {index === 2 ? <strong>{display(value)}</strong> : display(value)}
        </td>)}
      </tr>)}</tbody>
    </table>
    <table className="w-full table-fixed border-collapse text-left" aria-label={t("ns_area.steps_table")}>
      <colgroup><col style={{ width: "27%" }} /><col style={{ width: "53%" }} /><col style={{ width: "20%" }} /></colgroup>
      <thead><tr style={{ color: "var(--colorNeutralForeground3)" }}>
        {[t("ns_area.step"), t("ns_area.substitution"), t("face_link_formula.result")].map((label) => <th key={label} scope="col" className="break-words px-1.5 pb-1 text-xs font-normal">{label}</th>)}
      </tr></thead>
      <tbody>{steps.map((step, index) => <tr key={step.label} className="border-t" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
        <th scope="row" className="break-words px-1.5 py-1.5 align-top font-normal">{index + 1}. {step.label}</th>
        <td className="break-words px-1.5 py-1.5 align-top font-mono tabular-nums"><div>{step.input}</div>{step.expression}</td>
        <td className="break-words px-1.5 py-1.5 align-top font-semibold tabular-nums">{step.result}</td>
      </tr>)}</tbody>
    </table>
    <div className="mt-3 border-t pt-2 text-xs" style={{ borderColor: "var(--colorNeutralStroke2)", color: "var(--colorNeutralForeground3)" }}>
      BV Prob: [0][3][1].38 / .40 / .39 / .41<br />
      CDF Prob: [0][3][1][12].0 / .1; [0][3][1][13].0 / .1
    </div>
  </div>;
}
