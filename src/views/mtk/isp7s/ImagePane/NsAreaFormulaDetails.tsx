import { useTranslation } from "react-i18next";

interface Curve { x0: number; x1: number; y0: number; y1: number }
interface Source {
  bvPath: string;
  thdPath: string;
  bvValues: number[];
  thdValues: number[];
  flatProb: Curve;
  skyProb?: Curve;
}
interface Calculation {
  interpolatedThd: number;
  flatThd: number;
  interpolatedProb: number;
  flatMixedThd: number;
  interpolatedSkyProb: number;
  finalThd: number;
}

export const nsFormulaNumber = (value: number) => Number.isFinite(value) ? String(Number(value.toFixed(6))) : "-";

/** Describe the same sorted, finite, piecewise-linear points used by the chart.
 * This is presentation only: displayed arithmetic never feeds the calculator. */
export function nsInterpolationTrace(input: number, xValues: number[], yValues: number[]) {
  if (!Number.isFinite(input)) return null;
  const points = xValues.slice(0, yValues.length).map((x, index) => ({ x, y: yValues[index] }))
    .filter(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)).sort((a, b) => a.x - b.x);
  if (!points.length) return null;
  const first = points[0], last = points[points.length - 1];
  if (points.length === 1 || input <= first.x || input >= last.x) {
    const endpoint = input <= first.x || points.length === 1 ? first : last;
    return { mode: "endpoint" as const, input, left: endpoint, right: endpoint, ratio: 0, result: endpoint.y };
  }
  const rightIndex = points.findIndex((point, index) => index > 0 && input <= point.x);
  const left = points[rightIndex - 1], right = points[rightIndex];
  const ratio = right.x === left.x ? 0 : (input - left.x) / (right.x - left.x);
  return { mode: "linear" as const, input, left, right, ratio, result: left.y + (right.y - left.y) * ratio };
}

export function probabilityTrace(input: number, curve: Curve | undefined) {
  if (!curve || ![curve.x0, curve.x1, curve.y0, curve.y1].every(Number.isFinite) || curve.x0 === curve.x1) return null;
  return nsInterpolationTrace(input, [curve.x0, curve.x1], [curve.y0, curve.y1]);
}

