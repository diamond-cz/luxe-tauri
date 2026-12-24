import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown24Regular, ChevronUp24Regular, Code24Regular, Save24Regular } from "@fluentui/react-icons";
import type { CardSourceSpec } from "@/ipc/cppParser";
import type { FieldEntry } from "@/types/cpp_parser";
import type { NsProbabilityCurve, NsProbabilityCurveFieldId } from "@/features/mtk/isp6s/ae/model";
import type { ChartSourceJumpDetails } from "./chartSourceFields";
import type { NsProbabilityCurveId, NsProbabilityCurveCellTarget } from "./nsProbabilitySource";
import { NS_PROBABILITY_SOURCE_PATHS, NS_PROBABILITY_SOURCE_KEYWORDS } from "./nsProbabilitySource";
import { isFiniteNsProbabilityCurve, locateLinearInterpolationIndexes, formatComputedNumber, clamp } from "@/features/mtk/isp6s/ae/targetCalculations";
import { nsProbabilityChartData } from "@/features/mtk/isp6s/ae/nsProbabilityProjection";
import { EditableNumberTableCell } from "./chartNumberCell";
import { sourceJumpDetails, formatInputNumber, formatOneDecimalNumber } from "./chartSourceFields";
import { useNsProbabilityController, type NsProbabilityCardProps } from "./useNsProbabilityController";
import { FormulaHelpPopover } from "./FormulaHeader";
import { NsProbabilityFormulaDetails } from "./NsProbabilityFormulaDetails";

export function NsProbabilityCard(props: NsProbabilityCardProps) {
  const { onSaveSourceDraft, onSourceJump, onExpandedChange } = props;
  const { t } = useTranslation();
  const parameterTablesRef = useRef<HTMLDivElement>(null);
  const { expanded, setExpanded, editableSource, bv, cdf, sourceProb, sourceBvProb, sourceCdfProb,
    bvProb, cdfProb, computedProb, canEdit, tableDirty, previewCurveCell, updateCurveCell } = useNsProbabilityController(props);
  return (
    <section style={{ ...thresholdCardStyle, borderRadius: 12 }}>
      <div style={nsSectionHeaderStyle}>
        <div style={thresholdTitleStyle}>NS Probability</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button
            type="button"
            aria-label="Jump to NS Probability source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("NS.Probability", {
              keywords: [...NS_PROBABILITY_SOURCE_KEYWORDS],
              paths: [...NS_PROBABILITY_SOURCE_PATHS],
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? "Collapse NS Probability" : "Expand NS Probability"}
            onClick={() => setExpanded((current) => {
              const next = !current;
              onExpandedChange?.(next);
              return next;
            })}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={nsNorTSummaryStyle}>
        <strong style={hsWeightSelectedPointStyle}>
          BV {formatComputedNumber(bv)} / CDF {formatComputedNumber(cdf)}
        </strong>
        <span style={nsNorTOeReadoutStyle}>
          <span>NS Prob:</span>
          <span style={hsWeightWetValueStyle}>{formatComputedNumber(sourceProb)}</span>
          <span>-&gt;</span>
          <span style={hsWeightInterpolatedValueStyle}>{formatOneDecimalNumber(computedProb)}</span>
          <FormulaHelpPopover label={`NS Probability · ${t("ns_area.details")}`} width={760}>
            <NsProbabilityFormulaDetails source={editableSource} bv={bv} cdf={cdf}
              recorded={{ bv: sourceBvProb, cdf: sourceCdfProb, probability: sourceProb }}
              calculated={{ bv: bvProb, cdf: cdfProb, probability: computedProb }} />
          </FormulaHelpPopover>
        </span>
      </div>
      {expanded && <div style={nsProbabilityBodyStyle}>
        <div className="chart-map-ns-probability-grid" style={nsProbabilityChartGridStyle}>
          <div className="chart-map-ns-probability-parameters" style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>{t("ns_probability.parameters_title")}</div>
            <div ref={parameterTablesRef} className="chart-map-ns-probability-tables" style={nsProbabilityParameterTablesStyle}>
              {(["bv", "cdf"] as const).map((curveId) => (
                <NsProbabilityInterpolationTable
                  key={curveId}
                  curveId={curveId}
                  curve={editableSource?.[curveId] ?? null}
                  currentValue={curveId === "bv" ? bv : cdf}
                  sourceFields={editableSource?.fields ?? []}
                  editable={canEdit}
                  onCellPreview={previewCurveCell}
                  onCellCommit={updateCurveCell}
                  onSourceJump={onSourceJump}
                />
              ))}
            </div>
          </div>
          <div style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>
              <span>BV Prob</span>
              <strong style={nsNestedResultStyle}>{formatOneDecimalNumber(bvProb)}</strong>
            </div>
            <NsProbabilityCurveChart
              title="BV Prob"
              axisAlignmentRef={parameterTablesRef}
              showTitle={false}
              showEditor={false}
              fitContainer
              xAxisLabel="BV"
              currentLabel="BV"
              currentValue={bv}
              curveId="bv"
              curve={editableSource?.bv ?? null}
              editable={canEdit}
              editorRowLabels={["bv", "prob"]}
              sourceFields={editableSource?.fields ?? []}
              onCellPreview={previewCurveCell}
              onCellCommit={updateCurveCell}
              onSourceJump={onSourceJump}
            />
          </div>
          <div style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>
              <span>CDF Prob</span>
              <strong style={nsNestedResultStyle}>{formatOneDecimalNumber(cdfProb)}</strong>
            </div>
            <NsProbabilityCurveChart
              title="CDF Prob"
              axisAlignmentRef={parameterTablesRef}
              showTitle={false}
              showEditor={false}
              fitContainer
              xAxisLabel="CDF"
              currentLabel="CDF"
              currentValue={cdf}
              curveId="cdf"
              curve={editableSource?.cdf ?? null}
              editable={canEdit}
              editorRowLabels={["cdf", "prob"]}
              sourceFields={editableSource?.fields ?? []}
              onCellPreview={previewCurveCell}
              onCellCommit={updateCurveCell}
              onSourceJump={onSourceJump}
            />
          </div>
        </div>
      </div>}
    </section>
  );
}

