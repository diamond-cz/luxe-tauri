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
export const FACE_THD_PATHS = {
  bv: "[4][302]",
  // Shared table APIs retain b2d; Face THD uses the M2D column axis.
  b2d: "[4][303]",
  values: "[4][304]",
} as const;
export const YELLOW_FT_PATHS = {
  bv: "[4][342]",
  b2d: "[4][343]",
  values: "[4][344]",
} as const;
export const WHITE_FT_PATHS = {
  bv: "[4][347]",
  b2d: "[4][348]",
  values: "[4][349]",
} as const;
export const BLACK_FT_PATHS = {
  bv: "[4][352]",
  b2d: "[4][353]",
  values: "[4][354]",
} as const;
const THD_SIZE_PLANS = [
  [BRIGHT_TONE_THD_PATHS, { bv: "[4][285]", b2d: "[4][286]" }],
  [BRIGHT_TONE_CTRL_THD_PATHS, { bv: "[4][316]", b2d: "[4][317]" }],
  [MIDDLE_TONE_THD_PATHS, { bv: "[4][290]", b2d: "[4][291]" }],
  [DARK_TONE_THD_PATHS, { bv: "[4][295]", b2d: "[4][296]" }],
  [FACE_THD_PATHS, { bv: "[4][300]", b2d: "[4][301]" }],
  [YELLOW_FT_PATHS, { bv: "[4][340]", b2d: "[4][341]" }],
  [WHITE_FT_PATHS, { bv: "[4][345]", b2d: "[4][346]" }],
  [BLACK_FT_PATHS, { bv: "[4][350]", b2d: "[4][351]" }],
] as const;

export const FACE_TUNING_EXIF_KEYS = {
  axis: "AE_TAG_DRV6_M2D",
  recorded: "AE_TAG_HSV6_DT_WET",
} as const;
export const MIDDLE_TONE_THD_EXIF_KEYS = {
  axis: "AE_TAG_DRV6_B2M",
  recorded: "AE_TAG_HSV6_MT_THD",
} as const;
export const DARK_TONE_THD_RECORDED_KEY = "AE_TAG_HSV6_DT_THD";

export interface BrightToneThdPaths {
  readonly bv: string;
  /** Column-axis path: B2D, B2M for Middle Tone, or M2D for Face Tuning. */
  readonly b2d: string;
  readonly values: string;
}
export interface BrightToneThdSizeFields {
  readonly bv: readonly FieldEntry[];
  readonly b2d: readonly FieldEntry[];
}

export function brightToneThdSizePaths(paths: BrightToneThdPaths): { readonly bv: string; readonly b2d: string } | null {
  return THD_SIZE_PLANS.find(([plan]) => paths.bv === plan.bv && paths.b2d === plan.b2d && paths.values === plan.values)?.[1] ?? null;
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
  /** Column-axis nodes: B2D, B2M for Middle Tone, or M2D for Face Tuning. */
  b2d: number[];
  /** Display/interpolation matrix: values[BV index][column-axis index]. */
  values: number[][];
  /** A complete, explicit all-zero CAE initializer; never a missing-data placeholder. */
  zeroInitialized?: true;
}

/** Exact finite decimal values only: missing values/macros are never interpreted as zero. */
export function brightToneNumber(text: string | null | undefined): number {
  if (text === null || text === undefined || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim())) return NaN;
  const value = Number(text.trim());
  return Number.isFinite(value) ? value : NaN;
}

