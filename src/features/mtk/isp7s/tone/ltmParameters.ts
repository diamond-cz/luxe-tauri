import type { FieldEntry } from "@/types/cpp_parser";
import { readTomlValue } from "../ae/targetCalculations";

export const LTM_EXIF_VERSION = "SW_LTM_block_ct_result_0_4";
export const LTM_EXIF_LV = "SW_LTM_lv";

export const LTM_SECTION_PATH = "[3]";
export const LTM_LV_COUNT = 14;

// The LTM20 block has two preceding parameters not shown in this view.
export const LTM_ROWS = {
  param_version: "[3][2]",
  lct_multiplier: "[3][3]",
  contrast_strength_lct: "[3][4]",
  contrast_strength_y: "[3][5]",
  use_predicted_ct: "[3][6]",
  predicted_wb_gain: "[3][7]",
  predicted_wb_gain_lv: "[3][8]",
} as const;

export type LtmRow = keyof typeof LTM_ROWS;
export type LtmParameters<T> = Record<LtmRow, (T | null)[]>;

const rowByPath = new Map<string, LtmRow>(
  (Object.keys(LTM_ROWS) as LtmRow[]).map(row => [LTM_ROWS[row], row]),
);

export function projectLtmParameters<T extends Pick<FieldEntry, "path" | "value">>(fields: readonly T[]): LtmParameters<T> | null {
  const scalar = (): (T | null)[] => [null];
  const lv = (): (T | null)[] => Array.from({ length: LTM_LV_COUNT }, () => null);
  const rows: LtmParameters<T> = {
    param_version: scalar(), lct_multiplier: lv(), contrast_strength_lct: lv(), contrast_strength_y: lv(),
    use_predicted_ct: scalar(), predicted_wb_gain: scalar(), predicted_wb_gain_lv: lv(),
  };
  for (const field of fields) {
    const match = /^(.+)\.(0|[1-9]\d*)$/.exec(field.path);
    const rowKey = match && rowByPath.get(match[1]);
    if (!rowKey || !field.value.trim()) continue;
    const index = Number(match[2]);
    const row = rows[rowKey];
    if (index < row.length) row[index] = field;
  }
  return Object.values(rows).some(row => row.some(field => field !== null)) ? rows : null;
}

function numericValue(value: string | null | undefined): number | null {
  const text = value?.trim() ?? "";
  const result = /^[+-]?\d+$/.test(text) ? Number(text) : NaN;
  return Number.isSafeInteger(result) ? result : null;
}

// Avoid emitting a C octal literal (or an invalid 08/09) from decimal input.
export function isLtmEditValue(value: string): boolean {
  return /^[+-]?(?:0|[1-9]\d*)$/.test(value) && numericValue(value) !== null;
}

export function readLtmExif(data: Readonly<Record<string, string>>, pending: boolean) {
  const versionText = pending ? null : readTomlValue(data, LTM_EXIF_VERSION);
  const lvText = pending ? null : readTomlValue(data, LTM_EXIF_LV);
  const version = numericValue(versionText);
  const rawLv = numericValue(lvText);
  return { version: version === null ? null : versionText, rawLv, lv: rawLv === null ? null : rawLv / 10 };
}

function parameterNumber(value: string | undefined): number | null {
  return value !== undefined && isLtmEditValue(value) ? Number(value) : null;
}

export function ltmVersionMismatch(exif: string | null, parameter: string | undefined): boolean {
  const left = numericValue(exif), right = parameterNumber(parameter);
  return left !== null && right !== null && left !== right;
}

export function interpolateLtmLv(row: readonly (Pick<FieldEntry, "value"> | null)[] | undefined, lv: number | null) {
  if (lv === null || !Number.isFinite(lv)) return null;
  const axis = Math.max(0, Math.min(LTM_LV_COUNT - 1, lv));
  const lower = Math.floor(axis), upper = Math.ceil(axis);
  const start = parameterNumber(row?.[lower]?.value), end = parameterNumber(row?.[upper]?.value);
  const value = start === null || end === null ? null : start + (end - start) * (axis - lower);
  return { lower, upper, value };
}
