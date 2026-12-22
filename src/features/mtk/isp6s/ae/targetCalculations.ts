// Pure AE calculations: no React, stores, IPC, caches or asynchronous work.
import type {
  HsTargetTermId,
  NsTargetTermId,
  HsWeightToneId,
  HsWeightSource,
  HsAreaSource,
  HsAreaSourceConfig,
  HsYSource,
  NsLowBndBounds,
  NsProbabilityCurve,
  NsNorTSource,
  NsAreaComputation,
  FaceBvDrTableSource,
  FaceProbTableRow,
  FaceProbSource,
  FaceProbabilityAxis,
  FaceFbtSource,
  NormalTargetFormulaSource,
  NormalTargetParameterValues,
  FaceTargetInputs,
  HsYFinalYComparison,
} from "./model";

export const HS_Y_BRIGHT_NODE_COUNT = 7;

export const HS_Y_PSEUDO_ROW_COUNT = 3;

export const HS_Y_PSEUDO_COLUMN_COUNT = 8;

export const HS_Y_EXIF_KEYS = {
  DT: "AE_TAG_HSV6_DT_FINAL_Y",
  MT: "AE_TAG_HSV6_MT_FINAL_Y",
  BT: "AE_TAG_HSV6_BT_FINAL_Y",
  CLIP: "AE_TAG_OEV6_Final_OE",
  LE_OE: "AE_TAG_OEV6_RGBMax_OE",
  LTM_OE: "AE_TAG_OEV6_LTM_OE",
  BT_ORIG: "AE_TAG_HSV6_BT_ORIG_Y",
  BT_OECORR: "AE_TAG_HSV6_BT_OECORR_Y",
  BT_FINAL: "AE_TAG_HSV6_BT_FINAL_Y",
} as const;

export const HS_TARGET_TERM_ORDER: HsTargetTermId[] = ["BT", "MT", "DT"];

export const HS_TARGET_WEIGHT_TONE_BY_ID: Record<HsTargetTermId, HsWeightToneId> = {
  BT: "bright",
  MT: "middle",
  DT: "dark",
};

export const HS_WEIGHT_BV_PATH = "[0][3][1][40]" as const;

export const HS_WEIGHT_DR_B2D_PATH = "[0][3][1][41]" as const;

export const HS_WEIGHT_MID_PATH = "[0][3][1][42]" as const;

export const HS_WEIGHT_VALUE_PATH = "[0][3][1][43]" as const;

export const HS_BRIGHT_AREA_ROW_HEADER_PATH = "[0][3][1][25]" as const;

export const HS_BRIGHT_AREA_COLUMN_HEADER_PATH = "[0][3][1][27]" as const;

export const HS_BRIGHT_AREA_VALUE_PATH = "[0][3][1][28]" as const;

export const HS_BRIGHT_AREA_ROW_COUNT_PATH = "[0][3][1].93" as const;

export const HS_BRIGHT_AREA_COLUMN_COUNT_PATH = "[0][3][1].94" as const;

export const HS_BRIGHT_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_BRIGHT_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_BRIGHT_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_BRIGHT_AREA_VALUE_PATH,
  rowCountPath: HS_BRIGHT_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_BRIGHT_AREA_COLUMN_COUNT_PATH,
};

export const HS_MIDDLE_AREA_ROW_HEADER_PATH = "[0][3][1][33]" as const;

export const HS_MIDDLE_AREA_COLUMN_HEADER_PATH = "[0][3][1][35]" as const;

export const HS_MIDDLE_AREA_VALUE_PATH = "[0][3][1][36]" as const;

export const HS_MIDDLE_AREA_ROW_COUNT_PATH = "[0][3][1].98" as const;

export const HS_MIDDLE_AREA_COLUMN_COUNT_PATH = "[0][3][1].99" as const;

export const HS_MIDDLE_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_MIDDLE_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_MIDDLE_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_MIDDLE_AREA_VALUE_PATH,
  rowCountPath: HS_MIDDLE_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_MIDDLE_AREA_COLUMN_COUNT_PATH,
};

export const HS_DARK_AREA_ROW_HEADER_PATH = "[0][3][1][37]" as const;

export const HS_DARK_AREA_COLUMN_HEADER_PATH = "[0][3][1][38]" as const;

export const HS_DARK_AREA_VALUE_PATH = "[0][3][1][39]" as const;

export const HS_DARK_AREA_ROW_COUNT_PATH = "[0][3][1].100" as const;