export function caeThdArrayValues(fields: readonly FieldEntry[], path: string, limit: number): number[] {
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

function tableFromValues(bv: number[], b2d: number[], flat: number[]): BrightToneThdTable {
  if (flat.length !== bv.length * b2d.length) throw Error("isp7s.hs_thd.invalid_table");
  // Source order is BV-major / column-axis-minor (B2D/B2M/M2D):
  // use consecutive values, then advance to the next BV node. No transpose.
  return { bv, b2d, values: bv.map((_, row) => flat.slice(row * b2d.length, (row + 1) * b2d.length)) };
}

export function buildBrightToneThdTable(bvFields: readonly FieldEntry[], b2dFields: readonly FieldEntry[], valueFields: readonly FieldEntry[], paths: BrightToneThdPaths = BRIGHT_TONE_THD_PATHS): BrightToneThdTable {
  const bv = caeThdArrayValues(bvFields, paths.bv, BRIGHT_TONE_MAX_AXIS);
  const b2d = caeThdArrayValues(b2dFields, paths.b2d, BRIGHT_TONE_MAX_AXIS);
  if (new Set(bv).size !== bv.length || new Set(b2d).size !== b2d.length) throw Error("isp7s.hs_thd.invalid_table");
  return tableFromValues(bv, b2d, caeThdArrayValues(valueFields, paths.values, BRIGHT_TONE_MAX_CELLS));
}

export function isOptionalFaceThdPaths(paths: BrightToneThdPaths): boolean {
  return [YELLOW_FT_PATHS, WHITE_FT_PATHS, BLACK_FT_PATHS].some(plan =>
    paths.bv === plan.bv && paths.b2d === plan.b2d && paths.values === plan.values);
}

function isExplicitZeroTable(table: BrightToneThdTable): boolean {
  return table.bv.length > 0 && table.b2d.length > 0 && table.bv.every(value => value === 0) && table.b2d.every(value => value === 0)
    && table.values.length === table.bv.length && table.values.every(row => row.length === table.b2d.length && row.every(value => value === 0));
}

/** CAE dimensions describe active prefixes, not the fixed-capacity axis or value arrays. */
export function buildCaeToneThdTable(bvFields: readonly FieldEntry[], b2dFields: readonly FieldEntry[], valueFields: readonly FieldEntry[], paths: BrightToneThdPaths, sizes?: BrightToneThdSizeFields): BrightToneThdTable | null {
  const sizePaths = brightToneThdSizePaths(paths);
  if (!sizePaths) return buildBrightToneThdTable(bvFields, b2dFields, valueFields, paths);
  const bv = bvFields.length ? caeThdArrayValues(bvFields, paths.bv, BRIGHT_TONE_MAX_AXIS) : null;
  const b2d = b2dFields.length ? caeThdArrayValues(b2dFields, paths.b2d, BRIGHT_TONE_MAX_AXIS) : null;
  const flat = valueFields.length ? caeThdArrayValues(valueFields, paths.values, BRIGHT_TONE_MAX_CELLS) : null;
  let rowCount: number | null = null, columnCount: number | null = null;
  if (sizes && (sizes.bv.length || sizes.b2d.length)) {
    rowCount = caeThdArrayValues(sizes.bv, sizePaths.bv, 1)[0];
    columnCount = caeThdArrayValues(sizes.b2d, sizePaths.b2d, 1)[0];
    if (![rowCount, columnCount].every(value => Number.isInteger(value) && value >= 0 && value <= BRIGHT_TONE_MAX_AXIS)) throw Error("isp7s.hs_thd.invalid_table");
  }
  if (!bv || !b2d || !flat) {
    if (isOptionalFaceThdPaths(paths)) return null;
    throw Error("isp7s.hs_thd.invalid_table");
  }
  let table: BrightToneThdTable;
  if (rowCount !== null && columnCount !== null) {
    if (rowCount === 0 || columnCount === 0) {
      if (rowCount !== 0 || columnCount !== 0) throw Error("isp7s.hs_thd.invalid_table");
      table = tableFromValues(bv, b2d, flat);
      if (!isExplicitZeroTable(table)) throw Error("isp7s.hs_thd.invalid_table");
    } else {
      if (rowCount > bv.length || columnCount > b2d.length || rowCount * columnCount > flat.length) throw Error("isp7s.hs_thd.invalid_table");
      // The active matrix is packed by the declared column count. Trailing capacity may be nonzero.
      table = tableFromValues(bv.slice(0, rowCount), b2d.slice(0, columnCount), flat.slice(0, rowCount * columnCount));
    }
  } else {
    // Compatibility for sources without either size field; never filter/deduplicate zero nodes.
    table = tableFromValues(bv, b2d, flat);
  }
  if (isExplicitZeroTable(table)) return { ...table, zeroInitialized: true };
  if (new Set(table.bv).size !== table.bv.length || new Set(table.b2d).size !== table.b2d.length) throw Error("isp7s.hs_thd.invalid_table");
  return table;
}

/** Display-only placeholder: borrow the current Face THD dimensions, never its axes or values. */
export function emptyFaceTuningTable(reference: BrightToneThdTable | null): BrightToneThdTable {
  const axisLength = (length: number | undefined) => length && length <= BRIGHT_TONE_MAX_AXIS ? length : 8;
  const rows = axisLength(reference?.bv.length), columns = axisLength(reference?.b2d.length);
  return { bv: Array(rows).fill(NaN), b2d: Array(columns).fill(NaN), values: Array.from({ length: rows }, () => Array(columns).fill(NaN)) };
}

export function interpolateBrightToneThd(table: BrightToneThdTable | null, bv: number, columnValue: number) {
  const empty = { value: NaN, rows: [] as number[], columns: [] as number[] };
  if (!table || !Number.isFinite(bv) || !Number.isFinite(columnValue)
    || !table.bv.length || !table.b2d.length || table.bv.length > BRIGHT_TONE_MAX_AXIS || table.b2d.length > BRIGHT_TONE_MAX_AXIS
    || !table.bv.every(Number.isFinite) || !table.b2d.every(Number.isFinite)) return empty;
  // Complete zero initializers are constant zero, not grids with meaningful duplicate-axis intervals.
  if (table.zeroInitialized) return isExplicitZeroTable(table) ? { ...empty, value: 0 } : empty;
  if (new Set(table.bv).size !== table.bv.length || new Set(table.b2d).size !== table.b2d.length) return empty;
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
