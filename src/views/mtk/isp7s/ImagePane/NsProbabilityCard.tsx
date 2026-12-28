import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown24Regular, ChevronUp24Regular, Code24Regular } from "@fluentui/react-icons";
import type { FieldEntry } from "@/types/cpp_parser";
import type { NsProbabilityCurve, NsProbabilityCurveFieldId } from "@/features/mtk/isp7s/ae/model";
import { formatComputedNumber } from "@/features/mtk/isp7s/ae/targetCalculations";
import type { NsProbabilityCurveId, NsProbabilityCurveCellTarget } from "./nsProbabilitySource";
import { NS_PROBABILITY_SOURCE_PATHS, NS_PROBABILITY_SOURCE_KEYWORDS } from "./nsProbabilitySource";
import { formatOneDecimalNumber } from "./chartSourceFields";
import { useNsProbabilityController, type NsProbabilityCardProps } from "./useNsProbabilityController";
import { FormulaHelpPopover } from "./FormulaHeader";
import { NsProbabilityFormulaDetails } from "./NsProbabilityFormulaDetails";
import { NsProbabilityCurveChart } from "@/views/mtk/isp7s/ImagePane/chart/ProbabilityCurveChart";
import { NsProbabilityTableValueCell, nsProbabilityTableActiveIndexes } from "@/views/mtk/isp7s/ImagePane/chart/ProbabilityTableCells";
import { FaceTableSaveButton } from "@/views/mtk/isp7s/ImagePane/chart/SourceTableSaveButton";
import {
  thresholdCardStyle,
  thresholdTitleStyle,
  nsSectionHeaderStyle,
  nsNestedResultStyle,
  nsNorTSummaryStyle,
  nsNorTOeReadoutStyle,
  nsProbabilityPanelHeaderStyle,
  nsNorTGroupedTableBorder,
  nsNorTEvdDefineHeaderCellStyle,
  nsProbabilityInterpolationTitleStyle,
  nsProbabilityBodyStyle,
  nsProbabilityChartGridStyle,
  nsProbabilityParameterTablesStyle,
  nsProbabilityInterpolationTableStyle,
  nsProbabilityEmbeddedCardStyle,
  thresholdGroupActionsStyle,
  hsWeightSelectedPointStyle,
  hsWeightWetValueStyle,
  hsWeightInterpolatedValueStyle,
  groupSourceButtonStyle,
} from "@/views/mtk/isp7s/ImagePane/chart/styles";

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
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} className="isp7s-chart-card-action" />
          <button
            type="button"
            aria-label="Jump to NS Probability source"
            className="isp7s-chart-card-action"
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
            className="isp7s-chart-card-action"
            onClick={() => setExpanded((current) => {
              const next = !current;
              onExpandedChange?.(next);
              return next;
            })}
            style={groupSourceButtonStyle(true)}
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
        <div className="isp7s-chart-map-ns-probability-grid" style={nsProbabilityChartGridStyle}>
          <div className="isp7s-chart-map-ns-probability-parameters" style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>{t("ns_probability.parameters_title")}</div>
            <div ref={parameterTablesRef} className="isp7s-chart-map-ns-probability-tables" style={nsProbabilityParameterTablesStyle}>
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