export const HS_DARK_AREA_COLUMN_COUNT_PATH = "[0][3][1].101" as const;

export const HS_DARK_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_DARK_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_DARK_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_DARK_AREA_VALUE_PATH,
  rowCountPath: HS_DARK_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_DARK_AREA_COLUMN_COUNT_PATH,
};

export const HS_TARGET_INPUTS = [
  {
    id: "BT",
    label: "BT",
    thdKey: "AE_TAG_HSV6_BT_THD",
    yKey: "AE_TAG_HSV6_BT_Final_Y",
    wetKey: "AE_TAG_HSV6_BT_WET",
    targetKey: "AE_TAG_HSV6_BT_TARGET",
  },
  {
    id: "MT",
    label: "MT",
    thdKey: "AE_TAG_HSV6_MT_THD",
    yKey: "AE_TAG_HSV6_MT_Final_Y",
    wetKey: "AE_TAG_HSV6_MT_WET",
    targetKey: "AE_TAG_HSV6_MT_TARGET",
  },
  {
    id: "DT",
    label: "DT",
    thdKey: "AE_TAG_HSV6_DT_THD",
    yKey: "AE_TAG_HSV6_DT_Final_Y",
    wetKey: "AE_TAG_HSV6_DT_WET",
    targetKey: "AE_TAG_HSV6_DT_TARGET",
  },
] as const;

export const TOUCH_METER_TARGET_BV_LOW = 0;

export const TOUCH_METER_TARGET_BV_HIGH = 4000;

export function hasFiniteNsLowBndBounds(bounds: NsLowBndBounds | null): bounds is NsLowBndBounds {
  return Boolean(bounds && Number.isFinite(bounds.low) && Number.isFinite(bounds.limit));
}

export function clampNsLowBndTarget(value: number, bounds: NsLowBndBounds | null): number {
  if (!Number.isFinite(value) || !hasFiniteNsLowBndBounds(bounds)) return NaN;
  const min = Math.min(bounds.low, bounds.limit);
  const max = Math.max(bounds.low, bounds.limit);
  return clamp(value, min, max);
}

export function calculateNsTargetTerm(
  cwv: number,
  input: { id: NsTargetTermId; thd: string | null; y: string | null },
  bounds: NsLowBndBounds | null,
  areaComputation: NsAreaComputation | null,
) {
  // DT's parameter THD is also its lower bound; EXIF THD/target are recorded
  // comparison values and cannot substitute for the edited AE.cpp parameter.
  const thd = input.id === "DT" ? bounds?.low ?? NaN : areaComputation?.finalThd ?? parseFiniteNumber(input.thd);
  const y = parseFiniteNumber(input.y);
  const rawTarget = Number.isFinite(cwv) && Number.isFinite(thd) && Number.isFinite(y) && y > 0
    ? cwv * thd / y : NaN;
  return { thd, y, rawTarget, target: input.id === "DT" ? clampNsLowBndTarget(rawTarget, bounds) : rawTarget };
}

export function isFiniteNsProbabilityCurve(curve: NsProbabilityCurve): boolean {
  return Number.isFinite(curve.x0)
    && Number.isFinite(curve.x1)
    && Number.isFinite(curve.y0)
    && Number.isFinite(curve.y1)
    && curve.x0 !== curve.x1;
}

export function nsProbabilityCurveEndpoints(curve: NsProbabilityCurve): {
  left: { x: number; y: number; label: "X0" | "X1"; yLabel: "Y0" | "Y1" };
  right: { x: number; y: number; label: "X0" | "X1"; yLabel: "Y0" | "Y1" };
} {
  const point0 = { x: curve.x0, y: curve.y0, label: "X0" as const, yLabel: "Y0" as const };
  const point1 = { x: curve.x1, y: curve.y1, label: "X1" as const, yLabel: "Y1" as const };
  return point0.x <= point1.x
    ? { left: point0, right: point1 }
    : { left: point1, right: point0 };
}

export function interpolateNsProbabilityCurve(curve: NsProbabilityCurve, xValue: number): number {
  if (!Number.isFinite(xValue) || !isFiniteNsProbabilityCurve(curve)) return NaN;
  const { left, right } = nsProbabilityCurveEndpoints(curve);

  if (xValue <= left.x) return left.y;
  if (xValue >= right.x) return right.y;
  const ratio = (xValue - left.x) / (right.x - left.x);
  return left.y + ratio * (right.y - left.y);
}

