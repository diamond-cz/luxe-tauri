import type { CSSProperties } from "react";

export const thresholdCardStyle: CSSProperties = {
  position: "relative",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "12px 12px 0 0",
  margin: "0 0 12px",
  padding: 0,
  background: "var(--colorNeutralBackground1)",
  overflow: "hidden",
  boxShadow: "0 10px 26px rgba(0, 0, 0, 0.10)",
};

export const thresholdHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  minHeight: 42,
  padding: "0 12px",
  background: "var(--colorNeutralBackground2)",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
};

export const thresholdTitleStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 700,
  lineHeight: "18px",
};

export const thresholdFormulaStyle: CSSProperties = {
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 12,
  padding: "9px 12px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
};

export const nsCardPalette = {
  sectionHeader: "var(--colorNeutralBackground2)",
  nestedHeader: "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))",
  labelBackground: "var(--hs-weight-bv-bg)",
  labelForeground: "var(--hs-weight-cell-fg)",
  valueBackground: "var(--colorNeutralBackground1)",
  valueForeground: "var(--colorNeutralForeground1)",
  activeBackground: "color-mix(in srgb, var(--colorBrandBackground2) 24%, var(--colorNeutralBackground1))",
  accentForeground: "color-mix(in srgb, var(--colorBrandForeground2) 70%, var(--colorNeutralForeground1))",
  gridBorder: "1px solid var(--colorNeutralStroke2)",
  frameBorder: "1px solid var(--colorNeutralStroke1)",
};

export const nsSectionHeaderStyle: CSSProperties = {
  ...thresholdHeaderStyle,
  background: nsCardPalette.sectionHeader,
};

export const nsNestedResultStyle: CSSProperties = {
  color: nsCardPalette.accentForeground,
  fontVariantNumeric: "tabular-nums",
};

export const nsNorTSummaryStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
};

export const nsNorTOeReadoutStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "flex-end",
  flexWrap: "wrap",
  gap: 4,
  minWidth: 0,
  marginLeft: "auto",
  color: "var(--colorNeutralForeground2)",
  fontSize: 13,
};

export const nsNorTPanelHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 38,
  padding: "8px 10px",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  background: "var(--colorNeutralBackground2)",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 850,
};

export const nsNestedPanelHeaderStyle: CSSProperties = {
  ...nsNorTPanelHeaderStyle,
  background: nsCardPalette.nestedHeader,
};

export const nsProbabilityPanelHeaderStyle: CSSProperties = {
  ...nsNestedPanelHeaderStyle,
  borderRadius: "6px 6px 0 0",
};

export const nsNorTParamTableBorder = nsCardPalette.gridBorder;

export const nsNorTGroupedTableBorder = nsCardPalette.gridBorder;

export const nsNorTEvdDefineHeaderCellStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  boxSizing: "border-box",
  padding: "4px 3px",
  borderRight: nsNorTGroupedTableBorder,
  borderBottom: nsNorTGroupedTableBorder,
  background: nsCardPalette.labelBackground,
  color: nsCardPalette.labelForeground,
  fontSize: 11,
  lineHeight: "14px",
  fontWeight: 500,
  overflowWrap: "anywhere",
};

export const nsNorTParamTitleStyle: CSSProperties = {
  gridColumn: "1 / -1",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 8px",
  borderBottom: nsNorTParamTableBorder,
  background: nsCardPalette.nestedHeader,
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 500,
};

export const nsNorTGroupedTitleStyle: CSSProperties = {
  ...nsNorTParamTitleStyle,
  boxSizing: "border-box",
  padding: "4px 6px",
  borderBottom: nsNorTGroupedTableBorder,
  background: nsCardPalette.nestedHeader,
  lineHeight: "16px",
  textAlign: "center",
  overflowWrap: "anywhere",
};

export const nsProbabilityInterpolationTitleStyle: CSSProperties = {
  ...nsNorTGroupedTitleStyle,
  borderRadius: "6px 6px 0 0",
};