export function NsProbabilityInterpolationTable({ curveId, curve, currentValue = NaN, sourceFields, editable, onCellPreview, onCellCommit, onSourceJump }: {
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve | null;
  currentValue?: number;
  sourceFields: FieldEntry[];
  editable: boolean;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: NsProbabilityCardProps["onSourceJump"];
}) {
  const axis = curveId === "bv" ? "BV" : "CDF";
  const title = `${axis} Prob`;
  const activeIndexes = nsProbabilityTableActiveIndexes(curve, currentValue);
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: axis, fields: ["x0", "x1"] },
    { label: "Prob", fields: ["y0", "y1"] },
  ];
  return (
    <div role="table" aria-label={title} style={nsProbabilityInterpolationTableStyle}>
      <div style={nsProbabilityInterpolationTitleStyle}>{title}</div>
      <div role="row" style={{ display: "contents" }}>
        {["Interval", `${axis}_L`, `${axis}_H`].map((label, index) => (
          <div key={label} role="columnheader" style={{ ...nsNorTEvdDefineHeaderCellStyle,
            borderRight: index === 2 ? "none" : nsNorTGroupedTableBorder }}>{label}</div>
        ))}
      </div>
      {rows.map((row, rowIndex) => (
        <div key={row.label} role="row" style={{ display: "contents" }}>
          <div role="rowheader" style={{ ...nsNorTEvdDefineHeaderCellStyle,
            borderBottom: rowIndex === 1 ? "none" : nsNorTGroupedTableBorder }}>{row.label}</div>
          {row.fields.map((fieldId, columnIndex) => {
            const field = curve?.fields[fieldId];
            return <div key={fieldId} role="cell" style={{ display: "contents" }}>
              <NsProbabilityTableValueCell
                fieldId={fieldId} field={field} value={curve?.[fieldId] ?? NaN}
                ariaLabel={field ? `${curveId}.${fieldId}.${field.path}` : `${curveId}.${fieldId}`}
                sourceLabel={`NS.Probability.${curveId}.${fieldId}`}
                sourceFields={sourceFields} editable={editable} grouped
                plainBackground
                axisHeader={rowIndex === 0} active={activeIndexes.has(columnIndex)}
                lastColumn={columnIndex === 1} lastRow={rowIndex === 1}
                onCellPreview={(fieldId, value) => onCellPreview?.({ curveId, fieldId }, value)}
                onCellCommit={(fieldId, value) => onCellCommit?.({ curveId, fieldId }, value)}
                onSourceJump={onSourceJump}
              />
            </div>;
          })}
        </div>
      ))}
    </div>
  );
}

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
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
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
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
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