export function calculateNsAreaComputation(
  source: NsNorTSource | null,
  bv: number,
  nsEvd: number,
): NsAreaComputation {
  const interpolatedThd = source ? interpolateNumericCurve(bv, source.bvValues, source.thdValues) : NaN;
  const flatThd = source?.flatSettings.flatThd.value ?? NaN;
  const interpolatedProb = source && isFiniteNsProbabilityCurve(source.flatProb)
    ? interpolateNsProbabilityCurve(source.flatProb, nsEvd)
    : NaN;
  const probabilityRatio = normaliseNsProbability(interpolatedProb);
  const flatMixedThd = Number.isFinite(interpolatedThd) && Number.isFinite(flatThd) && Number.isFinite(probabilityRatio)
    ? interpolatedThd - (interpolatedThd - flatThd) * probabilityRatio
    : NaN;
  const interpolatedSkyProb = source?.skyProb ? interpolateNsProbabilityCurve(source.skyProb, bv) : NaN;
  const finalThd = source?.skyProb
    ? Number.isFinite(flatMixedThd) && Number.isFinite(interpolatedSkyProb)
      ? flatMixedThd - (flatMixedThd - flatThd) * normaliseNsProbability(interpolatedSkyProb)
      : NaN
    : flatMixedThd;
  return { interpolatedThd, flatThd, interpolatedProb, flatMixedThd, interpolatedSkyProb, finalThd };
}

// A missing active term must not silently contribute zero to a weighted result.
// Zero-weight terms are inactive and do not require a target.
export function calculateNormalWeightedTarget(targets: number[], weights: number[]) {
  if (targets.length !== weights.length || weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    return { target: NaN, weight: NaN };
  }
  const weight = weights.reduce((sum, value) => sum + value, 0);
  const complete = targets.every((target, index) => weights[index] === 0 || Number.isFinite(target));
  const numerator = targets.reduce((sum, target, index) => sum + (weights[index] === 0 ? 0 : target * weights[index]), 0);
  return { target: complete && weight > 0 ? numerator / weight : NaN, weight };
}

export function calculateParameterNormalTargetFormula(values: NormalTargetParameterValues) {
  // Preserve full interpolation precision and distinguish unavailable values from real zeroes.
  const token = (value: number) => Number.isFinite(value) ? String(value) : null;
  return calculateNormalTargetFormula({
    mainTarget: token(values.mainTarget), mainWeight: token(values.mainWeight),
    hsTargets: values.hsTargets.map(token), hsWeights: values.hsWeights.map(token),
    nsTarget: token(values.nsTarget), nsProb: token(values.nsProb),
  }, true);
}

