import type { ImageTableModeColumns, ImageTableScopeColumns } from "@/types/ipc";
import { DEFAULT_COLOR_THRESHOLDS, type ColumnMode, type ColumnScope } from "./columnSettings";

// Read-only legacy localStorage adapter. New saves still use the single stateIo
// saveImageTableMode queue/host migration; never rewrite or remove legacy keys.
export type UserImageTableColumn = {
  id: string;
  label: string;
  source: string;
  scope: "all" | "face" | "normal";
};

export type ImageTableColumnOverride = { label?: string; source?: string };
export type ImageTableColumnOverrides = Record<string, ImageTableColumnOverride>;

export function readImageTableColumnOverrides(key: string): ImageTableColumnOverrides {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, ImageTableColumnOverride] => {
      const edit = entry[1] as ImageTableColumnOverride | null;
      if (!edit || typeof edit !== "object") return false;
      return (edit.label === undefined || typeof edit.label === "string")
        && (edit.source === undefined || typeof edit.source === "string");
    }));
  } catch {
    return {};
  }
}

export function readUserImageColumns(key: string): UserImageTableColumn[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is UserImageTableColumn =>
      Boolean(item) && typeof item.id === "string" && typeof item.label === "string"
      && typeof item.source === "string" && ["all", "face", "normal"].includes(item.scope));
  } catch {
    return [];
  }
}

export function readLegacyColumnMode(mode: ColumnMode): ImageTableModeColumns {
  const base = mode === "tone" ? "luxe:isp6s:tone-image-table-" : "luxe:isp6s:image-table-";
  const read = (suffix: string): unknown => {
    try { return JSON.parse(localStorage.getItem(base + suffix) ?? "null"); } catch { return null; }
  };
  const strings = (value: unknown): string[] => Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string") : [];
  const editsValue = read("column-edits");
  const edits = editsValue && typeof editsValue === "object" && !Array.isArray(editsValue)
    ? Object.fromEntries(Object.entries(editsValue).filter(([, value]) => value && typeof value === "object"
      && !Array.isArray(value) && Object.values(value).every((part) => typeof part === "string"))) : {};
  const customValue = read("custom-columns");
  const custom = Array.isArray(customValue) ? customValue.filter((column) => column
    && typeof column.id === "string" && typeof column.label === "string"
    && typeof column.source === "string" && ["all", "face", "normal"].includes(column.scope)) : [];
  const shared = {
    order: strings(read("column-order")),
    pinned: strings(read("pinned-columns")),
    hidden: strings(read("column-visibility")),
    deleted: strings(read("deleted-columns")),
    edits,
  };
  const scopeSettings = (scope: ColumnScope): ImageTableScopeColumns => ({
    ...shared, order: [...shared.order], pinned: [...shared.pinned], hidden: [...shared.hidden], deleted: [...shared.deleted],
    widths: {},
    edits: Object.fromEntries(Object.entries(shared.edits).map(([id, edit]) => [id, { ...edit }])),
    custom: custom.filter((column) => column.scope === scope).map((column) => ({ ...column })),
  });
  return { all: scopeSettings("all"), face: scopeSettings("face"), normal: scopeSettings("normal"),
    color_thresholds: { ...DEFAULT_COLOR_THRESHOLDS } };
}