export function nsNorTGroupedValueCellFrameStyle(focused: boolean, lastColumn: boolean, lastRow = false, active = false, axisHeader = false): CSSProperties {
  return {
    ...nsNorTParamValueCellFrameStyle(focused, active, axisHeader),
    borderRight: lastColumn ? "none" : nsNorTGroupedTableBorder,
    borderBottom: lastRow ? "none" : nsNorTGroupedTableBorder,
  };
}

export function nsNorTParamValueCellFrameStyle(focused: boolean, active = false, axisHeader = false): CSSProperties {
  return {
    position: "relative",
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    padding: 0,
    borderBottom: nsNorTParamTableBorder,
    background: axisHeader ? nsCardPalette.labelBackground : active ? nsCardPalette.activeBackground : nsCardPalette.valueBackground,
    outline: focused ? `2px solid ${nsCardPalette.accentForeground}` : "none",
    outlineOffset: -2,
    boxShadow: "none",
    color: active || focused ? nsCardPalette.accentForeground : axisHeader ? nsCardPalette.labelForeground : nsCardPalette.valueForeground,
    fontWeight: active ? 700 : 500,
  };
}

export function nsNorTParamValueCellInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    height: "100%",
    minWidth: 0,
    padding: "0 6px",
    border: "none",
    outline: "none",
    background: "transparent",
    color: "inherit",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 12,
    fontWeight: "inherit",
    textAlign: "center",
    cursor: editable ? "text" : "default",
    boxSizing: "border-box",
  };
}

export const nsProbabilityBodyStyle: CSSProperties = {
  containerType: "inline-size",
  containerName: "ns-probability",
  padding: 0,
  background: "var(--colorNeutralBackground1)",
};

export const nsProbabilityChartGridStyle: CSSProperties = {
  display: "grid",
  alignItems: "stretch",
  gap: 0,
  minWidth: 0,
};

export const nsProbabilityParameterTablesStyle: CSSProperties = {
  display: "grid",
  alignContent: "start",
  gap: 10,
  padding: "10px 10px 30px",
  minWidth: 0,
};

export const nsProbabilityInterpolationTableStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 0.9fr) repeat(2, minmax(0, 1fr))",
  gridTemplateRows: "repeat(4, minmax(28px, auto))",
  minWidth: 0,
  border: nsCardPalette.frameBorder,
  borderRadius: 6,
  overflow: "hidden",
};

export const nsProbabilityEmbeddedCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  minWidth: 0,
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
  borderRadius: 0,
  boxShadow: "none",
};

export const nsProbabilityChartPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  position: "relative",
  minWidth: 0,
  flex: "1 1 auto",
  maxWidth: 620,
  margin: "0 auto",
};

export const nsProbabilityCurveEditorStyle: CSSProperties = {
  position: "absolute",
  top: 4,
  right: 4,
  display: "grid",
  gridTemplateColumns: "56px repeat(2, 54px)",
  gridTemplateRows: "repeat(2, 22px)",
  gap: 0,
  overflow: "hidden",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: 8,
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
  zIndex: 1,
};

export const nsProbabilityFitPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  position: "relative",
  flex: "1 1 auto",
  width: "100%",
  minWidth: 0,
  minHeight: 220,
};

export const nsProbabilityOverlayEditorStyle: CSSProperties = {
  right: 8,
  width: "min(166px, calc(100% - 16px))",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
};

export const nsProbabilityViewportStyle: CSSProperties = {
  position: "relative",
  flex: "1 1 0",
  minHeight: 220,
  minWidth: 0,
};

export const nsProbabilityFitSvgStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  display: "block",
  background: "var(--colorNeutralBackground1)",
};

export const nsProbabilityCurveEditorLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 4px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
  background: "color-mix(in srgb, var(--colorNeutralForeground1) 3%, var(--colorNeutralBackground1))",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 10,
  fontWeight: 850,
  textTransform: "none",
};