export function calculateNormalTargetFormula(source: NormalTargetFormulaSource, parameter = false) {
  const mainTarget = parseFiniteNumber(source.mainTarget);
  const mainWeight = parseFiniteNumber(source.mainWeight);
  const hsTargets = source.hsTargets.map(parseFiniteNumber);
  const hsWeights = source.hsWeights.map(parseFiniteNumber);
  const nsTarget = parseFiniteNumber(source.nsTarget);
  const nsProb = parseFiniteNumber(source.nsProb);
  const hs = calculateNormalWeightedTarget(hsTargets, hsWeights);
  // EXIF aggregates describe the recorded pipeline output; details remain visible
  // for comparison. Older EXIF without these tags falls back to the three terms.
  const hsTarget = source.hsTarget == null ? hs.target : parseFiniteNumber(source.hsTarget);
  const hsWeight = source.hsWeight == null ? hs.weight : parseFiniteNumber(source.hsWeight);
  const mtHsTarget = calculateNormalWeightedTarget([mainTarget, hsTarget], [mainWeight, hsWeight]).target;
  const finalTarget = Number.isFinite(nsProb) && nsProb >= 0 && nsProb <= 1024
    ? calculateNormalWeightedTarget([mtHsTarget, nsTarget], [1024 - nsProb, nsProb]).target
    : NaN;
  const weightSource = (tone: HsWeightToneId) => `HS Weight · ${HS_WEIGHT_VALUE_PATH} · ${tone} · interp(BV ${HS_WEIGHT_BV_PATH}, B2D ${HS_WEIGHT_DR_B2D_PATH}, Mid ${HS_WEIGHT_MID_PATH})`;
  const hsTermSource = (index: number, target: boolean) => {
    const tone = HS_TARGET_TERM_ORDER[index];
    if (!parameter) return `EXIF · AE_TAG_HSV6_${tone}_${target ? "TARGET" : "WET"}`;
    if (!target) return weightSource(HS_TARGET_WEIGHT_TONE_BY_ID[tone]);
    const area = [HS_BRIGHT_AREA_SOURCE_CONFIG, HS_MIDDLE_AREA_SOURCE_CONFIG, HS_DARK_AREA_SOURCE_CONFIG][index];
    return `CWV(EXIF) × HS ${["Bright", "Middle", "Dark"][index]} Area THD(${area.valuePath}; interp(BV ${area.rowHeaderPath}, ${["EVD", "CORR_B2M", "B2D"][index]} ${area.columnHeaderPath})) / ${HS_TARGET_INPUTS[index].yKey}(EXIF)`;
  };
  return {
    mtHsTarget,
    finalTarget,
    nsTarget,
    nsProb,
    sourceValues: [
      { name: "MainT_Tar", value: mainTarget, source: parameter ? "CWV(EXIF) × MainT THD(AE.cpp) / MTWV(EXIF)" : "EXIF · AE_TAG_MTV6_MAINT_TARGET" },
      { name: "MainT_Wt", value: mainWeight, source: parameter ? weightSource("target") : "EXIF · AE_TAG_HSV6_MAINT_WET" },
      ...hsTargets.flatMap((value, index) => [
        { name: `HS_${HS_TARGET_TERM_ORDER[index]}_Tar`, value, source: hsTermSource(index, true) },
        { name: `HS_${HS_TARGET_TERM_ORDER[index]}_Wt`, value: hsWeights[index], source: hsTermSource(index, false) },
      ]),
      { name: "HS_Tar", value: hsTarget, source: parameter || source.hsTarget == null
        ? "(HS_BT_Tar × HS_BT_Wt + HS_MT_Tar × HS_MT_Wt + HS_DT_Tar × HS_DT_Wt) / HS_Wt" : "EXIF · AE_TAG_HSV6_HS_TARGET" },
      { name: "HS_Wt", value: hsWeight, source: parameter || source.hsWeight == null
        ? "HS_BT_Wt + HS_MT_Wt + HS_DT_Wt" : "EXIF · AE_TAG_HSV6_HS_WET" },
      { name: "NS_Target", value: nsTarget, source: parameter ? "max(CWV × NorT_THD / NorT_Y, CWV × BT_THD / BT_Y, limit(CWV × DT_THD / DT_Y, low, high))" : `EXIF · ${source.nsTargetSource ?? "NS_Target"}` },
      { name: "NS_Prob", value: nsProb, source: parameter ? "NS Probability(AE.cpp) · BV_Prob × CDF_Prob / 1024" : "EXIF · AE_TAG_NS_PROB" },
    ],
    exifMtHsExpression: `(${formatComputedNumber(mainTarget)}*${formatComputedNumber(mainWeight)} + ${formatComputedNumber(hsTarget)}*${formatComputedNumber(hsWeight)}) / (${formatComputedNumber(mainWeight)} + ${formatComputedNumber(hsWeight)})`,
    exifFinalExpression: `${formatComputedNumber(mtHsTarget)} * (1024 - ${formatComputedNumber(nsProb)}) / 1024 + ${formatComputedNumber(nsTarget)} * ${formatComputedNumber(nsProb)} / 1024`,
  };
}

