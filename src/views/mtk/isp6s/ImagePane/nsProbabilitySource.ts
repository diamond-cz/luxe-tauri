import type { FieldEntry } from "@/types/cpp_parser";
import type { NsProbabilityCurve, NsProbabilityCurveFieldId } from "@/features/mtk/isp6s/ae/model";
import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
import { cppGetFieldsAtPath } from "@/ipc/cppParser";
import { parseFiniteNumber } from "@/features/mtk/isp6s/ae/targetCalculations";
import { firstNumericFieldEntry, sameFieldEntry, isSourceNumberText } from "./chartSourceFields";

export interface NsProbabilityOrigin { readonly sessionId: number; readonly revision: number; readonly text: string }

export interface NsProbabilityCurveSource {
  /** Exact render/parse origin; absent origins are read-only. */
  origin?: NsProbabilityOrigin;
  bv: NsProbabilityCurve;
  cdf: NsProbabilityCurve;
  fields: FieldEntry[];
}

export type NsProbabilityCurveId = "bv" | "cdf";

export type NsProbabilityCurveCellTarget = {
  curveId: NsProbabilityCurveId;
  fieldId: NsProbabilityCurveFieldId;
};

export const NS_PROB_KEY = "AE_TAG_NS_PROB";
export const NS_STS_CDF_KEY = "AE_TAG_NS_STS_CDF";
export const NS_STS_BV_PROB_KEY = "AE_TAG_NS_STS_BVPROB";
export const NS_STS_CDF_PROB_KEY = "AE_TAG_NS_STS_CDFPROB";

export const NS_BV_PROB_X0_PATH = "[0][3][1].38" as const;

export const NS_BV_PROB_Y0_PATH = "[0][3][1].39" as const;

export const NS_BV_PROB_X1_PATH = "[0][3][1].40" as const;

export const NS_BV_PROB_Y1_PATH = "[0][3][1].41" as const;

export const NS_CDF_PROB_X0_PATH = "[0][3][1][12].0" as const;

export const NS_CDF_PROB_X1_PATH = "[0][3][1][12].1" as const;

export const NS_CDF_PROB_Y0_PATH = "[0][3][1][13].0" as const;

export const NS_CDF_PROB_Y1_PATH = "[0][3][1][13].1" as const;

export const NS_PROBABILITY_SOURCE_PATHS = [
  NS_BV_PROB_X0_PATH,
  NS_BV_PROB_Y0_PATH,
  NS_BV_PROB_X1_PATH,
  NS_BV_PROB_Y1_PATH,
  NS_CDF_PROB_X0_PATH,
  NS_CDF_PROB_X1_PATH,
  NS_CDF_PROB_Y0_PATH,
  NS_CDF_PROB_Y1_PATH,
] as const;

export const NS_PROBABILITY_SOURCE_KEYWORDS = [
  NS_PROB_KEY,
  NS_STS_BV_PROB_KEY,
  NS_STS_CDF_PROB_KEY,
  NS_STS_CDF_KEY,
] as const;

export const NS_PROBABILITY_CURVE_FIELD_ORDER: NsProbabilityCurveFieldId[] = ["x0", "x1", "y0", "y1"];

export async function loadNsProbabilityCurveSource(filePath: string, origin?: NsProbabilityOrigin): Promise<NsProbabilityCurveSource> {
  const [
    bvX0Fields,
    bvY0Fields,
    bvX1Fields,
    bvY1Fields,
    cdfX0Fields,
    cdfX1Fields,
    cdfY0Fields,
    cdfY1Fields,
  ] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_Y1_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_Y1_PATH),
  ]);
  const bvX0Field = firstNumericFieldEntry(bvX0Fields);
  const bvY0Field = firstNumericFieldEntry(bvY0Fields);
  const bvX1Field = firstNumericFieldEntry(bvX1Fields);
  const bvY1Field = firstNumericFieldEntry(bvY1Fields);
  const cdfX0Field = firstNumericFieldEntry(cdfX0Fields);
  const cdfX1Field = firstNumericFieldEntry(cdfX1Fields);
  const cdfY0Field = firstNumericFieldEntry(cdfY0Fields);
  const cdfY1Field = firstNumericFieldEntry(cdfY1Fields);
  return {
    origin,
    bv: {
      x0: parseFiniteNumber(bvX0Field?.value),
      x1: parseFiniteNumber(bvX1Field?.value),
      y0: parseFiniteNumber(bvY0Field?.value),
      y1: parseFiniteNumber(bvY1Field?.value),
      fields: {
        x0: bvX0Field,
        x1: bvX1Field,
        y0: bvY0Field,
        y1: bvY1Field,
      },
    },
    cdf: {
      x0: parseFiniteNumber(cdfX0Field?.value),
      x1: parseFiniteNumber(cdfX1Field?.value),
      y0: parseFiniteNumber(cdfY0Field?.value),
      y1: parseFiniteNumber(cdfY1Field?.value),
      fields: {
        x0: cdfX0Field,
        x1: cdfX1Field,
        y0: cdfY0Field,
        y1: cdfY1Field,
      },
    },
    fields: [
      bvX0Field,
      bvY0Field,
      bvX1Field,
      bvY1Field,
      cdfX0Field,
      cdfX1Field,
      cdfY0Field,
      cdfY1Field,
    ].filter((field): field is FieldEntry => Boolean(field)),
  };
}

