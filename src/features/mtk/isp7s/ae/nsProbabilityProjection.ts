import type { NsProbabilityCurve } from "./model";
import { isFiniteNsProbabilityCurve, nsProbabilityCurveEndpoints, interpolateNsProbabilityCurve } from "./targetCalculations";

/** Numerical data only: no viewport, SVG positions, label collisions or hit targets. */
export function projectNsProbability(source: { bv: NsProbabilityCurve; cdf: NsProbabilityCurve } | null, bv: number, cdf: number) {
  const bvProb = source ? interpolateNsProbabilityCurve(source.bv, bv) : NaN;
  const cdfProb = source ? interpolateNsProbabilityCurve(source.cdf, cdf) : NaN;
  return { bvProb, cdfProb, computedProb: Number.isFinite(bvProb) && Number.isFinite(cdfProb) ? bvProb * cdfProb / 1024 : NaN };
}

/** Preserve the original padded axes, including descending/equal axes and NaN. */
export function nsProbabilityChartData(curve: NsProbabilityCurve | null, currentValue: number,
  curveId: "bv" | "cdf", fitContainer: boolean) {
  const activeCurve = curve && isFiniteNsProbabilityCurve(curve) ? curve : null;
  const endpoints = activeCurve ? nsProbabilityCurveEndpoints(activeCurve) : null;
  const currentYValue = activeCurve ? interpolateNsProbabilityCurve(activeCurve, currentValue) : NaN;
  const xValues = activeCurve ? [activeCurve.x0, activeCurve.x1, currentValue].filter(Number.isFinite) : [];
  const yValues = activeCurve ? [activeCurve.y0, activeCurve.y1, currentYValue, 1024].filter(Number.isFinite) : [1024];
  const rawXMin = xValues.length > 0 ? Math.min(...xValues) : 0;
  const rawXMax = xValues.length > 0 ? Math.max(...xValues) : 1024;
  const xPadRatio = fitContainer ? 0.14 : curveId === "cdf" ? 0.12 : 0.28;
  const xPad = Math.max(1, (rawXMax - rawXMin) * xPadRatio);
  const xMin = rawXMin === rawXMax ? rawXMin - 1 : rawXMin - xPad;
  const xMax = rawXMin === rawXMax ? rawXMax + 1 : rawXMax + xPad;
  const yMin = 0;
  const rawYMax = Math.max(1, ...yValues, yMin);
  const yMax = rawYMax * 1.2;
  return { axis: activeCurve ? { x0: activeCurve.x0, x1: activeCurve.x1 } : null,
    endpoints, currentYValue, xMin, xMax, yMin, yMax };
}