export function calculateFaceTargetMetrics(source: FaceFbtSource | null, input: FaceTargetInputs) {
  const { bv, dr, cwv, fdy, nsProb, exifNormalTarget, parameterNormalTarget, oeSys, exifThreshold, fltMode } = input;
  const fddrRa = selectFaceFddrRa(source?.fddrRa ?? null, input.fddr).result;
  const faceWeight = fltMode
    ? selectFaceFddrRa(source?.fdszRa ?? null, input.fdsz).result
    : calculateFaceProbFromParameters(source, input.bv, input.faceStsSize, input.faceStsLoc);
  const exifWeight = fltMode
    ? input.useParameterFdszRaForExif ? faceWeight : input.exifFdszRa
    : input.faceProb;
  const oethInterpolated = source ? interpolateFaceBvDrTableSource(source.oeth, bv, dr) : NaN;
  const nsOethInterpolated = source ? interpolateFaceBvDrTableSource(source.nsOeth, bv, dr) : NaN;
  const fdMinThInterpolated = source ? interpolateFaceBvDrTableSource(source.fdMinTh, bv, dr) : NaN;
  const nsFdMinThInterpolated = source ? interpolateFaceBvDrTableSource(source.nsFdMinTh, bv, dr) : NaN;
  const fdThInterpolated = source ? interpolateFaceBvDrTableSource(source.fdTh, bv, dr) : NaN;
  const nsFdThInterpolated = source ? interpolateFaceBvDrTableSource(source.nsFdTh, bv, dr) : NaN;
  const computedOeth = blendFaceMetric(oethInterpolated, nsOethInterpolated, nsProb);
  const computedFdMinTh = blendFaceMetric(fdMinThInterpolated, nsFdMinThInterpolated, nsProb);
  const computedFdTh = blendFaceMetric(fdThInterpolated, nsFdThInterpolated, nsProb);
  const faceOeTar = Number.isFinite(computedOeth) && Number.isFinite(computedFdTh) && Number.isFinite(oeSys) && oeSys !== 0
    ? (computedOeth * computedFdTh) / oeSys
    : NaN;
  const pureTarget = limitNumber(faceOeTar, computedFdMinTh, computedFdTh);
  const computedFaceTarget = Number.isFinite(pureTarget) && Number.isFinite(fddrRa)
    ? (pureTarget * fddrRa) / 1024
    : NaN;
  const thresholdValue = computedFaceTarget;
  const faceTarget = Number.isFinite(cwv) && Number.isFinite(thresholdValue) && Number.isFinite(fdy) && fdy !== 0
    ? cwv * (thresholdValue / fdy)
    : NaN;
  const rawBackSceneTarget = Number.isFinite(faceTarget) && Number.isFinite(faceWeight) && Number.isFinite(parameterNormalTarget)
    ? (faceTarget * faceWeight + parameterNormalTarget * (1024 - faceWeight)) / 1024
    : NaN;
  const exifTarget = Number.isFinite(cwv) && Number.isFinite(exifThreshold) && Number.isFinite(fdy) && fdy !== 0
    ? cwv * (exifThreshold / fdy)
    : NaN;
  const rawExifBackSceneTarget = Number.isFinite(exifTarget) && Number.isFinite(exifWeight) && Number.isFinite(exifNormalTarget)
    ? (exifTarget * exifWeight + exifNormalTarget * (1024 - exifWeight)) / 1024
    : NaN;
  const lowLimit = input.aeTarget * (source?.cwrBounds?.low ?? NaN) / 1024;
  const highLimit = input.aeTarget * (source?.cwrBounds?.high ?? NaN) / 1024;
  const exifLowLimit = input.aeTarget * input.exifCwrLowBound / 1024;
  const exifHighLimit = input.aeTarget * input.exifCwrHighBound / 1024;
  // Only Face Link Target is bounded here, after the full weighted blend.
  // Missing bounds are unavailable, never an implicit unbounded success.
  const backSceneTarget = fltMode ? limitNumber(rawBackSceneTarget, lowLimit, highLimit) : rawBackSceneTarget;
  const exifBackSceneTarget = fltMode ? limitNumber(rawExifBackSceneTarget, exifLowLimit, exifHighLimit) : rawExifBackSceneTarget;
  return {
    rawBackSceneTarget, rawExifBackSceneTarget, lowLimit, highLimit, exifLowLimit, exifHighLimit,
    fddrRa, faceWeight, exifWeight, oethInterpolated, nsOethInterpolated, fdMinThInterpolated,
    nsFdMinThInterpolated, fdThInterpolated, nsFdThInterpolated, computedOeth,
    computedFdMinTh, computedFdTh, faceOeTar, pureTarget, computedFaceTarget,
    thresholdValue, faceTarget, backSceneTarget, exifTarget, exifBackSceneTarget,
  };
}

export function interpolateFaceProbabilityAxis(axis: FaceProbabilityAxis, value: number, y0: number, y1: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(axis.x0) || !Number.isFinite(axis.x1) || axis.x0 === axis.x1) return NaN;
  const ratio = Math.max(0, Math.min(1, (value - axis.x0) / (axis.x1 - axis.x0)));
  return y0 + ratio * (y1 - y0);
}

export function calculateFaceProbFromParameters(source: FaceFbtSource | null, bv: number, faceStsSize: number, faceStsLoc: number): number {
  return calculateFaceProbabilityDetails(source, bv, faceStsSize, faceStsLoc).final;
}