export async function loadFieldEntriesAtPath(filePath: string, path: string): Promise<FieldEntry[]> {
  let fields: FieldEntry[] = [];
  try {
    fields = await cppGetFieldsAtPath(filePath, path);
  } catch {
    fields = [];
  }
  return fields
    .filter((field) => isPathUnder(field.path, path))
    .sort((a, b) => a.index - b.index || a.path.localeCompare(b.path));
}

export function isPathUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`);
}

export function getNsProbabilityTargetField(
  source: NsProbabilityCurveSource,
  target: NsProbabilityCurveCellTarget,
): FieldEntry | null {
  return source[target.curveId].fields[target.fieldId] ?? null;
}

export function previewNsProbabilitySourceTarget(
  source: NsProbabilityCurveSource,
  target: NsProbabilityCurveCellTarget,
  value: string,
): NsProbabilityCurveSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  return {
    ...source,
    [target.curveId]: {
      ...source[target.curveId],
      [target.fieldId]: numericValue,
    },
  };
}

export function updateNsProbabilitySourceField(
  source: NsProbabilityCurveSource,
  field: FieldEntry,
  value: string,
): NsProbabilityCurveSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateCurve = (curve: NsProbabilityCurve): NsProbabilityCurve => {
    const nextCurve = { ...curve, fields: { ...curve.fields } };
    for (const fieldId of NS_PROBABILITY_CURVE_FIELD_ORDER) {
      if (!sameFieldEntry(curve.fields[fieldId], field)) continue;
      nextCurve.fields[fieldId] = updateField(curve.fields[fieldId]);
      if (Number.isFinite(numericValue)) nextCurve[fieldId] = numericValue;
    }
    return nextCurve;
  };

  return {
    ...source,
    bv: updateCurve(source.bv),
    cdf: updateCurve(source.cdf),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

/** Patch only the parser's exact decoded UTF-8 range in its original snapshot.
 * Never search repeated numeric tokens or retarget an old projection to latest text. */
export function nsProbabilityPatch(source: NsProbabilityCurveSource,
  changes: Array<{ target: NsProbabilityCurveCellTarget; value: string }>,
): SourcePatchTransaction | null {
  const origin = source.origin;
  if (!origin || !Number.isSafeInteger(origin.sessionId) || !Number.isSafeInteger(origin.revision) || !changes.length || changes.length > 8) return null;
  const encoder = new TextEncoder();
  const lines = origin.text.split("\n");
  const patches = [];
  for (const { target, value } of changes) {
    const text = value.trim();
    const field = getNsProbabilityTargetField(source, target);
    if (!field || !isSourceNumberText(text) || !Number.isSafeInteger(field.line) || field.line < 1) return null;
    const line = lines[field.line - 1];
    if (line === undefined || !Number.isSafeInteger(field.column_start) || !Number.isSafeInteger(field.column_end)
      || field.column_start < 0 || field.column_end <= field.column_start) return null;
    const bytes = encoder.encode(line);
    if (field.column_end > bytes.length) return null;
    let expectedText: string;
    try {
      const decoder = new TextDecoder("utf-8", { fatal: true });
      decoder.decode(bytes.subarray(0, field.column_start));
      expectedText = decoder.decode(bytes.subarray(field.column_start, field.column_end));
      decoder.decode(bytes.subarray(field.column_end));
    } catch { return null; }
    if (expectedText !== field.value || !isSourceNumberText(expectedText)) return null;
    const startUtf8 = encoder.encode(lines.slice(0, field.line - 1).map(line => line + "\n").join("")).length + field.column_start;
    patches.push({ startUtf8, endUtf8: startUtf8 + field.column_end - field.column_start, expectedText, text });
  }
  const sorted = [...patches].sort((a, b) => a.startUtf8 - b.startUtf8);
  if (sorted.some((patch, i) => i > 0 && patch.startUtf8 < sorted[i - 1].endUtf8)) return null;
  return { sessionId: origin.sessionId, revision: origin.revision, patches };
}