export function FaceTableSaveButton({
  dirty, hideWhenClean = false, onSave,
}: {
  dirty: boolean;
  hideWhenClean?: boolean;
  onSave?: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (hideWhenClean && !dirty) return null;
  return (
    <button
      type="button"
      style={{ ...groupSourceButtonStyle(Boolean(dirty && onSave)), opacity: dirty ? 1 : 0.45, position: "relative" }}
      disabled={!dirty || !onSave || saving}
      title={error ?? (dirty ? "保存表格修改" : "表格未修改")}
      data-source-input-barrier
      aria-label={dirty ? "保存表格修改" : "表格未修改"}
      onClick={() => {
        if (!onSave) return;
        setSaving(true);
        setError(null);
        void onSave().catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
          .finally(() => setSaving(false));
      }}
    >
      <Save24Regular className="h-4 w-4" />
      {dirty && <span style={{ position: "absolute", top: -4, right: -2, color: "var(--colorPaletteRedForeground1)", fontWeight: 700 }}>*</span>}
    </button>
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

export interface NsProbabilityTableEditProps {
  editable?: boolean;
  onCellPreview?: (fieldId: NsProbabilityCurveFieldId, value: string) => void;
  onCellCommit?: (fieldId: NsProbabilityCurveFieldId, value: string) => boolean | void;
}

export function nsProbabilityTableActiveIndexes(curve: NsProbabilityCurve | null, currentValue: number): Set<number> {
  return curve && isFiniteNsProbabilityCurve(curve)
    ? locateLinearInterpolationIndexes(currentValue, [curve.x0, curve.x1])
    : new Set<number>();
}

export function NsProbabilityTableValueCell({ fieldId, field, value, ariaLabel, sourceLabel, sourceFields, onSourceJump,
  editable = false, onCellPreview, onCellCommit, lastRow = false, grouped = false, lastColumn = false, active = false, axisHeader = false, plainBackground = false, plainValue = false,
}: NsProbabilityTableEditProps & {
  fieldId: NsProbabilityCurveFieldId;
  field: FieldEntry | null | undefined;
  value: number;
  ariaLabel: string;
  sourceLabel: string;
  sourceFields: FieldEntry[];
  onSourceJump?: NsProbabilityCardProps["onSourceJump"];
  lastRow?: boolean;
  grouped?: boolean;
  lastColumn?: boolean;
  active?: boolean;
  axisHeader?: boolean;
  plainBackground?: boolean;
  plainValue?: boolean;
}) {
  return <EditableNumberTableCell
    ariaLabel={ariaLabel}
    value={field?.value ?? formatInputNumber(value)}
    editable={editable && Boolean(field)}
    active={active}
    frameStyle={({ focused }) => ({ ...(grouped ? nsNorTGroupedValueCellFrameStyle(focused, lastColumn, lastRow, active, axisHeader) : { ...nsNorTParamValueCellFrameStyle(focused, active, axisHeader), borderRight: nsNorTParamTableBorder,
      borderBottom: lastRow ? "none" : nsNorTParamTableBorder }), ...(plainBackground || plainValue ? { background: "transparent" } : {}),
      ...(plainValue ? { color: "inherit" } : {}) })}
    inputStyle={({ editable }) => nsNorTParamValueCellInputStyle(editable)}
    onPreview={(value) => onCellPreview?.(fieldId, value)}
    onCommit={(value) => onCellCommit?.(fieldId, value)}
    onSourceJump={field && field.line > 0 && onSourceJump ? (value) => onSourceJump(sourceLabel,
      { paths: [field.path], jump_to: "first", highlight: "ranges" }, sourceJumpDetails(sourceFields, field, value)) : undefined}
    commitBeforeSourceJump
    commitPreviewedValue
  />;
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