export function calculateFaceProbabilityDetails(source: FaceFbtSource | null, bv: number, faceStsSize: number, faceStsLoc: number) {
  if (!source) return { tableValues: [], szProb: NaN, locProb: NaN, final: NaN };
  const rows = source.faceProb.rows;
  const axis = rows[0]?.values.map(parseFiniteNumber) ?? [];
  const points = Number.isFinite(bv) ? boundsForTableAxis(bv, axis).points : [];
  const values = interpolateFaceProbRows(rows, points);
  const szProb = interpolateFaceProbabilityAxis(source.faceStsSize, faceStsSize, values[0], values[1]);
  const locProb = interpolateFaceProbabilityAxis(source.faceStsLoc, faceStsLoc, values[2], values[3]);
  return { tableValues: values, szProb, locProb, final: Number.isFinite(szProb) && Number.isFinite(locProb) ? szProb * locProb / 1024 : NaN };
}

export function hsYFinalYComparison(tomlData: Record<string, string>, pseudoDelta: number): HsYFinalYComparison {
  const original = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_ORIG));
  const corrected = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_OECORR));
  const exifBtFinalY = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_FINAL));
  const greenSuppressDelta = exifBtFinalY - corrected;
  const parameterCorrected = original + pseudoDelta;
  return {
    exifBtFinalY,
    greenSuppressDelta,
    parameterCorrectedY: parameterCorrected,
    parameterBtFinalY: Number.isFinite(parameterCorrected) && Number.isFinite(greenSuppressDelta)
      ? parameterCorrected + greenSuppressDelta : NaN,
  };
}

export function hsYBrightInterpolation(source: HsYSource | null, bvValue: string | null): { value: number; indexes: Set<number> } {
  const bv = parseFiniteNumber(bvValue);
  const axis = Array.from({ length: HS_Y_BRIGHT_NODE_COUNT }, (_, index) =>
    parseFiniteNumber(source?.brightBvFields[index]?.value));
  // An incomplete BV axis cannot establish the correct neighboring nodes.
  if (!Number.isFinite(bv) || !axis.every(Number.isFinite)) return { value: NaN, indexes: new Set() };
  const indexes = locateLinearInterpolationIndexes(bv, axis);
  const selected = Array.from(indexes);
  const values = selected.map((index) => parseFiniteNumber(source?.brightestFields[index]?.value));
  return {
    value: values.every(Number.isFinite)
      ? interpolateNumericCurve(bv, selected.map((index) => axis[index]), values)
      : NaN,
    indexes,
  };
}

export function hsYPseudoInterpolation(source: HsYSource | null, bvValue: string | null, clipValue: string | null): {
  value: number;
  rowIndexes: Set<number>;
  columnIndexes: Set<number>;
} {
  const empty = { value: NaN, rowIndexes: new Set<number>(), columnIndexes: new Set<number>() };
  const bv = parseFiniteNumber(bvValue);
  const clip = parseFiniteNumber(clipValue);
  const bvAxis = Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) =>
    parseFiniteNumber(source?.pseudoBvFields[index]?.value));
  const clipAxis = Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) =>
    parseFiniteNumber(source?.pseudoClipFields[index]?.value));
  if (!Number.isFinite(bv) || !Number.isFinite(clip) || !bvAxis.every(Number.isFinite) || !clipAxis.every(Number.isFinite)) return empty;

  const rows = boundsForTableAxis(bv, bvAxis).points;
  const columns = boundsForTableAxis(clip, clipAxis).points;
  const rowIndexes = new Set(rows.map((point) => point.index));
  const columnIndexes = new Set(columns.map((point) => point.index));
  let value = 0;
  for (const row of rows) {
    for (const column of columns) {
      const delta = parseFiniteNumber(source?.pseudoDeltaFields[row.index]?.[column.index]?.value);
      // A missing corner must not be dropped and the remaining weights renormalized.
      if (!Number.isFinite(delta)) return { value: NaN, rowIndexes, columnIndexes };
      value += delta * row.weight * column.weight;
    }
  }
  return { value, rowIndexes, columnIndexes };
}

export function getHsWeightCell(source: HsWeightSource, bvIndex: number, drIndex: number, midIndex: number, channelIndex: number): number {
  return source.values[bvIndex]?.[drIndex]?.[midIndex]?.[channelIndex] ?? NaN;
}

