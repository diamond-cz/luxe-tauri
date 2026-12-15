import type { SystemFont } from "@/types/ipc";

export type FontKind = "interface" | "monospace";
export const DEFAULT_INTERFACE_FONT = "Segoe UI Variable Text";
export const DEFAULT_MONOSPACE_FONT = "Cascadia Mono";

// CSS strings are quoted so installed family names cannot inject another declaration.
export function quoteFontFamily(family: string): string {
  return `"${family.replace(/["\\]/g, "\\$&").replace(/[\r\n\f]/g, " ")}"`;
}

export function interfaceFontStack(family = ""): string {
  const fallback = '"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif';
  return family.trim() ? `${quoteFontFamily(family.trim())}, ${fallback}` : fallback;
}

export function monospaceFontStack(family = ""): string {
  const fallback = '"Cascadia Mono", Consolas, "Sarasa Mono SC", "Noto Sans Mono CJK SC", monospace';
  return family.trim() ? `${quoteFontFamily(family.trim())}, ${fallback}` : fallback;
}

export function filterFontFamilies(fonts: readonly SystemFont[], kind: FontKind, search: string): string[] {
  const query = search.trim().toLocaleLowerCase();
  const unique = new Map<string, string>();
  for (const font of fonts) {
    const family = font.family.trim();
    if (!family || family.startsWith("@") || (kind === "monospace" && !font.fixed_width)) continue;
    const key = family.toLocaleLowerCase();
    if (!query || key.includes(query)) unique.set(key, family);
  }
  return [...unique.values()].sort((left, right) => left.localeCompare(right));
}
