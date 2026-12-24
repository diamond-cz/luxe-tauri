import type { FieldEntry } from "@/types/cpp_parser";
import { parseFiniteNumber } from "@/features/mtk/isp6s/ae/targetCalculations";

export interface ChartSourceJumpDetails {
  selection?: { line: number; value: string; ordinal: number; columnStart?: number; columnEnd?: number };
}

export function numericFieldEntries(fields: FieldEntry[]): FieldEntry[] {
  return fields
    .slice()
    .sort(compareFieldEntries)
    .filter((field) => Number.isFinite(parseFiniteNumber(field.value)));
}

export function firstNumericFieldEntry(fields: FieldEntry[]): FieldEntry | null {
  return numericFieldEntries(fields)[0] ?? null;
}

export function compareFieldEntries(a: FieldEntry, b: FieldEntry): number {
  const aIndexes = numericPathOrder(a.path);
  const bIndexes = numericPathOrder(b.path);
  const count = Math.max(aIndexes.length, bIndexes.length);
  for (let i = 0; i < count; i += 1) {
    const diff = (aIndexes[i] ?? -1) - (bIndexes[i] ?? -1);
    if (diff !== 0) return diff;
  }
  return a.line - b.line || a.index - b.index || a.path.localeCompare(b.path);
}

export function numericPathOrder(path: string): number[] {
  const order: number[] = [];
  for (const match of path.matchAll(/\[(\d+)\]|\.(\d+)/g)) {
    order.push(Number.parseInt(match[1] ?? match[2], 10));
  }
  return order.filter(Number.isFinite);
}

export function sameFieldEntry(left: FieldEntry | null | undefined, right: FieldEntry | null | undefined): boolean {
  return Boolean(left && right && left.path === right.path && left.line === right.line && left.index === right.index);
}

export const faceFieldsByLineCache = new WeakMap<FieldEntry[], Map<number, FieldEntry[]>>();

export function orderedSourceFieldsOnLine(fields: FieldEntry[], line: number): FieldEntry[] {
  let byLine = faceFieldsByLineCache.get(fields);
  if (!byLine) {
    byLine = new Map();
    faceFieldsByLineCache.set(fields, byLine);
  }
  const cached = byLine.get(line);
  if (cached) return cached;
  const ordered = fields
    .filter((item) => item.line === line)
    .sort((left, right) => left.index - right.index || left.path.localeCompare(right.path))
    .filter((item, index, all) => all.findIndex((candidate) => sameFieldEntry(candidate, item)) === index);
  byLine.set(line, ordered);
  return ordered;
}

export function sourceJumpDetails(fields: FieldEntry[], field: FieldEntry, value: string): ChartSourceJumpDetails {
  const ordinal = orderedSourceFieldsOnLine(fields, field.line)
    .findIndex((item) => sameFieldEntry(item, field));
  return {
    selection: {
      line: field.line,
      value,
      ordinal,
    },
  };
}

export const SOURCE_NUMBER_RE = /[-+]?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g;

export function isSourceNumberText(value: string): boolean {
  if (!value) return false;
  SOURCE_NUMBER_RE.lastIndex = 0;
  const match = SOURCE_NUMBER_RE.exec(value);
  return Boolean(match && match[0] === value);
}

export function formatInputNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/\.?0+$/, "");
}

export function formatOneDecimalNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : "-";
}
