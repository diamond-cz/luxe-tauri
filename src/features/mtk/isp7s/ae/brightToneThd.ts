import { boundsForTableAxis } from "./targetCalculations";
import type { FieldEntry } from "@/types/cpp_parser";

export const BRIGHT_TONE_THD_PATHS = {
  bv: "[4][287]",
  b2d: "[4][288]",
  values: "[4][289]",
} as const;
export const BRIGHT_TONE_CTRL_THD_PATHS = {
  bv: "[4][318]",
  b2d: "[4][319]",
  values: "[4][320]",
} as const;
export const MIDDLE_TONE_THD_PATHS = {
  bv: "[4][292]",
  // Shared table APIs retain the original b2d property name; here it is the B2M column axis.
  b2d: "[4][293]",
  values: "[4][294]",
} as const;
export const DARK_TONE_THD_PATHS = {
  bv: "[4][297]",
  b2d: "[4][298]",
  values: "[4][299]",
} as const;
export const MIDDLE_TONE_THD_EXIF_KEYS = {
  axis: "AE_TAG_DRV6_B2M",
  recorded: "AE_TAG_HSV6_MT_THD",
} as const;
export const DARK_TONE_THD_RECORDED_KEY = "AE_TAG_HSV6_DT_THD";

export interface BrightToneThdPaths {
  readonly bv: string;
  /** Column-axis path: B2D except for Middle Tone, which uses B2M. */
  readonly b2d: string;
  readonly values: string;
}
export const BRIGHT_TONE_CTRL_THD_RECORDED_KEY = "AE_TAG_MTV6_MAINT_THD";

export const BRIGHT_TONE_THD_EXIF_KEYS = {
  bv: "AE_TAG_FACE_20_REAL_BV_X1000",
  b2d: "AE_TAG_DRV6_B2D",
  recorded: "AE_TAG_HSV6_BT_THD",
} as const;
export const BRIGHT_TONE_MAX_AXIS = 64;
export const BRIGHT_TONE_MAX_CELLS = 4096;

export interface BrightToneThdTable {
  bv: number[];
  /** Column-axis nodes: B2D, or B2M for Middle Tone. */
  b2d: number[];
  /** Display/interpolation matrix: values[BV index][column-axis index]. */
  values: number[][];
}

/** Exact finite decimal values only: missing values/macros are never interpreted as zero. */
export function brightToneNumber(text: string | null | undefined): number {
  if (text === null || text === undefined || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim())) return NaN;
  const value = Number(text.trim());
  return Number.isFinite(value) ? value : NaN;
}

function arrayValues(fields: readonly FieldEntry[], path: string, limit: number): number[] {
  if (fields.length === 0 || fields.length > limit) throw Error("isp7s.hs_thd.invalid_table");
  const values = new Map<number, number>();
  for (const field of fields) {
    // These three arrays are direct children in the generated ISP7S header.
    const suffix = field.path.startsWith(path + ".") ? field.path.slice(path.length + 1) : "";
    if (!/^\d+$/.test(suffix)) throw Error("isp7s.hs_thd.invalid_table");
    const index = Number(suffix), value = brightToneNumber(field.value);
    if (!Number.isSafeInteger(index) || index >= fields.length || values.has(index) || !Number.isFinite(value)) throw Error("isp7s.hs_thd.invalid_table");
    values.set(index, value);
  }
  return Array.from({ length: fields.length }, (_, index) => {
    const value = values.get(index);
    if (value === undefined) throw Error("isp7s.hs_thd.invalid_table");
    return value;
  });
}

export function buildBrightToneThdTable(bvFields: readonly FieldEntry[], b2dFields: readonly FieldEntry[], valueFields: readonly FieldEntry[], paths: BrightToneThdPaths = BRIGHT_TONE_THD_PATHS): BrightToneThdTable {
  const bv = arrayValues(bvFields, paths.bv, BRIGHT_TONE_MAX_AXIS);
  const b2d = arrayValues(b2dFields, paths.b2d, BRIGHT_TONE_MAX_AXIS);
  if (new Set(bv).size !== bv.length || new Set(b2d).size !== b2d.length) throw Error("isp7s.hs_thd.invalid_table");
  const flat = arrayValues(valueFields, paths.values, BRIGHT_TONE_MAX_CELLS);
  if (flat.length !== bv.length * b2d.length) throw Error("isp7s.hs_thd.invalid_table");
  // Source order is BV-major / column-axis-minor (B2D, or B2M for Middle Tone):
  // use consecutive values, then advance to the next BV node. No transpose.
  return { bv, b2d, values: bv.map((_, row) => flat.slice(row * b2d.length, (row + 1) * b2d.length)) };
}

export function interpolateBrightToneThd(table: BrightToneThdTable | null, bv: number, columnValue: number) {
  const empty = { value: NaN, rows: [] as number[], columns: [] as number[] };
  if (!table || !Number.isFinite(bv) || !Number.isFinite(columnValue)
    || !table.bv.length || !table.b2d.length || table.bv.length > BRIGHT_TONE_MAX_AXIS || table.b2d.length > BRIGHT_TONE_MAX_AXIS
    || !table.bv.every(Number.isFinite) || !table.b2d.every(Number.isFinite)
    || new Set(table.bv).size !== table.bv.length || new Set(table.b2d).size !== table.b2d.length) return empty;
  const rows = boundsForTableAxis(bv, table.bv).points;
  const columns = boundsForTableAxis(columnValue, table.b2d).points;
  const selected = { rows: rows.map(point => point.index), columns: columns.map(point => point.index) };
  let value = 0;
  for (const row of rows) for (const column of columns) {
    const corner = table.values[row.index]?.[column.index];
    // Do not silently renormalize an incomplete set of interpolation corners.
    if (!Number.isFinite(corner)) return { ...selected, value: NaN };
    value += corner * row.weight * column.weight;
  }
  return { ...selected, value };
}

export function brightToneReadouts(data: Readonly<Record<string, string>>, pending: boolean) {
  return {
    bv: pending ? NaN : brightToneNumber(data[BRIGHT_TONE_THD_EXIF_KEYS.bv]),
    b2d: pending ? NaN : brightToneNumber(data[BRIGHT_TONE_THD_EXIF_KEYS.b2d]),
    recorded: pending ? NaN : brightToneNumber(data[BRIGHT_TONE_THD_EXIF_KEYS.recorded]),
  };
}

export function formatBrightToneResult(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : "—";
}