export function nsProbabilityCurveEditorCellStyle(editable: boolean, focused: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    padding: 0,
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    borderColor: focused
      ? "var(--colorBrandForeground1)"
      : "color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : "none",
    outlineOffset: -2,
    background: editable
      ? "var(--colorNeutralBackground1)"
      : "color-mix(in srgb, var(--colorNeutralForeground1) 4%, var(--colorNeutralBackground1))",
    boxShadow: focused
      ? "inset 0 0 0 1px var(--colorBrandForeground1)"
      : "none",
    transition: "border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease",
  };
}

export function nsProbabilityCurveEditorInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    height: "100%",
    minWidth: 0,
    padding: "0 4px",
    border: "none",
    outline: "none",
    background: "transparent",
    color: editable ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForegroundDisabled)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 10,
    fontWeight: 800,
    textAlign: "center",
    cursor: editable ? "text" : "default",
    boxSizing: "border-box",
  };
}

export const nsProbabilityBoundaryLineStyle: CSSProperties = {
  stroke: "rgba(239, 68, 68, 0.78)",
  strokeWidth: 1,
  strokeDasharray: "4 4",
};

export const nsProbabilityCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "#17a8e5",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

export const nsProbabilityEndpointPointStyle: CSSProperties = {
  fill: "#c97911",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 1.4,
};

export const nsProbabilityCurrentGuideLineStyle: CSSProperties = {
  stroke: "rgba(126, 71, 196, 0.7)",
  strokeWidth: 1.2,
  strokeDasharray: "4 4",
};

export const nsProbabilityCurrentPointStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 1.5,
};

export const nsProbabilityCurrentValueTextStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 4,
  paintOrder: "stroke",
  fontSize: 12,
  fontWeight: 850,
};

export const thresholdGroupActionsStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  flex: "0 0 auto",
};

export const hsWeightSelectedPointStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorBrandForeground1)",
  fontSize: 13,
  fontWeight: 800,
};

export const hsWeightWetValueStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontWeight: 800,
};

export const hsWeightInterpolatedValueStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontWeight: 800,
};

export function sourceButtonStyle(enabled: boolean): CSSProperties {
  return {
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 8,
    background: enabled ? "var(--colorNeutralBackground3)" : "var(--colorNeutralBackground2)",
    color: enabled ? "var(--colorBrandForeground1)" : "var(--colorNeutralForegroundDisabled)",
    cursor: enabled ? "pointer" : "default",
  };
}

export function groupSourceButtonStyle(enabled: boolean): CSSProperties {
  return {
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 8,
    background: enabled ? "var(--colorNeutralBackground1)" : "var(--colorNeutralBackground2)",
    color: enabled ? "var(--colorBrandForeground1)" : "var(--colorNeutralForegroundDisabled)",
    cursor: enabled ? "pointer" : "default",
  };
}

export const chartSvgStyle: CSSProperties = {
  display: "block",
  width: "100%",
  maxWidth: 620,
  minHeight: 220,
  margin: "0 auto",
  background: "var(--colorNeutralBackground1)",
  boxSizing: "border-box",
};

export const chartTitleTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 700,
};

export const chartAxisTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground2)",
  fontSize: 11,
};

export const b2dAxisLineStyle: CSSProperties = {
  stroke: "color-mix(in srgb, var(--colorPaletteMarigoldForeground2) 78%, #5f3b00)",
  strokeWidth: 3,
  strokeLinecap: "round",
};

export const b2dArrowStyle: CSSProperties = {
  fill: "color-mix(in srgb, var(--colorPaletteMarigoldForeground2) 78%, #5f3b00)",
};

export const b2dXAxisLabelStyle: CSSProperties = {
  fill: "var(--colorPaletteDarkOrangeForeground2)",
  fontSize: 10,
  fontWeight: 700,
};