export function NsAreaFormulaDetails({ source, calculation, bv, nsEvd, recordedThd, isBt }: {
  source: Source | null;
  calculation: Calculation;
  bv: number;
  nsEvd: number;
  recordedThd: number;
  isBt: boolean;
}) {
  const { t } = useTranslation();
  const n = nsFormulaNumber;
  const baseName = isBt ? "NS_BrightTone_THD" : "NS_Normal_THD";
  const resultName = isBt ? "NS_BT_THD" : "NS_OE_THD";
  const { interpolatedThd, flatThd, interpolatedProb, flatMixedThd, interpolatedSkyProb, finalThd } = calculation;
  const interpolationLines = (trace: ReturnType<typeof nsInterpolationTrace>, axis: string, name: string, result: number) => {
    if (!trace) return [t("ns_area.unavailable")];
    const { left, right, input, ratio } = trace;
    if (trace.mode === "endpoint") return [
      `${axis} = ${n(input)}; ${axis}_endpoint = ${n(left.x)}; ${name}_endpoint = ${n(left.y)}`,
      t("ns_area.endpoint"), `${name} = ${n(result)}`,
    ];
    return [
      `${axis}_L = ${n(left.x)}, ${axis}_H = ${n(right.x)}; ${name}_L = ${n(left.y)}, ${name}_H = ${n(right.y)}`,
      `Δ${axis} = ${axis}_H − ${axis}_L = ${n(right.x)} − (${n(left.x)}) = ${n(right.x - left.x)}`,
      `Δ${name} = ${name}_H − ${name}_L = ${n(right.y)} − (${n(left.y)}) = ${n(right.y - left.y)}`,
      `r = (${axis} − ${axis}_L) / Δ${axis} = (${n(input)} − (${n(left.x)})) / ${n(right.x - left.x)} = ${n(ratio)}`,
      `Δ${name} × r = ${n(right.y - left.y)} × ${n(ratio)} = ${n((right.y - left.y) * ratio)}`,
      `${name} = ${name}_L + Δ${name} × r = ${n(left.y)} + (${n(right.y - left.y)}) × ${n(ratio)} = ${n(result)}`,
    ];
  };
  const mixLines = (inputName: string, input: number, probabilityName: string, probability: number, outputName: string, output: number) => [
    `${outputName} = ${inputName} − (${inputName} − NS_Flat_THD) × ${probabilityName} / 1024`,
    `NS_Flat_THD = ${n(flatThd)}`,
    `ΔTHD = ${inputName} − NS_Flat_THD = ${n(input)} − ${n(flatThd)} = ${n(input - flatThd)}`,
    `P = ${probabilityName} / 1024 = ${n(probability)} / 1024 = ${n(probability / 1024)}`,
    `ΔTHD × P = ${n(input - flatThd)} × ${n(probability / 1024)} = ${n((input - flatThd) * probability / 1024)}`,
    `${outputName} = ${inputName} − ΔTHD × P = ${n(input)} − (${n((input - flatThd) * probability / 1024)}) = ${n(output)}`,
  ];
  const thdTrace = source ? nsInterpolationTrace(bv, source.bvValues, source.thdValues) : null;
  const flatTrace = probabilityTrace(nsEvd, source?.flatProb);
  const skyTrace = probabilityTrace(bv, source?.skyProb);
  const steps = [
    { key: "thd_interpolation", source: `${source?.bvPath ?? "-"} / ${source?.thdPath ?? "-"}`,
      lines: interpolationLines(thdTrace, "BV", baseName, interpolatedThd) },
    { key: "flat_probability", source: "[0][3][1].34 / .36 / .35 / .37",
      lines: [
        `NS_EVD_X0 = ${n(source?.flatProb.x0 ?? NaN)}, NS_EVD_X1 = ${n(source?.flatProb.x1 ?? NaN)}; P0 = ${n(source?.flatProb.y0 ?? NaN)}, P1 = ${n(source?.flatProb.y1 ?? NaN)}`,
        ...interpolationLines(flatTrace, "NS_EVD", "NS_Flat_Prob", interpolatedProb),
        `Pflat = ${n(interpolatedProb)} / 1024 = ${n(interpolatedProb / 1024)} (${n(interpolatedProb / 1024 * 100)}%)`] },
    { key: "flat_blend", source: "NS_Flat_THD: [0][3][1].26",
      lines: mixLines(baseName, interpolatedThd, "NS_Flat_Prob", interpolatedProb, isBt ? "NS_BrightTone_THD'" : resultName, flatMixedThd) },
    ...(isBt ? [
      { key: "sky_probability", source: "[0][3][1].43 / .45 / .44 / .46",
        lines: [
          `BV_X0 = ${n(source?.skyProb?.x0 ?? NaN)}, BV_X1 = ${n(source?.skyProb?.x1 ?? NaN)}; P0 = ${n(source?.skyProb?.y0 ?? NaN)}, P1 = ${n(source?.skyProb?.y1 ?? NaN)}`,
          ...interpolationLines(skyTrace, "BV", "NS_SKY_BV_Prob", interpolatedSkyProb),
          `Psky = ${n(interpolatedSkyProb)} / 1024 = ${n(interpolatedSkyProb / 1024)} (${n(interpolatedSkyProb / 1024 * 100)}%)`] },
      { key: "sky_blend", source: "NS_Flat_THD: [0][3][1].26",
        lines: mixLines("NS_BrightTone_THD'", flatMixedThd, "NS_SKY_BV_Prob", interpolatedSkyProb, resultName, finalThd) },
    ] : []),
    { key: "result", source: `EXIF: ${isBt ? "AE_TAG_NS_BT_FINAL_THD" : "AE_TAG_NS_NORMAL_FINAL_THD"}`,
      lines: [`${resultName} = ${n(finalThd)}`, `EXIF = ${n(recordedThd)}`,
        `Δ = ${resultName} − EXIF = ${n(finalThd)} − (${n(recordedThd)}) = ${n(finalThd - recordedThd)}`] },
  ];
  const shortNumber = (value: number) => Number.isFinite(value) ? (Math.abs(value) < 0.05 ? 0 : value).toFixed(1) : "-";
  const percent = (probability: number) => Number.isFinite(probability) ? `${shortNumber(probability / 1024 * 100)}%` : "-";
  const interpolation = (trace: ReturnType<typeof nsInterpolationTrace>, result: number) => {
    if (!trace || !Number.isFinite(result)) return "-";
    if (trace.mode === "endpoint") return `${t("ns_area.endpoint_short")}: ${n(result)}`;
    const difference = trace.right.y - trace.left.y;
    return `${n(trace.left.y)} ${difference < 0 ? "−" : "+"} ${n(Math.abs(difference))} × ${n(trace.ratio)}`;
  };
  const blend = (input: number, probability: number) =>
    `${n(input)} × (1 − ${n(probability / 1024)}) + ${n(flatThd)} × ${n(probability / 1024)}`;
  const probability = (trace: ReturnType<typeof nsInterpolationTrace>, result: number) =>
    !trace || !Number.isFinite(result) ? "-" : trace.mode === "endpoint"
      ? `${n(result)} / 1024 (${t("ns_area.endpoint_short")})` : `(${interpolation(trace, result)}) / 1024`;
  const formulas = [
    `NS_Flat_THD = ${n(flatThd)}; Pflat = NS_Flat_Prob / 1024${isBt ? "; Psky = NS_SKY_BV_Prob / 1024" : ""}`,
    `${isBt ? "NS_BrightTone_THD'" : resultName} = ${baseName} × (1 − Pflat) + NS_Flat_THD × Pflat`,
    ...(isBt ? ["NS_BT_THD = NS_BrightTone_THD' × (1 − Psky) + NS_Flat_THD × Psky"] : []),
  ];
  const summarySteps = [
    { title: "thd_interpolation", expression: interpolation(thdTrace, interpolatedThd), result: shortNumber(interpolatedThd) },
    { title: "flat_probability_short", expression: probability(flatTrace, interpolatedProb), result: percent(interpolatedProb) },
    { title: "flat_blend", expression: blend(interpolatedThd, interpolatedProb), result: shortNumber(flatMixedThd) },
    ...(isBt ? [
      { title: "sky_probability_short", expression: probability(skyTrace, interpolatedSkyProb), result: percent(interpolatedSkyProb) },
      { title: "sky_blend", expression: blend(flatMixedThd, interpolatedSkyProb), result: shortNumber(finalThd) },
    ] : []),
  ];
  const comparison = [
    { source: "EXIF", values: ["-", "-", ...(isBt ? ["-"] : []), shortNumber(recordedThd)] },
    { source: t("face_link_formula.parameter"), values: [shortNumber(interpolatedThd), percent(interpolatedProb),
      ...(isBt ? [percent(interpolatedSkyProb)] : []), shortNumber(finalThd)] },
    { source: t("target_formula.difference"), values: ["-", "-", ...(isBt ? ["-"] : []), shortNumber(finalThd - recordedThd)] },
  ];
  return <div className="isp7s-formula-panel min-w-0 px-4 py-3 text-[13px] leading-5" style={{ color: "var(--colorNeutralForeground1)", overflowWrap: "anywhere" }}>
    <div className="isp7s-formula-expression mb-2 grid gap-1 border-b pb-2" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
      {formulas.map((formula) => <div key={formula}>{formula}</div>)}
    </div>
    <table className="mb-3 w-full table-fixed border-collapse text-left" aria-label={t("ns_area.summary")}>
      <colgroup><col style={{ width: "20%" }} />{comparison[0].values.map((_, index) => <col key={index} />)}</colgroup>
      <thead><tr style={{ color: "var(--colorNeutralForeground3)" }}>
        {[t("face_link_formula.source"), t("ns_area.table_thd"), "Pflat", ...(isBt ? ["Psky"] : []), t("face_link_formula.result")].map((label) =>
          <th key={label} scope="col" className="break-words px-1.5 pb-1 text-xs font-normal">{label}</th>)}
      </tr></thead>
      <tbody>{comparison.map((row) => <tr key={row.source} className="border-t" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
        <th scope="row" className="break-words px-1.5 py-1 font-normal">{row.source}</th>
        {row.values.map((value, index) => <td key={index} className="break-words px-1.5 py-1 tabular-nums">
          {index === row.values.length - 1 ? <strong>{value}</strong> : value}
        </td>)}
      </tr>)}</tbody>
    </table>
    <table className="w-full table-fixed border-collapse text-left" aria-label={t("ns_area.steps_table")}>
      <colgroup><col style={{ width: "22%" }} /><col style={{ width: "59%" }} /><col style={{ width: "19%" }} /></colgroup>
      <thead><tr style={{ color: "var(--colorNeutralForeground3)" }}>
        {[t("ns_area.step"), t("ns_area.substitution"), t("face_link_formula.result")].map((label) =>
          <th key={label} scope="col" className="break-words px-1.5 pb-1 text-xs font-normal">{label}</th>)}
      </tr></thead>
      <tbody>{summarySteps.map((step, index) => <tr key={step.title} className="border-t" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
        <th scope="row" className="break-words px-1.5 py-1.5 align-top font-normal">{index + 1}. {t(`ns_area.${step.title}`)}</th>
        <td className="break-words px-1.5 py-1.5 align-top font-mono tabular-nums">{step.expression}</td>
        <td className="break-words px-1.5 py-1.5 align-top font-semibold tabular-nums">{step.result}</td>
      </tr>)}</tbody>
    </table>
    <details className="mt-3 border-t pt-2" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
      <summary className="cursor-pointer text-xs" style={{ color: "var(--colorNeutralForeground2)" }}>{t("ns_area.full_details")}</summary>
      <div className="mt-3 grid gap-3 text-xs">
        <div className="font-mono tabular-nums">BV = {n(bv)} / NS_EVD = {n(nsEvd)}</div>
        <div style={{ color: "var(--colorNeutralForeground3)" }}>{t("ns_area.precision")}</div>
        {steps.map((step, index) => <section key={step.key} className="min-w-0 border-t pt-2" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
          <div className="font-semibold">{index + 1}. {t(`ns_area.${step.key}`)}</div>
          <div className="mb-1 break-words" style={{ color: "var(--colorNeutralForeground3)" }}>{step.source}</div>
          {step.lines.map((line, lineIndex) => <code key={lineIndex} className="block whitespace-normal break-words font-mono tabular-nums">{line}</code>)}
        </section>)}
      </div>
    </details>
  </div>;
}
