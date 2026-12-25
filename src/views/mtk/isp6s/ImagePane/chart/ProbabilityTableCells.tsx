import type { FieldEntry } from "@/types/cpp_parser";
import type { NsProbabilityCurve, NsProbabilityCurveFieldId } from "@/features/mtk/isp6s/ae/model";
import { isFiniteNsProbabilityCurve, locateLinearInterpolationIndexes } from "@/features/mtk/isp6s/ae/targetCalculations";
import type { SourceEditorBinding } from "@/views/mtk/isp6s/ImagePane/contracts";
import { EditableNumberTableCell } from "@/views/mtk/isp6s/ImagePane/chartNumberCell";
import { sourceJumpDetails, formatInputNumber } from "@/views/mtk/isp6s/ImagePane/chartSourceFields";
import {
  nsNorTParamTableBorder,
  nsNorTGroupedValueCellFrameStyle,
  nsNorTParamValueCellFrameStyle,
  nsNorTParamValueCellInputStyle,
} from "./styles";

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
  onSourceJump?: SourceEditorBinding["onSourceJump"];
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
