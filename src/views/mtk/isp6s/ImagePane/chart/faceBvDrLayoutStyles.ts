import type { CSSProperties } from "react";

export const HS_WEIGHT_LINE_COLOR = "color-mix(in srgb, var(--normal-sheet-line) 56%, var(--colorNeutralStroke2))";

export const HS_WEIGHT_MAJOR_BORDER = `1px solid ${HS_WEIGHT_LINE_COLOR}`;

export const faceBvDrCardStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 74%, transparent)",
  borderRadius: "10px 10px 0 0",
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
};

export const faceBvDrCardHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 36,
  padding: "0 10px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 18%, var(--colorNeutralBackground2))",
};

export const faceBvDrTitleStyle: CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  gap: 8,
  minWidth: 0,
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 900,
};

export const faceBvDrTableScrollStyle: CSSProperties = {
  overflow: "hidden",
  minWidth: 0,
  padding: 0,
};

const FACE_BV_DR_FRAME_BORDER = `2px solid ${HS_WEIGHT_LINE_COLOR}`;

const FACE_BV_DR_CORNER_WIDTH = 72;

const FACE_BV_DR_CORNER_HEIGHT = 40;

export function faceBvDrTableStyle(columnCount: number): CSSProperties {
  const normalizedColumnCount = Math.max(1, columnCount);
  return {
    display: "grid",
    gridTemplateColumns: `${FACE_BV_DR_CORNER_WIDTH}px repeat(${normalizedColumnCount}, minmax(0, 1fr))`,
    gridTemplateRows: `${FACE_BV_DR_CORNER_HEIGHT}px`,
    gridAutoRows: "26px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    border: FACE_BV_DR_FRAME_BORDER,
    borderRadius: 0,
    overflow: "hidden",
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: normalizedColumnCount > 8 ? 10 : 11,
  };
}

export const faceBvDrCornerCellStyle: CSSProperties = {
  position: "relative",
  minWidth: 0,
  minHeight: FACE_BV_DR_CORNER_HEIGHT,
  padding: 0,
  borderRight: HS_WEIGHT_MAJOR_BORDER,
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
  background: "color-mix(in srgb, var(--colorBrandBackground2) 35%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground1)",
  fontWeight: 900,
  overflow: "hidden",
};

export const faceBvDrCornerDiagonalStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  pointerEvents: "none",
};

export const faceBvDrCornerBvStyle: CSSProperties = {
  position: "absolute",
  top: "66.667%",
  left: "33.333%",
  transform: "translate(-50%, -50%)",
  lineHeight: 1,
};

export const faceBvDrCornerDrStyle: CSSProperties = {
  position: "absolute",
  top: "33.333%",
  left: "66.667%",
  transform: "translate(-50%, -50%)",
  lineHeight: 1,
};

export const faceBvDrEmptyStyle: CSSProperties = {
  minHeight: 86,
  padding: 12,
  color: "var(--colorNeutralForeground3)",
  fontSize: 12,
};