export function interpolateHsWeightSource(source: HsWeightSource, channelIndex: number, bv: number, drB2d: number, mid: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(drB2d) || !Number.isFinite(mid)) return NaN;
  const bvBounds = boundsForAxis(bv, source.bvAxis);
  const midBounds = boundsForAxis(mid, source.midAxis);
  let total = 0;
  let weightTotal = 0;

  for (const bvPoint of bvBounds.points) {
    const drAxis = source.drB2dRows[bvPoint.index] ?? [];
    const drBounds = boundsForAxis(drB2d, drAxis);
    for (const drPoint of drBounds.points) {
      for (const midPoint of midBounds.points) {
        const value = getHsWeightCell(source, bvPoint.index, drPoint.index, midPoint.index, channelIndex);
        if (!Number.isFinite(value)) continue;
        const weight = bvPoint.weight * drPoint.weight * midPoint.weight;
        total += value * weight;
        weightTotal += weight;
      }
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

export function getHsAreaCell(source: HsAreaSource, rowIndex: number, columnIndex: number): number {
  return source.values[rowIndex]?.[columnIndex] ?? NaN;
}

export function interpolateHsAreaSource(source: HsAreaSource, bv: number, axisValue: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(axisValue)) return NaN;
  const rowBounds = boundsForTableAxis(bv, source.rowHeaders);
  const columnBounds = boundsForTableAxis(axisValue, source.columnHeaders);
  let total = 0;
  let weightTotal = 0;

  for (const rowPoint of rowBounds.points) {
    for (const columnPoint of columnBounds.points) {
      const value = getHsAreaCell(source, rowPoint.index, columnPoint.index);
      if (!Number.isFinite(value)) continue;
      const weight = rowPoint.weight * columnPoint.weight;
      total += value * weight;
      weightTotal += weight;
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

export function interpolateFaceBvDrTableSource(source: FaceBvDrTableSource, bv: number, dr: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(dr)) return NaN;
  const rowBounds = boundsForTableAxis(bv, source.rowHeaders);
  const columnBounds = boundsForTableAxis(dr, source.columnHeaders);
  let total = 0;
  let weightTotal = 0;

  for (const rowPoint of rowBounds.points) {
    for (const columnPoint of columnBounds.points) {
      const value = source.values[rowPoint.index]?.[columnPoint.index] ?? NaN;
      if (!Number.isFinite(value)) continue;
      const weight = rowPoint.weight * columnPoint.weight;
      total += value * weight;
      weightTotal += weight;
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

export function boundsForTableAxis(value: number, axis: readonly number[]): { points: Array<{ index: number; value: number; weight: number }> } {
  const points = axis
    .map((axisValue, index) => ({ index, value: axisValue }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => a.value - b.value);
  if (points.length === 0) return { points: [] };
  const exact = Number.isFinite(value) ? points.find((point) => point.value === value) : undefined;
  if (exact) return { points: [{ ...exact, weight: 1 }] };
  if (!Number.isFinite(value) || points.length === 1 || value <= points[0].value) {
    return { points: [{ ...points[0], weight: 1 }] };
  }
  const last = points[points.length - 1];
  if (value >= last.value) return { points: [{ ...last, weight: 1 }] };
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (value <= right.value) {
      if (right.value === left.value) return { points: [{ ...left, weight: 1 }] };
      const rightWeight = (value - left.value) / (right.value - left.value);
      const leftWeight = 1 - rightWeight;
      return {
        points: [
          { ...left, weight: leftWeight },
          { ...right, weight: rightWeight },
        ],
      };
    }
  }
  return { points: [{ ...last, weight: 1 }] };
}

export function interpolateFaceProbRows(
  rows: readonly FaceProbTableRow[],
  points: ReadonlyArray<{ index: number; weight: number }>,
): number[] {
  return rows.slice(1).map((row) => {
    let total = 0;
    let weightTotal = 0;
    for (const point of points) {
      const value = parseFiniteNumber(row.values[point.index]);
      if (!Number.isFinite(value)) continue;
      total += value * point.weight;
      weightTotal += point.weight;
    }
    return weightTotal > 0 ? total / weightTotal : NaN;
  });
}

export function selectFaceFddrRa(source: FaceProbSource | null, fddr: number) {
  const axis = source?.rows[0]?.values.map(parseFiniteNumber) ?? [];
  const points = Number.isFinite(fddr) ? boundsForTableAxis(fddr, axis).points : [];
  const interpolated = source ? interpolateFaceProbRows(source.rows, points)[0] ?? NaN : NaN;
  const result = Number.isFinite(interpolated) ? Number(interpolated.toFixed(1)) : NaN;
  return { axis, points, result };
}

export function boundsForAxis(value: number, axis: readonly number[]): { points: Array<{ index: number; value: number; weight: number }> } {
  if (axis.length === 0) return { points: [] };
  if (!Number.isFinite(value) || axis.length === 1 || value <= axis[0]) {
    return { points: [{ index: 0, value: axis[0], weight: 1 }] };
  }
  const last = axis[axis.length - 1];
  if (value >= last) return { points: [{ index: axis.length - 1, value: last, weight: 1 }] };
  for (let i = 1; i < axis.length; i += 1) {
    const left = axis[i - 1];
    const right = axis[i];
    if (value <= right) {
      if (right === left) return { points: [{ index: i - 1, value: left, weight: 1 }] };
      const rightWeight = (value - left) / (right - left);
      const leftWeight = 1 - rightWeight;
      return {
        points: [
          { index: i - 1, value: left, weight: leftWeight },
          { index: i, value: right, weight: rightWeight },
        ],
      };
    }
  }
  return { points: [{ index: axis.length - 1, value: last, weight: 1 }] };
}

export function interpolateTouchMeterTarget(bv: number, yLow: number, yHigh: number): number {
  if (!Number.isFinite(yLow) || !Number.isFinite(yHigh)) return NaN;
  if (!Number.isFinite(bv)) return NaN;
  if (bv <= TOUCH_METER_TARGET_BV_LOW) return yLow;
  if (bv >= TOUCH_METER_TARGET_BV_HIGH) return yHigh;
  const ratio = (bv - TOUCH_METER_TARGET_BV_LOW) / (TOUCH_METER_TARGET_BV_HIGH - TOUCH_METER_TARGET_BV_LOW);
  return yLow + (yHigh - yLow) * ratio;
}

export function readTomlValue(tomlData: Record<string, string>, key: string | undefined): string | null {
  if (!key) return null;
  const value = tomlData[key] ?? tomlData[key.toLowerCase()] ?? findCaseInsensitiveTomlValue(tomlData, key);
  if (value === undefined || value === null || value === "") return null;
  return Number.isFinite(parseFiniteNumber(value)) ? String(value).trim() : null;
}

export function findCaseInsensitiveTomlValue(tomlData: Record<string, string>, key: string): string | undefined {
  const lowerKey = key.toLowerCase();
  for (const [candidate, value] of Object.entries(tomlData)) {
    if (candidate.toLowerCase() === lowerKey) return value;
  }
  return undefined;
}

export function parseFiniteNumber(value: string | undefined | null): number {
  if (value === undefined || value === null) return NaN;
  const parsed = Number.parseFloat(String(value).trim());
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function interpolateNumericCurve(x: number, xValues: number[], yValues: number[]): number {
  if (!Number.isFinite(x) || xValues.length === 0 || yValues.length === 0) return NaN;
  const count = Math.min(xValues.length, yValues.length);
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const px = xValues[i];
    const py = yValues[i];
    if (Number.isFinite(px) && Number.isFinite(py)) {
      points.push({ x: px, y: py });
    }
  }
  if (points.length === 0) return NaN;
  points.sort((a, b) => a.x - b.x);
  if (points.length === 1 || x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x <= right.x) {
      if (right.x === left.x) return left.y;
      const ratio = (x - left.x) / (right.x - left.x);
      return left.y + (right.y - left.y) * ratio;
    }
  }
  return last.y;
}

export function locateLinearInterpolationIndexes(x: number, xValues: number[]): Set<number> {
  const result = new Set<number>();
  if (!Number.isFinite(x) || xValues.length === 0) return result;
  const points = xValues
    .map((value, index) => ({ value, index }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => a.value - b.value);
  if (points.length === 0) return result;
  const exact = points.find((point) => point.value === x);
  if (exact) {
    result.add(exact.index);
    return result;
  }
  if (points.length === 1 || x <= points[0].value) {
    result.add(points[0].index);
    return result;
  }
  const last = points[points.length - 1];
  if (x >= last.value) {
    result.add(last.index);
    return result;
  }
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x < right.value) {
      result.add(left.index);
      result.add(right.index);
      return result;
    }
  }
  result.add(last.index);
  return result;
}

export function formatComputedNumber(value: number): string {
  if (!Number.isFinite(value)) return "-";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/\.?0+$/, "");
}

export function normaliseNsProbability(value: number): number {
  return Number.isFinite(value) ? value / 1024 : NaN;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function limitNumber(value: number, low: number, high: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(low) || !Number.isFinite(high)) return NaN;
  return clamp(value, Math.min(low, high), Math.max(low, high));
}

export function blendFaceMetric(normalValue: number, nsValue: number, nsProb: number): number {
  if (!Number.isFinite(normalValue) || !Number.isFinite(nsValue) || !Number.isFinite(nsProb)) return NaN;
  return (nsValue * nsProb + normalValue * (1024 - nsProb)) / 1024;
}
