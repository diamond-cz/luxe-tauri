import type { FieldEntry } from "@/types/cpp_parser";
import { BRIGHT_TONE_MAX_AXIS, caeThdArrayValues } from "./brightToneThd";
import { boundsForTableAxis } from "./targetCalculations";

export const MAX_TONE_GAIN_PATH = "[4][306]";
export const DARK_TONE_MAX_GAIN_PATH = "[4][305]";
export type MaxToneGainPath = typeof MAX_TONE_GAIN_PATH | typeof DARK_TONE_MAX_GAIN_PATH;

/** Source indexes, not IPC response order, own the rows. Absence is never zero. */
export function maxToneGainValues(fields: readonly FieldEntry[], gainPath: MaxToneGainPath = MAX_TONE_GAIN_PATH): number[] {
  return fields.length ? caeThdArrayValues(fields, gainPath, BRIGHT_TONE_MAX_AXIS) : [];
}

/** Interpolate only on the displayed BV rows; column-axis values never participate. */
export function interpolateMaxToneGain(rows: readonly number[], values: readonly number[], bv: number) {
  const empty = { value: NaN, rows: [] as number[] };
  if (!Number.isFinite(bv) || !rows.length || rows.length > BRIGHT_TONE_MAX_AXIS || !rows.every(Number.isFinite)
    || new Set(rows).size !== rows.length || values.length < rows.length) return empty;
  const points = boundsForTableAxis(bv, rows).points;
  let value = 0;
  for (const point of points) {
    const gain = values[point.index];
    if (!Number.isFinite(gain)) return empty;
    value += gain * point.weight;
  }
  return { value, rows: points.map(point => point.index) };
}
