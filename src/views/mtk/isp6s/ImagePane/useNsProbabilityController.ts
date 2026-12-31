import { useEffect, useMemo, useRef, useState } from "react";
import type { SourceEditorBinding } from "./contracts";
import type { NsProbabilityCurveSource, NsProbabilityCurveCellTarget } from "./nsProbabilitySource";
import { getNsProbabilityTargetField, previewNsProbabilitySourceTarget, updateNsProbabilitySourceField, nsProbabilityPatch } from "./nsProbabilitySource";
import { isSourceNumberText } from "./chartSourceFields";
import { parseFiniteNumber } from "@/features/mtk/isp6s/ae/targetCalculations";
import { projectNsProbability } from "@/features/mtk/isp6s/ae/nsProbabilityProjection";

export type NsProbabilityEditor = Pick<SourceEditorBinding, "sessionId" | "revision" | "text" | "onPatch" | "resolveFilePath">;
export interface NsProbabilityCardProps {
  probValue: string | null;
  bvProbValue: string | null;
  cdfProbValue: string | null;
  bvValue: string | null;
  cdfValue: string | null;
  source: NsProbabilityCurveSource | null;
  sourceEditor?: NsProbabilityEditor | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: SourceEditorBinding["onSourceJump"];
  onComputedChange?: (value: number) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Existing cross-card dirty comparison; not a second draft authority. */
  hasUnsavedChanges: (source: NsProbabilityCurveSource | null, draft: string | null | undefined, saved: string | null | undefined) => boolean;
}

export function useNsProbabilityController({ source, sourceEditor, sourceDraftText, sourceSavedText,
  bvValue, cdfValue, probValue, bvProbValue, cdfProbValue, onComputedChange, initialExpanded, onExpandedChange, hasUnsavedChanges }: NsProbabilityCardProps) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const cellPreviewRef = useRef<{ target: NsProbabilityCurveCellTarget; value: string } | null>(null);
  useEffect(() => {
    if (!source) cellPreviewRef.current = null;
    const preview = cellPreviewRef.current;
    setEditableSource(source && preview ? previewNsProbabilitySourceTarget(source, preview.target, preview.value) : source);
  }, [source]);
  useEffect(() => { setExpanded(initialExpanded ?? true); }, [initialExpanded]);
  const bv = parseFiniteNumber(bvValue), cdf = parseFiniteNumber(cdfValue);
  const sourceProb = parseFiniteNumber(probValue), sourceBvProb = parseFiniteNumber(bvProbValue), sourceCdfProb = parseFiniteNumber(cdfProbValue);
  const { bvProb, cdfProb, computedProb } = projectNsProbability(editableSource, bv, cdf);
  useEffect(() => { onComputedChange?.(computedProb); }, [computedProb, onComputedChange]);
  const origin = source?.origin;
  const canEdit = Boolean(origin && sourceEditor && origin.sessionId === sourceEditor.sessionId
    && origin.revision === sourceEditor.revision && origin.text === sourceEditor.text);
  const tableDirty = useMemo(() => hasUnsavedChanges(editableSource, sourceDraftText, sourceSavedText),
    [editableSource, sourceDraftText, sourceSavedText, hasUnsavedChanges]);
  const previewCurveCell = (target: NsProbabilityCurveCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    cellPreviewRef.current = editableSource && getNsProbabilityTargetField(editableSource, target)?.value.trim() === trimmed
      ? null : { target, value: trimmed };
    setEditableSource(current => current ? previewNsProbabilitySourceTarget(current, target, trimmed) : current);
  };
  const updateCurveCell = (target: NsProbabilityCurveCellTarget, nextValue: string): boolean => {
    if (!canEdit || !editableSource || !sourceEditor) return false;
    const trimmed = nextValue.trim();
    const field = getNsProbabilityTargetField(editableSource, target);
    if (!field) return false;
    const transaction = nsProbabilityPatch(editableSource, [{ target, value: trimmed }]);
    if (!transaction || sourceEditor.onPatch(transaction) !== true) return false;
    cellPreviewRef.current = null;
    setEditableSource(current => current ? updateNsProbabilitySourceField(current, field, trimmed) : current);
    return true;
  };
  const toggleExpanded = () => setExpanded(current => {
    const next = !current;
    onExpandedChange?.(next);
    return next;
  });
  return { expanded, toggleExpanded, editableSource, bv, cdf, sourceProb, sourceBvProb, sourceCdfProb,
    bvProb, cdfProb, computedProb, canEdit, tableDirty, previewCurveCell, updateCurveCell };
}
