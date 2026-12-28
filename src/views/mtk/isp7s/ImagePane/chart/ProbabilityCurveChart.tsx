import { Fragment, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { CardSourceSpec } from "@/ipc/cppParser";
import type { FieldEntry } from "@/types/cpp_parser";
import type { NsProbabilityCurve, NsProbabilityCurveFieldId } from "@/features/mtk/isp7s/ae/model";
import { clamp, formatComputedNumber } from "@/features/mtk/isp7s/ae/targetCalculations";
import { nsProbabilityChartData } from "@/features/mtk/isp7s/ae/nsProbabilityProjection";
import type { Isp7sChartSourceJumpDetails } from "@/views/mtk/isp7s/ImagePane/contracts";
import type { NsProbabilityCurveId, NsProbabilityCurveCellTarget } from "@/views/mtk/isp7s/ImagePane/nsProbabilitySource";
import { EditableNumberTableCell } from "@/views/mtk/isp7s/ImagePane/chartNumberCell";
import { sourceJumpDetails, formatInputNumber, formatOneDecimalNumber } from "@/views/mtk/isp7s/ImagePane/chartSourceFields";
import {
  nsCardPalette,
  nsProbabilityChartPanelStyle,
  nsProbabilityCurveEditorStyle,
  nsProbabilityFitPanelStyle,
  nsProbabilityOverlayEditorStyle,
  nsProbabilityViewportStyle,
  nsProbabilityFitSvgStyle,
  nsProbabilityCurveEditorLabelStyle,
  nsProbabilityCurveEditorCellStyle,
  nsProbabilityCurveEditorInputStyle,
  nsProbabilityBoundaryLineStyle,
  nsProbabilityCurveStyle,
  nsProbabilityEndpointPointStyle,
  nsProbabilityCurrentGuideLineStyle,
  nsProbabilityCurrentPointStyle,
  nsProbabilityCurrentValueTextStyle,
  chartSvgStyle,
  chartTitleTextStyle,
  chartAxisTextStyle,
  b2dAxisLineStyle,
  b2dArrowStyle,
  b2dXAxisLabelStyle,
} from "./styles";

export function NsProbabilityCurveChart({
  title,
  xAxisLabel,
  currentLabel,
  currentValue,
  curveId,
  curve,
  editable,
  editorRowLabels,
  sourceFields,
  showTitle = true,
  fitContainer = false,
  showEditor = true,
  axisAlignmentRef,
  sourceJumpLabelPrefix = "NS.Probability",
  onCellPreview,
  onCellCommit,
  onSourceJump,
}: {
  title: string;
  xAxisLabel: string;
  currentLabel: string;
  currentValue: number;
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve | null;
  editable: boolean;
  editorRowLabels: readonly [string, string];
  sourceFields: FieldEntry[];
  showTitle?: boolean;
  fitContainer?: boolean;
  showEditor?: boolean;
  axisAlignmentRef?: RefObject<HTMLDivElement>;
  sourceJumpLabelPrefix?: string;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number; alignedAxisY: number | null }>({ width: 430, height: 200, alignedAxisY: null });
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!fitContainer || !element) return;
    const update = () => {
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      if (width <= 0 || height <= 0) return;
      const rect = element.getBoundingClientRect();
      const lastTable = axisAlignmentRef?.current?.lastElementChild;
      const inputs = lastTable?.querySelectorAll("input");
      const table = (inputs?.[inputs.length - 1]?.parentElement ?? lastTable)?.getBoundingClientRect();
      const tableAxisY = table ? table.bottom - rect.top : NaN;
      const alignedAxisY = table && table.right <= rect.left + 1 && tableAxisY >= 64
        ? tableAxisY : null;
      setViewport((previous) => previous.width === width && previous.height === height && previous.alignedAxisY === alignedAxisY
        ? previous : { width, height, alignedAxisY });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (axisAlignmentRef?.current) observer.observe(axisAlignmentRef.current);
    update();
    return () => observer.disconnect();
  }, [fitContainer, axisAlignmentRef]);
  const chart = fitContainer
    ? { ...viewport, left: 16, right: 28, top: 6, bottom: 32 }
    : { width: 430, height: 200, left: 56, right: 28, top: 34, bottom: 40 };
  const plotW = chart.width - chart.left - chart.right;
  const axisY = fitContainer && viewport.alignedAxisY !== null ? viewport.alignedAxisY : chart.height - chart.bottom;
  const plotH = axisY - chart.top;
  const { axis: activeCurve, endpoints, currentYValue, xMin, xMax, yMin, yMax } = nsProbabilityChartData(curve, currentValue, curveId, fitContainer);
  const xToPx = (value: number) => chart.left + ((value - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (value: number) => chart.top + (1 - (value - yMin) / (yMax - yMin)) * plotH;
  const yPointToPx = (value: number) => yToPx(clamp(value, yMin, yMax));
  const currentY = yPointToPx(currentYValue);
  const currentX = xToPx(clamp(currentValue, xMin, xMax));
  const pointCollisionBounds = endpoints
    ? [
        { x: xToPx(endpoints.left.x), y: yPointToPx(endpoints.left.y) },
        { x: xToPx(endpoints.right.x), y: yPointToPx(endpoints.right.y) },
      ].map((point) => ({
        left: point.x - 8,
        right: point.x + 8,
        top: point.y - 8,
        bottom: point.y + 8,
      }))
    : [];
  const editorBounds = {
    left: chart.width - (fitContainer ? 8 + Math.min(166, chart.width - 16) : 4 + 108),
    right: chart.width - (fitContainer ? 8 : 4),
    top: 4,
    bottom: 4 + 44,
  };
  const pointLabel = layoutNsProbabilityPointLabel({
    width: chart.width, axisY, pointX: currentX, pointY: currentY,
    axisLabel: currentLabel, input: formatComputedNumber(currentValue), probability: formatOneDecimalNumber(currentYValue),
    obstacles: [...pointCollisionBounds, ...(showEditor && curve ? [editorBounds] : [])],
  });
  const curvePath = endpoints
    ? [
        [xMin, endpoints.left.y],
        [endpoints.left.x, endpoints.left.y],
        [endpoints.right.x, endpoints.right.y],
        [xMax, endpoints.right.y],
      ].map(([x, y], index) => `${index === 0 ? "M" : "L"} ${xToPx(x)} ${yPointToPx(y)}`).join(" ")
    : "";
  const staggerTicks = fitContainer && activeCurve
    && Math.abs(xToPx(activeCurve.x1) - xToPx(activeCurve.x0))
      < (formatComputedNumber(activeCurve.x0).length + formatComputedNumber(activeCurve.x1).length) * 3.5 + 8;

  const chartSvg = (
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={fitContainer ? nsProbabilityFitSvgStyle : chartSvgStyle} role="img" aria-label={`${title} chart`}>
        {showTitle && <text x={12} y={18} textAnchor="start" style={chartTitleTextStyle}>{title}</text>}
        <line x1={chart.left} y1={axisY} x2={chart.left} y2={chart.top + 8} style={b2dAxisLineStyle} />
        <line x1={chart.left} y1={axisY} x2={chart.left + plotW + 10} y2={axisY} style={b2dAxisLineStyle} />
        <path d={`M ${chart.left} ${chart.top + 2} L ${chart.left - 4} ${chart.top + 10} L ${chart.left + 4} ${chart.top + 10} Z`} style={b2dArrowStyle} />
        <path d={`M ${chart.left + plotW + 15} ${axisY} L ${chart.left + plotW + 7} ${axisY - 4} L ${chart.left + plotW + 7} ${axisY + 4} Z`} style={b2dArrowStyle} />
        {activeCurve && endpoints ? (
          <>
            <line x1={chart.left} y1={yPointToPx(endpoints.left.y)} x2={xToPx(endpoints.left.x)} y2={yPointToPx(endpoints.left.y)} style={nsProbabilityBoundaryLineStyle} />
            <line x1={xToPx(endpoints.left.x)} y1={yPointToPx(endpoints.left.y)} x2={xToPx(endpoints.left.x)} y2={axisY} style={nsProbabilityBoundaryLineStyle} />
            <line x1={chart.left} y1={yPointToPx(endpoints.right.y)} x2={xToPx(endpoints.right.x)} y2={yPointToPx(endpoints.right.y)} style={nsProbabilityBoundaryLineStyle} />
            <line x1={xToPx(endpoints.right.x)} y1={yPointToPx(endpoints.right.y)} x2={xToPx(endpoints.right.x)} y2={axisY} style={nsProbabilityBoundaryLineStyle} />
            <path d={curvePath} style={nsProbabilityCurveStyle} />
            <circle cx={xToPx(endpoints.left.x)} cy={yPointToPx(endpoints.left.y)} r={3.2} style={nsProbabilityEndpointPointStyle} />
            <circle cx={xToPx(endpoints.right.x)} cy={yPointToPx(endpoints.right.y)} r={3.2} style={nsProbabilityEndpointPointStyle} />
            {Number.isFinite(currentValue) && Number.isFinite(currentYValue) && (
              <>
                <line x1={chart.left} y1={currentY} x2={currentX} y2={currentY} style={nsProbabilityCurrentGuideLineStyle} />
                <line x1={currentX} y1={currentY} x2={currentX} y2={axisY} style={nsProbabilityCurrentGuideLineStyle} />
                <circle cx={currentX} cy={currentY} r={3.6} style={nsProbabilityCurrentPointStyle} />
                <g data-ns-point-label={pointLabel.mode} transform={`translate(${pointLabel.x} ${pointLabel.y})`}
                  style={{ ...nsProbabilityCurrentValueTextStyle, fill: nsCardPalette.accentForeground,
                    fontFamily: "var(--luxe-font-monospace)", fontSize: pointLabel.fontSize, fontWeight: 700 }}>
                  {pointLabel.mode === "stacked" ? [
                    { label: currentLabel, value: formatComputedNumber(currentValue) },
                    { label: "P", value: formatOneDecimalNumber(currentYValue) },
                  ].map((row, index) => <text key={row.label} y={12 + index * 16}>
                    <tspan x={pointLabel.colonX - 2} textAnchor="end">{row.label}</tspan>
                    <tspan x={pointLabel.colonX}>:</tspan>
                    <tspan x={pointLabel.colonX + 9}>{row.value}</tspan>
                  </text>) : <text x={0} y={12}>{pointLabel.text}</text>}
                </g>
              </>
            )}
            <text x={xToPx(activeCurve.x0)} y={axisY + 13} textAnchor="middle" style={chartAxisTextStyle}>{formatComputedNumber(activeCurve.x0)}</text>
            <text x={xToPx(activeCurve.x1)} y={axisY + (staggerTicks ? 26 : 13)} textAnchor="middle" style={chartAxisTextStyle}>{formatComputedNumber(activeCurve.x1)}</text>
          </>
        ) : (
          <text x={chart.left + plotW / 2} y={chart.top + plotH / 2} textAnchor="middle" style={chartAxisTextStyle}>
            Data source pending
          </text>
        )}
        <text x={chart.width - 12} y={axisY - 7} textAnchor="end" style={b2dXAxisLabelStyle}>{xAxisLabel}</text>
      </svg>
  );
  const editor = showEditor && curve && (
        <NsProbabilityCurveValueGrid
          compactOverlay={fitContainer}
          curveId={curveId}
          curve={curve}
          editable={editable}
          rowLabels={editorRowLabels}
          sourceFields={sourceFields}
          sourceJumpLabelPrefix={sourceJumpLabelPrefix}
          onCellPreview={onCellPreview}
          onCellCommit={onCellCommit}
          onSourceJump={onSourceJump}
        />
  );
  return (
    <div style={fitContainer ? nsProbabilityFitPanelStyle : nsProbabilityChartPanelStyle}>
      {fitContainer ? <>
        <div ref={viewportRef} style={{ ...nsProbabilityViewportStyle,
          minHeight: Math.max(220, Math.ceil((viewport.alignedAxisY ?? 0) + 32)) }}>{chartSvg}</div>
        {editor}
      </> : <>{chartSvg}{editor}</>}
    </div>
  );
}

export function NsProbabilityCurveValueGrid({
  compactOverlay = false,
  curveId,
  curve,
  editable,
  rowLabels,
  sourceFields,
  sourceJumpLabelPrefix,
  onCellPreview,
  onCellCommit,
  onSourceJump,
}: {
  compactOverlay?: boolean;
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve;
  editable: boolean;
  rowLabels: readonly [string, string];
  sourceFields: FieldEntry[];
  sourceJumpLabelPrefix: string;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => void;
}) {
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: rowLabels[0], fields: ["x0", "x1"] },
    { label: rowLabels[1], fields: ["y0", "y1"] },
  ];
  return (
    <div style={compactOverlay ? { ...nsProbabilityCurveEditorStyle, ...nsProbabilityOverlayEditorStyle } : nsProbabilityCurveEditorStyle}>
      {rows.map((row) => (
        <Fragment key={row.label}>
          <div style={nsProbabilityCurveEditorLabelStyle}>{row.label}</div>
          {row.fields.map((fieldId) => {
            const field = curve.fields[fieldId];
            const value = field?.value ?? formatInputNumber(curve[fieldId]);
            return (
              <NsProbabilityEditableValueCell
                key={fieldId}
                value={value}
                editable={editable && Boolean(field)}
                ariaLabel={field ? `${curveId}.${fieldId}.${field.path}` : `${curveId}.${fieldId}`}
                onPreview={(nextValue) => onCellPreview?.({ curveId, fieldId }, nextValue)}
                onCommit={(nextValue) => onCellCommit?.({ curveId, fieldId }, nextValue)}
                onSourceJump={field && onSourceJump
                  ? (value) => onSourceJump(`${sourceJumpLabelPrefix}.${fieldId}`, {
                      paths: [field.path],
                      jump_to: "first",
                      highlight: "ranges",
                    }, sourceJumpDetails(sourceFields, field, value))
                  : undefined}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

export function NsProbabilityEditableValueCell({
  value,
  editable,
  ariaLabel,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  value: string;
  editable: boolean;
  ariaLabel: string;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  return (
    <EditableNumberTableCell
      value={value}
      editable={editable}
      ariaLabel={ariaLabel}
      frameStyle={({ editable: cellEditable, focused }) => nsProbabilityCurveEditorCellStyle(cellEditable, focused)}
      inputStyle={({ editable: cellEditable }) => nsProbabilityCurveEditorInputStyle(cellEditable)}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump={Boolean(onSourceJump)}
      commitPreviewedValue={Boolean(onSourceJump)}
    />
  );
}

export function layoutNsProbabilityPointLabel({ width, axisY, pointX, pointY, axisLabel, input, probability, obstacles }: {
  width: number; axisY: number; pointX: number; pointY: number;
  axisLabel: string; input: string; probability: string;
  obstacles: Array<{ left: number; right: number; top: number; bottom: number }>;
}) {
  // Monospaced 12px text uses a conservative glyph width. Colon and value
  // columns are shared by both rows, so short names such as P stay aligned.
  const glyph = 7.5, margin = 8;
  const availableWidth = Math.max(1, width - margin * 2);
  const colonX = Math.max(axisLabel.length, 1) * glyph + 2;
  const stackedWidth = colonX + 9 + Math.max(input.length, probability.length) * glyph;
  const xPoint = Number.isFinite(pointX) ? pointX : width / 2;
  const yPoint = Number.isFinite(pointY) ? pointY : axisY;
  const blocked = [...obstacles, { left: xPoint - 6, right: xPoint + 6, top: yPoint - 6, bottom: yPoint + 6 }];
  const positions = (labelWidth: number) => [xPoint - labelWidth / 2, xPoint + 12, xPoint - labelWidth - 12]
    .map((x) => clamp(x, margin, Math.max(margin, width - labelWidth - margin)));
  const clear = (x: number, y: number, w: number, h: number) => !blocked.some((obstacle) =>
    rectsOverlap({ left: x, right: x + w, top: y, bottom: y + h }, obstacle));
  const stackedY = yPoint - 42;
  if (stackedY >= 6 && stackedWidth <= availableWidth) {
    const x = positions(stackedWidth).find((x) => clear(x, stackedY, stackedWidth, 32));
    if (x !== undefined) return { mode: "stacked" as const, x, y: stackedY, width: stackedWidth, height: 32, colonX, fontSize: 12, text: "" };
  }
  const text = `${axisLabel},P:${input},${probability}`;
  const naturalWidth = text.length * glyph;
  const labelWidth = Math.min(naturalWidth, availableWidth);
  const fontSize = 12 * Math.min(1, availableWidth / Math.max(1, naturalWidth));
  const ys = [clamp(yPoint - 26, 6, Math.max(6, axisY - 20)), clamp(yPoint + 12, 6, Math.max(6, axisY - 20))];
  const candidates = ys.flatMap((y) => positions(labelWidth).map((x) => ({ x, y })));
  const position = candidates.find(({ x, y }) => clear(x, y, labelWidth, 16)) ?? candidates[0];
  return { mode: "compact" as const, ...position, width: labelWidth, height: 16, colonX: 0, fontSize, text };
}

export function rectsOverlap(
  left: { left: number; right: number; top: number; bottom: number },
  right: { left: number; right: number; top: number; bottom: number },
): boolean {
  return left.left < right.right
    && left.right > right.left
    && left.top < right.bottom
    && left.bottom > right.top;
}
