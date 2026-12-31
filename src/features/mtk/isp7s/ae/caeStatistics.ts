import { BRIGHT_TONE_THD_EXIF_KEYS, FACE_TUNING_EXIF_KEYS, MIDDLE_TONE_THD_EXIF_KEYS, brightToneNumber } from "./brightToneThd";
import { imageAeParamId } from "./imageParamMatch";

export const CAE_AEDB_KEY = "AE_TAG_AEDB_ID";
export const CAE_BV_KEY = BRIGHT_TONE_THD_EXIF_KEYS.bv;
export const CAE_AXES = { b2d: BRIGHT_TONE_THD_EXIF_KEYS.b2d, b2m: MIDDLE_TONE_THD_EXIF_KEYS.axis, m2d: FACE_TUNING_EXIF_KEYS.axis } as const;
export type CaeAxis = keyof typeof CAE_AXES;
export type CaePoint = readonly [bv: number, axis: number, path: string];
export type CaePoints = Record<CaeAxis, CaePoint[]>;
export type CaeTableAxes = { bv: readonly number[]; b2d: readonly number[] };
export type SelectCaeImages = (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
export const CAE_FIELDS = [CAE_AEDB_KEY, CAE_BV_KEY, ...Object.values(CAE_AXES)];
export const emptyCaePoints = (): CaePoints => ({ b2d: [], b2m: [], m2d: [] });

export function appendCaeSample(points: CaePoints, id: number, path: string, data: Readonly<Record<string, string>> | undefined) {
  if (!path || !data || imageAeParamId(data[CAE_AEDB_KEY]) !== id) return;
  const bv = brightToneNumber(data[CAE_BV_KEY]);
  if (!Number.isFinite(bv)) return;
  for (const axis of ["b2d", "b2m", "m2d"] as const) {
    const value = brightToneNumber(data[CAE_AXES[axis]]);
    if (Number.isFinite(value)) points[axis].push([bv, value, path]);
  }
}

// Same corner membership as boundsForTableAxis, with sorting done once per axis.
function axisLookup(axis: readonly number[]) {
  if (!axis.length || new Set(axis).size !== axis.length || !axis.every(Number.isFinite)) return null;
  const ordered = axis.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  return (value: number) => {
    let low = 0, high = ordered.length - 1;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (ordered[middle].value < value) low = middle + 1;
      else high = middle;
    }
    const upper = ordered[low];
    if (low === 0 || value >= upper.value) return [upper.index, upper.index, upper.index] as const;
    const lower = ordered[low - 1];
    const weight = (value - lower.value) / (upper.value - lower.value);
    return [lower.index, upper.index, lower.index + (upper.index - lower.index) * weight] as const;
  };
}

/** A sample hits each participating interpolation corner once (not a weighted density). */
export function caeHeatmap(points: readonly CaePoint[], table: CaeTableAxes) {
  const row = axisLookup(table.bv), column = axisLookup(table.b2d);
  if (!row || !column) return null;
  const width = table.b2d.length;
  const counts = new Uint32Array(table.bv.length * width);
  let max = 0;
  for (const [bv, axis] of points) {
    const [r0, r1] = row(bv), [c0, c1] = column(axis);
    max = Math.max(max, ++counts[r0 * width + c0]);
    if (c1 !== c0) max = Math.max(max, ++counts[r0 * width + c1]);
    if (r1 !== r0) {
      max = Math.max(max, ++counts[r1 * width + c0]);
      if (c1 !== c0) max = Math.max(max, ++counts[r1 * width + c1]);
    }
  }
  return { counts, max, pathsAt(rowIndex: number, columnIndex: number) {
    const paths: string[] = [];
    for (const [bv, axis, path] of points) {
      const [r0, r1] = row(bv), [c0, c1] = column(axis);
      if ((r0 === rowIndex || r1 === rowIndex) && (c0 === columnIndex || c1 === columnIndex)) paths.push(path);
    }
    return paths;
  } };
}

export const CAE_PLOT_WIDTH = 200;
export const CAE_PLOT_HEIGHT = 80;
export const CAE_PLOT_PAD = 5;

/** Preserve image identities even when drawn marks share a pixel. */
export function caeScatter(points: readonly CaePoint[], table: CaeTableAxes) {
  const row = axisLookup(table.bv), column = axisLookup(table.b2d);
  if (!points.length) return null;
  let minBv = Infinity, maxBv = -Infinity, minAxis = Infinity, maxAxis = -Infinity;
  if (!row || !column) for (const [bv, axis] of points) {
    minBv = Math.min(minBv, bv); maxBv = Math.max(maxBv, bv);
    minAxis = Math.min(minAxis, axis); maxAxis = Math.max(maxAxis, axis);
  }
  const rawPosition = (value: number, min: number, max: number) => min === max ? 0.5 : (value - min) / (max - min);
  const buckets = new Map<number, { x: number; y: number; samples: CaePoint[] }>();
  for (const point of points) {
    const [bv, axis] = point;
    const horizontal = column ? (column(axis)[2] + 0.5) / table.b2d.length : rawPosition(axis, minAxis, maxAxis);
    const vertical = row ? (row(bv)[2] + 0.5) / table.bv.length : rawPosition(bv, minBv, maxBv);
    const xPad = column ? 0 : CAE_PLOT_PAD, yPad = row ? 0 : CAE_PLOT_PAD;
    const x = xPad + horizontal * (CAE_PLOT_WIDTH - 2 * xPad);
    const y = yPad + vertical * (CAE_PLOT_HEIGHT - 2 * yPad);
    // Group nearby samples without rounding the drawn position off the table axes.
    const key = Math.round(y) * CAE_PLOT_WIDTH + Math.round(x);
    const bucket = buckets.get(key);
    if (bucket) bucket.samples.push(point);
    else buckets.set(key, { x, y, samples: [point] });
  }
  return { buckets: [...buckets.values()], bvRange: row ? [table.bv[0], table.bv.at(-1)!] : [minBv, maxBv],
    axisRange: column ? [table.b2d[0], table.b2d.at(-1)!] : [minAxis, maxAxis] };
}

export type CaeScatterBucket = NonNullable<ReturnType<typeof caeScatter>>["buckets"][number];

export function caeScatterPick(buckets: readonly CaeScatterBucket[], x: number, y: number, width: number, height: number) {
  let best: CaeScatterBucket | undefined;
  let distance = 10 ** 2;
  for (const bucket of buckets) {
    const dx = (bucket.x / CAE_PLOT_WIDTH - x) * width;
    const dy = (bucket.y / CAE_PLOT_HEIGHT - y) * height;
    const d = dx * dx + dy * dy;
    if (d < distance) { distance = d; best = bucket; }
  }
  return best;
}

export function caeScatterNeighbor(buckets: readonly CaeScatterBucket[], from: CaeScatterBucket,
  horizontal: boolean, direction: number, width: number, height: number) {
  let best = from;
  let distance = Infinity;
  for (const bucket of buckets) {
    const dx = (bucket.x - from.x) / CAE_PLOT_WIDTH * width;
    const dy = (bucket.y - from.y) / CAE_PLOT_HEIGHT * height;
    const forward = (horizontal ? dx : dy) * direction;
    if (forward <= 0) continue;
    const lateral = horizontal ? dy : dx;
    const score = forward ** 2 + 4 * lateral ** 2;
    if (score < distance) { distance = score; best = bucket; }
  }
  return best;
}
