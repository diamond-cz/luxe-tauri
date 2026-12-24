export type ImageSortDirection = "asc" | "desc";

// i is the original source index within one dataset, never a filtered position,
// path, label or generated UUID. Equal/missing values always retain this order.
export function parseImageSortNumber(value: string | undefined): number | null {
  const text = (value ?? "").trim();
  if (!text || text === "-") return null;
  const normalised = text.replace(/[,_\s]/g, "");
  const direct = Number(normalised);
  if (Number.isFinite(direct)) return direct;
  const matched = text.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i)?.[0];
  if (!matched) return null;
  const parsed = Number(matched);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Sort the caller's newly-created row array; values are parsed once when loaded. */
export function sortImageRows<T extends { i: number }>(rows: T[], values: Float64Array, direction: ImageSortDirection): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return rows.sort((a, b) => {
    const av = values[a.i], bv = values[b.i];
    const aValid = Number.isFinite(av), bValid = Number.isFinite(bv);
    if (!aValid || !bValid) return aValid ? -1 : bValid ? 1 : a.i - b.i;
    return av === bv ? a.i - b.i : av < bv ? -sign : sign;
  });
}
