// ISP7S-owned dimensions; source tabs and the image grid must share one value.
export const IMAGE_TABLE_HEADER_HEIGHT = 36;
export const WORKSPACE_GAP = 12;
export const TOOLBAR_PADDING = 12;

/** Divider reports its center in viewport CSS pixels, just as the ISP6S picker. */
export function rootPickerNavigationWidth(toolbar: { left: number; width: number }, dividerX: number): number | null {
  if (![toolbar.left, toolbar.width, dividerX].every(Number.isFinite) || toolbar.width <= 2 * TOOLBAR_PADDING + WORKSPACE_GAP) return null;
  const width = dividerX - toolbar.left - TOOLBAR_PADDING - WORKSPACE_GAP / 2;
  if (width < 0 || width > toolbar.width - 2 * TOOLBAR_PADDING - WORKSPACE_GAP) return null;
  return width;
}
