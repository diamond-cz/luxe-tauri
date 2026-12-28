import { bindPublishedProjectionWrite, captureSourceProjection, type PublishedSourceProjection, type ProjectionSource, type ProjectionWriteState } from "./sourceProjection";
import { useSourceInputBuffer } from "@/hooks/useSourceInputBuffer";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Code24Regular, DataHistogram24Regular, Save24Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";

import { parseCppFile, type CardSourceSpec } from "@/ipc/cppParser";
import { loadImageTomlFieldsBatchShared, type ImageEntry } from "@/ipc/imageScan";
import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import type { FieldEntry, ParseResult, StructNode } from "@/types/cpp_parser";
import type { Isp7sChartSourceJumpDetails } from "./contracts";
import { calculateLceTarget, type LceTargetCalculation } from "./toneLceTarget";
import { ToneLceCharts } from "./ToneLceCharts";
import { ToneLceChartHeader } from "./ToneLceChartHeader";
import { DerivedTargetFormula } from "./DerivedTargetFormula";
import { tabButtonStyle, tabStripWrapStyle } from "./chartMapTabStyles";

const NO_TONE_PROJECTION = {};
const TONE_TABS = ["LTM", "LCE", "GMA", "DCE", "CA-LTM"] as const;
type ToneTab = (typeof TONE_TABS)[number];

interface ToneGroup {
  path: string;
  label: string;
  line: number;
  fields: FieldEntry[];
}

interface Props {
  filePath: string;
  sourcePending?: boolean;
  sourceEditor?: ProjectionSource | null;
  parsed: ParseResult | null;
  caLtmParsed: ParseResult | null;
  caLtmPath: string | null;
  caLtmSourcePath: string | null;
  caLtmSourceRevision: number;
  caLtmStatus: "idle" | "parsing" | "done" | "error";
  caLtmMessage: string | null;
  tomlData: Record<string, string>;
  entries: ImageEntry[];
  imageDataRevision?: number;
  visibleHeatmapPaths?: string[] | null;
  sourceDraftText: string | null;
  sourceInitialText: string | null;
  sourceSavedText: string | null;
  onSourceDraftTextChange: (text: string) => boolean;
  onSaveSourceDraft: () => Promise<void>;
  onSelectHeatmapImages?: (paths: string[]) => void;
  onSourceJump: (label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => void;
}

type ToneLceTableId = "ratio" | "target" | "prob" | "darkStrength" | "brightStrength" | "face";
type HeatmapMode = { enabled: boolean; showCounts: boolean };
type HeatmapPoint = { path: string; position: LceImagePosition };

const TONE_HEATMAP_KEYS = ["SW_LCE_LV", "SW_LCE_CurrDR", "SW_LCE_LVIdx_L", "SW_LCE_LVIdx_H", "SW_LCE_DRIdx_L", "SW_LCE_DRIdx_H"];
const TONE_NUMBER_RE = /[-+]?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g;
const toneSourceLines = new Map<string, string[]>();

function sourceLines(text: string): string[] {
  const cached = toneSourceLines.get(text);
  if (cached) return cached;
  const lines = text.split("\n");
  if (toneSourceLines.size >= 3) toneSourceLines.delete(toneSourceLines.keys().next().value!);
  toneSourceLines.set(text, lines);
  return lines;
}

interface AxisBracket {
  low: number;
  high: number;
  weight: number;
}

interface LceImagePosition {
  lv: number;
  dr: number;
  lvLow: number;
  lvHigh: number;
  drLow: number;
  drHigh: number;
}

function imageNumber(data: Record<string, string>, key: string): number {
  const raw = data[key] ?? data[key.toLowerCase()];
  if (!raw || raw.trim() === "-") return NaN;
  const value = Number(raw);
  return Number.isFinite(value) ? value : NaN;
}

function imagePosition(data: Record<string, string>): LceImagePosition {
  return {
    lv: imageNumber(data, "SW_LCE_LV"),
    dr: imageNumber(data, "SW_LCE_CurrDR"),
    lvLow: imageNumber(data, "SW_LCE_LVIdx_L"),
    lvHigh: imageNumber(data, "SW_LCE_LVIdx_H"),
    drLow: imageNumber(data, "SW_LCE_DRIdx_L"),
    drHigh: imageNumber(data, "SW_LCE_DRIdx_H"),
  };
}

function numericTokens(line: string): RegExpMatchArray[] {
  const commentStart = line.indexOf("//");
  const code = commentStart < 0 ? line : line.slice(0, commentStart);
  return Array.from(code.matchAll(TONE_NUMBER_RE));
}

function fieldsByLine(fields: FieldEntry[]): Map<number, FieldEntry[]> {
  const grouped = new Map<number, FieldEntry[]>();
  for (const field of fields) {
    const line = grouped.get(field.line) ?? [];
    line.push(field);
    grouped.set(field.line, line);
  }
  for (const line of grouped.values()) line.sort((a, b) => a.column_start - b.column_start || a.index - b.index);
  return grouped;
}

function fieldOrdinal(field: FieldEntry, lineFields: Map<number, FieldEntry[]>): number {
  return (lineFields.get(field.line) ?? []).findIndex((item) =>
    item.path === field.path && item.index === field.index && item.column_start === field.column_start);
}

function fieldToken(text: string | null, field: FieldEntry, lineFields: Map<number, FieldEntry[]>): string | null {
  if (!text) return null;
  const line = sourceLines(text)[field.line - 1];
  if (line === undefined) return null;
  return numericTokens(line)[fieldOrdinal(field, lineFields)]?.[0] ?? null;
}

function lastLineComment(text: string | null, field: FieldEntry | undefined): string | undefined {
  if (!text || !field) return undefined;
  const line = sourceLines(text)[field.line - 1];
  const comment = line?.match(/\/\/\s*([^/\r\n]*)\s*$/)?.[1]?.trim();
  return comment || undefined;
}

function replaceFieldToken(text: string, field: FieldEntry, lineFields: Map<number, FieldEntry[]>, value: string): string | null {
  const lines = [...sourceLines(text)];
  const line = lines[field.line - 1];
  if (line === undefined) return null;
  const token = numericTokens(line)[fieldOrdinal(field, lineFields)];
  if (token?.index === undefined) return null;
  lines[field.line - 1] = line.slice(0, token.index) + value + line.slice(token.index + token[0].length);
  return lines.join("\n");
}

function tableDirty(rows: FieldEntry[][], draft: string | null, saved: string | null, lineFields: Map<number, FieldEntry[]>): boolean {
  if (!draft || !saved) return false;
  return rows.some((fields) => fields.some((field) => fieldToken(draft, field, lineFields) !== fieldToken(saved, field, lineFields)));
}

function fieldChangeColor(field: FieldEntry, current: string, initial: string | null, lineFields: Map<number, FieldEntry[]>): string | undefined {
  const baselineToken = fieldToken(initial, field, lineFields);
  if (baselineToken === null) return undefined;
  const baseline = Number(baselineToken);
  const value = Number(current);
  if (!Number.isFinite(baseline) || !Number.isFinite(value)) return undefined;
  return value > baseline ? "var(--colorPaletteRedForeground1)" : value < baseline ? "var(--colorPaletteBlueForeground2)" : undefined;
}

function axisBracket(value: number, points: number[]): AxisBracket | null {
  if (!Number.isFinite(value)) return null;
  const valid = points.map((point, index) => ({ point, index }))
    .filter(({ point }) => Number.isFinite(point))
    .sort((a, b) => a.point - b.point);
  if (valid.length === 0) return null;
  if (value <= valid[0].point) return { low: valid[0].index, high: valid[0].index, weight: 0 };
  for (let index = 1; index < valid.length; index += 1) {
    const left = valid[index - 1];
    const right = valid[index];
    if (value <= right.point) {
      if (value === right.point) return { low: right.index, high: right.index, weight: 0 };
      if (right.point === left.point) return { low: left.index, high: left.index, weight: 0 };
      return { low: left.index, high: right.index, weight: (value - left.point) / (right.point - left.point) };
    }
  }
  const last = valid[valid.length - 1].index;
  return { low: last, high: last, weight: 0 };
}

function indexedBracket(value: number, low: number, high: number, count: number): AxisBracket | null {
  if (!Number.isFinite(value) || count === 0) return null;
  if (Number.isInteger(low) && Number.isInteger(high) && low >= 0 && low <= high && high < count) {
    return { low, high, weight: low === high ? 0 : Math.max(0, Math.min(1, (value - low) / (high - low))) };
  }
  return axisBracket(value, Array.from({ length: count }, (_, index) => index));
}

function interpolateFields(fields: FieldEntry[], bracket: AxisBracket | null): number {
  if (!bracket) return NaN;
  const left = Number(fields[bracket.low]?.value);
  if (!Number.isFinite(left)) return NaN;
  if (bracket.low === bracket.high) return left;
  const right = Number(fields[bracket.high]?.value);
  return Number.isFinite(right) ? left + (right - left) * bracket.weight : NaN;
}

function interpolateMatrix(rows: FieldEntry[][], row: AxisBracket | null, column: AxisBracket | null): number {
  if (!row || !column) return NaN;
  const low = interpolateFields(rows[row.low] ?? [], column);
  if (row.low === row.high) return low;
  const high = interpolateFields(rows[row.high] ?? [], column);
  return Number.isFinite(low) && Number.isFinite(high) ? low + (high - low) * row.weight : NaN;
}

function formatInterpolation(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(2))) : "-";
}

function isToneNumberText(value: string): boolean {
  return /^[-+]?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(value.trim())
    && Number.isFinite(Number(value));
}

function bracketHits(bracket: AxisBracket | null, index: number): boolean {
  return bracket !== null && (index === bracket.low || index === bracket.high);
}

function toneHeatmapHits(tableId: ToneLceTableId, points: HeatmapPoint[], tables: ToneLceTables, rowCount: number, columnCount: number): string[][][] {
  const hits = Array.from({ length: rowCount }, () => Array.from({ length: columnCount }, () => [] as string[]));
  for (const point of points) {
    const position = point.position;
    const lv = tableId === "ratio"
      ? axisBracket(position.lv, tables.ratio[0].map((field) => Number(field.value)))
      : indexedBracket(position.lv / 10, position.lvLow, position.lvHigh, columnCount);
    if (!lv) continue;
    const dr = tableId === "ratio" || tableId === "target" || tableId === "prob" || tableId === "face" ? null
      : indexedBracket(position.dr / 100, position.drLow, position.drHigh, rowCount);
    if (tableId === "darkStrength" || tableId === "brightStrength") {
      if (!dr) continue;
    }
    const rowIndexes = dr ? [...new Set([dr.low, dr.high])] : Array.from({ length: rowCount }, (_, index) => index);
    for (const row of rowIndexes) {
      for (const column of new Set([lv.low, lv.high])) hits[row][column]?.push(point.path);
    }
  }
  return hits;
}

function heatCellStyle(count: number, maximum: number): React.CSSProperties {
  const intensity = maximum > 0 ? Math.log1p(count) / Math.log1p(maximum) : 0;
  return { background: count > 0
    ? `color-mix(in srgb, var(--face-heat-high) ${Math.round(20 + intensity * 60)}%, var(--face-heat-low))`
    : "var(--colorNeutralBackground2)",
    color: count > 0 ? "var(--face-heat-fg)" : "var(--colorNeutralForeground3)" };
}

function toneTabForComment(comment: string): ToneTab | null {
  const normalized = comment.toUpperCase();
  if (/(?:^|[^A-Z0-9])CA[\s_-]*LTM(?:$|[^A-Z0-9])/.test(normalized)) return "CA-LTM";
  for (const tab of TONE_TABS) {
    if (tab === "CA-LTM") continue;
    if (new RegExp(`(?:^|[^A-Z0-9])${tab}(?:$|[^A-Z0-9])`).test(normalized)) return tab;
  }
  return null;
}

function fieldsUnder(node: StructNode): FieldEntry[] {
  return [...node.values, ...node.children.flatMap(fieldsUnder)];
}

function fieldsAtPath(result: ParseResult, path: string): FieldEntry[] {
  return result.fields
    .filter((field) => field.path === path || field.path.startsWith(`${path}.`) || field.path.startsWith(`${path}[`))
    .sort((a, b) => a.line - b.line || a.column_start - b.column_start || a.index - b.index);
}

const LCE_RATIO_PATHS = [
  "[0][0][0][0][0]", "[0][0][0][0][1]", "[0][0][0][0][2]",
] as const;
const LCE_TARGET_PATHS = [
  "[0][0][0][0][3]", "[0][0][0][0][4]", "[0][0][0][0][5]",
] as const;
const LCE_PROB_PATHS = Array.from({ length: 4 }, (_, index) => `[0][0][0][3][${index}]`);
const LCE_FACE_PATHS = Array.from({ length: 16 }, (_, index) => `[0][0][0][4][${index}]`);
const LCE_FACE_L0_COLUMNS = 19;
const LCE_FACE_L0_GROUP_COLUMNS = 9;
const LCE_FACE_L0_LVS = Array.from({ length: LCE_FACE_L0_GROUP_COLUMNS }, (_, index) => index * 2);
const LCE_DARK_STRENGTH_PATHS = Array.from({ length: 11 }, (_, index) => `[0][0][0][2][0][${index}]`);
const LCE_BRIGHT_STRENGTH_PATHS = Array.from({ length: 11 }, (_, index) => `[0][0][0][2][1][${index}]`);

function buildToneGroups(result: ParseResult): Record<ToneTab, ToneGroup[]> {
  const groups: Record<ToneTab, ToneGroup[]> = {
    LTM: [], LCE: [], GMA: [], DCE: [], "CA-LTM": [],
  };
  const assigned = new Set<string>();
  const visit = (node: StructNode) => {
    node.children.forEach(visit);
    const tab = toneTabForComment(node.section_comment);
    if (tab && node.path !== "[root]") {
      const fields = fieldsUnder(node)
        .filter((field) => !assigned.has(field.path)
          && (!toneTabForComment(field.comment) || toneTabForComment(field.comment) === tab))
        .sort((a, b) => a.line - b.line || a.index - b.index);
      if (fields.length > 0) {
        groups[tab].push({
          path: node.path,
          label: node.section_comment || node.path,
          line: node.line_start,
          fields,
        });
        fields.forEach((field) => assigned.add(field.path));
      }
    }
  };
  visit(result.tree);

  for (const field of result.fields) {
    if (assigned.has(field.path)) continue;
    const tab = toneTabForComment(field.comment);
    if (!tab) continue;
    const parentPath = field.path.replace(/\.\d+$/, "");
    let group = groups[tab].find((item) => item.path === parentPath);
    if (!group) {
      group = { path: parentPath, label: field.comment, line: field.line, fields: [] };
      groups[tab].push(group);
    }
    group.fields.push(field);
  }
  for (const tab of TONE_TABS) {
    groups[tab].sort((a, b) => a.line - b.line);
    groups[tab].forEach((group) => group.fields.sort((a, b) => a.line - b.line || a.index - b.index));
  }
  return groups;
}

function buildCaLtmGroups(result: ParseResult): ToneGroup[] {
  const nodes = result.tree.children;
  const groups = nodes.map((node) => ({
    path: node.path,
    label: node.section_comment || node.path,
    line: node.line_start,
    fields: fieldsUnder(node).sort((a, b) => a.line - b.line || a.index - b.index),
  })).filter((group) => group.fields.length > 0);
  const rootFields = result.tree.values;
  if (rootFields.length > 0) groups.unshift({
    path: result.tree.path,
    label: result.var_name || "CA-LTM",
    line: result.tree.line_start,
    fields: [...rootFields].sort((a, b) => a.line - b.line || a.index - b.index),
  });
  if (groups.length === 0 && result.fields.length > 0) groups.push({
    path: result.tree.path,
    label: result.var_name || "CA-LTM",
    line: result.fields[0].line,
    fields: result.fields,
  });
  return groups;
}

export function ToneChartMapMode({
  filePath, sourcePending = false, sourceEditor, parsed, caLtmParsed, caLtmPath, caLtmSourcePath, caLtmSourceRevision, caLtmStatus, caLtmMessage,
  tomlData, entries, imageDataRevision = 0, visibleHeatmapPaths, sourceDraftText, sourceInitialText, sourceSavedText,
  onSourceDraftTextChange: onCurrentSourceDraftTextChange, onSaveSourceDraft, onSelectHeatmapImages, onSourceJump,
}: Props) {
  const [result, setResult] = useState(parsed);
  const [publishedProjection, setPublishedProjection] = useState<PublishedSourceProjection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const savedTab = useIsp7sVisualStore((state) => state.visual.tone_chart_map_tab);
  const tab: ToneTab = TONE_TABS.find((item) => item === savedTab) ?? "LTM";
  const savedHeatmapModes = useIsp7sVisualStore((state) => state.visual.chart_face_heatmap_modes);
  const patchVisual = useIsp7sVisualStore((state) => state.patch);
  const setTab = (next: ToneTab) => { void runSourceNavigation(() => patchVisual({ tone_chart_map_tab: next })); };
  const heatmapModes = Object.fromEntries(
    (["ratio", "target", "prob", "darkStrength", "brightStrength", "face"] as const).map((id) => {
      const saved = savedHeatmapModes?.[`ToneMap_${id}`];
      return [id, { enabled: saved?.enabled ?? false, showCounts: saved?.show_hit_counts ?? true }];
    }),
  ) as Record<ToneLceTableId, HeatmapMode>;
  const [heatmapData, setHeatmapData] = useState<{ entries: ImageEntry[]; revision: number; points: HeatmapPoint[]; failed: boolean } | null>(null);
  const [heatmapRetry, setHeatmapRetry] = useState(0);
  const sourceDraftRef = useRef(sourceDraftText);
  sourceDraftRef.current = sourceDraftText;
  const sourceWriteStateRef = useRef<ProjectionWriteState>({ published: publishedProjection, source: sourceEditor,
    readPath: filePath, scope: "Tone", context: parsed ?? NO_TONE_PROJECTION, pending: sourcePending });
  sourceWriteStateRef.current = { published: publishedProjection, source: sourceEditor,
    readPath: filePath, scope: "Tone", context: parsed ?? NO_TONE_PROJECTION, pending: sourcePending };
  useEffect(() => () => {
    sourceWriteStateRef.current = { ...sourceWriteStateRef.current, published: null, pending: true };
  }, []);
  const onSourceDraftTextChange = useMemo(() => bindPublishedProjectionWrite(publishedProjection,
    () => sourceWriteStateRef.current, onCurrentSourceDraftTextChange), [publishedProjection, onCurrentSourceDraftTextChange]);

  const heatmapRequested = Object.values(heatmapModes).some((mode) => mode.enabled);
  useEffect(() => {
    if (!heatmapRequested || entries.length === 0) return;
    let cancelled = false;
    loadImageTomlFieldsBatchShared(entries.map((entry) => entry.toml_path), TONE_HEATMAP_KEYS, { entries, revision: imageDataRevision })
      .then((rows) => {
        if (!cancelled) setHeatmapData({ entries, revision: imageDataRevision, points: entries.map((entry) => ({
          path: entry.toml_path, position: imagePosition(rows[entry.toml_path] ?? {}),
        })), failed: false });
      })
      .catch(() => { if (!cancelled) setHeatmapData({ entries, revision: imageDataRevision, points: [], failed: true }); });
    return () => { cancelled = true; };
  }, [entries, imageDataRevision, heatmapRequested, heatmapRetry]);
  const currentHeatmap = heatmapData?.entries === entries && heatmapData.revision === imageDataRevision ? heatmapData : null;
  const visibleHeatmapPathSet = useMemo(() => visibleHeatmapPaths == null ? null : new Set(visibleHeatmapPaths), [visibleHeatmapPaths]);
  const visibleHeatmapPoints = useMemo(() => visibleHeatmapPathSet && currentHeatmap
    ? currentHeatmap.points.filter((point) => visibleHeatmapPathSet.has(point.path)) : currentHeatmap?.points ?? [],
  [currentHeatmap, visibleHeatmapPathSet]);
  const setHeatmapMode = (tableId: ToneLceTableId, patch: Partial<HeatmapMode>) => {
    const next = { ...heatmapModes[tableId], ...patch };
    patchVisual({ chart_face_heatmap_modes: {
      ...savedHeatmapModes,
      [`ToneMap_${tableId}`]: { enabled: next.enabled, show_hit_counts: next.showCounts },
    } });
  };
  const requestHeatmap = () => {
    if (currentHeatmap?.failed) {
      setHeatmapData(null);
      setHeatmapRetry((current) => current + 1);
    }
  };

  useEffect(() => {
    // Keep the mounted same-session display; a pending revision has no usable
    // parser handle. Do not restore imported data or read the disk in its place.
    if (sourcePending) return;
    setPublishedProjection(null);
    let cancelled = false;
    if (!filePath || !parsed) {
      setResult(parsed);
      setError(null);
      return;
    }
    parseCppFile(filePath).then((next) => {
      if (!cancelled) {
        setResult(next);
        setPublishedProjection(captureSourceProjection(sourceEditor, filePath, "Tone", parsed));
        setError(null);
      }
    }).catch((reason) => {
      if (!cancelled) { setPublishedProjection(null); setError(reason instanceof Error ? reason.message : String(reason)); }
    });
    return () => { cancelled = true; };
  }, [filePath, sourcePending, parsed, sourceEditor?.sessionId, sourceEditor?.revision, sourceEditor?.text]);

  const groups = useMemo(() => result ? buildToneGroups(result) : {
    LTM: [], LCE: [], GMA: [], DCE: [], "CA-LTM": [],
  }, [result]);
  const [caLtmDraftResult, setCaLtmDraftResult] = useState<{
    path: string; revision: number; result: ParseResult;
  } | null>(null);
  useEffect(() => {
    if (tab !== "CA-LTM" || !caLtmSourcePath || !caLtmParsed
      || (caLtmSourcePath === caLtmPath && caLtmSourceRevision === 0)) {
      setCaLtmDraftResult(null);
      return;
    }
    let cancelled = false;
    parseCppFile(caLtmSourcePath).then((next) => {
      if (!cancelled) setCaLtmDraftResult({ path: caLtmSourcePath, revision: caLtmSourceRevision, result: next });
    }).catch((reason) => {
      if (!cancelled) console.warn("parse CA-LTM draft failed", reason);
    });
    return () => { cancelled = true; };
  }, [tab, caLtmSourcePath, caLtmSourceRevision, caLtmPath, caLtmParsed]);
  const currentCaLtmResult = caLtmDraftResult?.path === caLtmSourcePath
    && caLtmDraftResult.revision === caLtmSourceRevision ? caLtmDraftResult.result : caLtmParsed;
  const displayedCaLtmGroups = useMemo(() => currentCaLtmResult ? buildCaLtmGroups(currentCaLtmResult) : [], [currentCaLtmResult]);
  const currentGroups = tab === "CA-LTM" ? displayedCaLtmGroups : groups[tab];
  const lceTables = useMemo(() => ({
    ratio: LCE_RATIO_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
    target: LCE_TARGET_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
    prob: LCE_PROB_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
    face: LCE_FACE_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
    darkStrength: LCE_DARK_STRENGTH_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
    brightStrength: LCE_BRIGHT_STRENGTH_PATHS.map((path) => result ? fieldsAtPath(result, path) : []),
  }), [result]);
  const currentPosition = imagePosition(tomlData);
  const lineFields = useMemo(() => fieldsByLine(result?.fields ?? []), [result]);
  const displayedTables = useMemo<ToneLceTables>(() => {
    const overlay = (rows: FieldEntry[][]) => rows.map((fields) => fields.map((field) => {
      const value = fieldToken(sourceDraftText, field, lineFields);
      return value === null ? field : { ...field, value };
    }));
    return {
      ratio: overlay(lceTables.ratio), target: overlay(lceTables.target),
      prob: overlay(lceTables.prob), face: overlay(lceTables.face),
      darkStrength: overlay(lceTables.darkStrength), brightStrength: overlay(lceTables.brightStrength),
    };
  }, [lceTables, lineFields, sourceDraftText]);
  const commitCell = (field: FieldEntry, value: string): boolean => {
    const trimmed = value.trim();
    if (!isToneNumberText(trimmed)) return false;
    const current = sourceDraftRef.current;
    if (!current) return false;
    const next = replaceFieldToken(current, field, lineFields, trimmed);
    if (next === null) return false;
    // Even a no-op ACK must own the currently published field projection.
    if (onSourceDraftTextChange(next) !== true) return false;
    if (next !== current) sourceDraftRef.current = next;
    return true;
  };
  const jumpToCell = (tableId: ToneLceTableId, field: FieldEntry, value: string) => {
    onSourceJump(`Tone.LCE.${tableId}.${field.path}`, {
      paths: [field.path], jump_to: "first", highlight: "ranges",
    }, { selection: { line: field.line, value, ordinal: fieldOrdinal(field, lineFields) } });
  };
  const tableProps = {
    tomlData, lineFields, sourceDraftText, sourceInitialText, sourceSavedText, onSaveSourceDraft, onCommit: commitCell,
    onCellJump: jumpToCell, heatmapModes, setHeatmapMode, requestHeatmap,
    heatmapPoints: visibleHeatmapPoints, heatmapLoading: heatmapRequested && entries.length > 0 && !currentHeatmap,
    heatmapFailed: currentHeatmap?.failed ?? false, onSelectHeatmapImages, tables: displayedTables,
  };
  const jump = (label: string, firstLine: number, lastLine: number, field?: FieldEntry) => onSourceJump(label, {
    line_ranges: [[firstLine, lastLine]], jump_to: "first", highlight: "ranges",
  }, field ? { selection: {
    line: field.line,
    value: field.value,
    ordinal: ((tab === "CA-LTM" ? currentCaLtmResult?.fields : result?.fields) ?? [])
      .filter((item) => item.line === field.line)
      .sort((left, right) => left.column_start - right.column_start || left.index - right.index)
      .findIndex((item) => item.path === field.path && item.index === field.index),
    columnStart: field.column_start,
    columnEnd: field.column_end,
  } } : undefined);

  return (
    <div className="flex h-full w-full min-w-0 flex-col" style={{ background: "var(--colorNeutralBackground1)" }}>
      <div className="isp7s-chart-map-tab-strip h-8 shrink-0 overflow-x-auto overflow-y-hidden px-3"
           style={tabStripWrapStyle} role="tablist">
        <div className="flex h-full min-w-max items-center gap-0.5">
          {TONE_TABS.map((item) => (
            <button key={item} type="button" role="tab" aria-selected={tab === item}
                    onClick={() => setTab(item)}
                    style={tabButtonStyle(tab === item)}>{item}</button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3" role="tabpanel" data-isp7s-chart-scroll="true">
        {tab !== "CA-LTM" && error && <div className="mb-2 text-xs" style={{ color: "var(--colorPaletteRedForeground1)" }}>{error}</div>}
        {tab === "CA-LTM" && caLtmStatus === "error" && caLtmMessage && (
          <div className="mb-2 text-xs" style={{ color: "var(--colorPaletteRedForeground1)" }}>{caLtmMessage}</div>
        )}
        {tab === "LCE" && result ? (
          <div className="flex flex-col gap-3">
            <ToneLceCharts tomlData={tomlData} />
            <ToneLceTargetCard position={currentPosition} {...tableProps} onSourceJump={onSourceJump} />
            <ToneLceStrengthCard position={currentPosition} {...tableProps} onSourceJump={onSourceJump} />
            <ToneLceFaceCard position={currentPosition} {...tableProps} onSourceJump={onSourceJump} />
          </div>
        ) : currentGroups.length === 0 && (
          <div className="py-8 text-center text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
            {tab === "CA-LTM"
              ? caLtmStatus === "parsing" ? "正在解析 CA-LTM.cpp..."
                : !caLtmPath ? "请在上方导入 CA-LTM.cpp 参数文件"
                  : caLtmStatus === "error" ? "CA-LTM.cpp 解析失败"
                    : "CA-LTM.cpp 中未找到可显示的参数"
              : !result ? "请在上方导入 Tone.cpp 参数文件"
                : `Tone.cpp 中未找到带 ${tab} 注释的参数段`}
          </div>
        )}
        {tab !== "LCE" && <div className="flex flex-col gap-3">
          {currentGroups.map((group) => (
            <section key={`${tab}:${group.path}:${group.line}`} className="min-w-0 overflow-hidden rounded-t-md border"
                     style={{ borderColor: "var(--colorNeutralStroke2)" }}>
              <div className="flex min-h-8 items-center gap-2 border-b px-3 py-1"
                   style={{ borderColor: "var(--colorNeutralStroke2)", background: "var(--colorNeutralBackground2)" }}>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold" title={group.label}>{group.label}</span>
                <button type="button" title="跳转源码" aria-label="跳转源码"
                        onClick={() => jump(group.label, group.fields[0].line, group.fields[group.fields.length - 1].line)}
                        style={{ color: "var(--colorBrandForeground1)" }}><Code24Regular className="h-4 w-4" /></button>
              </div>
              <div className="border-b px-3 py-1 font-mono text-[11px]"
                   style={{ borderColor: "var(--colorNeutralStroke2)", color: "var(--colorNeutralForeground3)" }}>
                L{group.line} · {group.fields.length} 个值
              </div>
              <ToneGroupRows group={group} onJump={(field) => jump(field.comment || field.path, field.line, field.line, field)} />
            </section>
          ))}
        </div>}
      </div>
    </div>
  );
}

interface ToneLceTables {
  ratio: FieldEntry[][];
  target: FieldEntry[][];
  prob: FieldEntry[][];
  face: FieldEntry[][];
  darkStrength: FieldEntry[][];
  brightStrength: FieldEntry[][];
}

interface ToneTableProps {
  tables: ToneLceTables;
  tomlData: Record<string, string>;
  lineFields: Map<number, FieldEntry[]>;
  sourceDraftText: string | null;
  sourceInitialText: string | null;
  sourceSavedText: string | null;
  onSaveSourceDraft: () => Promise<void>;
  onCommit: (field: FieldEntry, value: string) => boolean;
  onPreview?: (field: FieldEntry, value: string | null) => void;
  onCellJump: (tableId: ToneLceTableId, field: FieldEntry, value: string) => void;
  onSourceJump: Props["onSourceJump"];
  heatmapModes: Record<ToneLceTableId, HeatmapMode>;
  setHeatmapMode: (tableId: ToneLceTableId, patch: Partial<HeatmapMode>) => void;
  requestHeatmap: () => void;
  heatmapPoints: HeatmapPoint[];
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onSelectHeatmapImages?: (paths: string[]) => void;
}

const lceFrameColor = "color-mix(in srgb, var(--normal-sheet-line) 56%, var(--colorNeutralStroke2))";
const lceGridColor = "color-mix(in srgb, var(--normal-sheet-line) 42%, var(--colorNeutralStroke2))";
const lceCardStyle: React.CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "8px 8px 0 0",
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 2px color-mix(in srgb, var(--colorNeutralForeground1) 6%, transparent)",
};
const lceHeaderStyle: React.CSSProperties = {
  borderColor: "var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 18%, var(--colorNeutralBackground2))",
};
const lceAxisHeaderStyle: React.CSSProperties = {
  borderColor: lceFrameColor,
  background: "var(--hs-weight-bv-bg)",
  color: "var(--normal-sheet-palegreen-fg)",
};
const lceRowHeaderStyle: React.CSSProperties = {
  borderColor: lceFrameColor,
  background: "var(--hs-weight-bv-bg)",
  color: "var(--normal-sheet-palegreen-fg)",
};

function ToneLceTableHeader({ tableId, title, result, rows, controls }: {
  tableId: ToneLceTableId;
  title: string;
  result: string;
  rows: FieldEntry[][];
  controls: ToneTableProps;
}) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const dirty = tableDirty(rows, controls.sourceDraftText, controls.sourceSavedText, controls.lineFields);
  const mode = controls.heatmapModes[tableId];
  return <div className="flex min-h-9 items-center justify-between gap-2 border-b px-2" style={lceHeaderStyle}>
    <div className="flex min-w-0 items-baseline gap-2 text-xs font-bold">
      <span className="shrink-0">{title}</span>
      <strong className="min-w-0 truncate font-mono" style={{ color: "var(--colorBrandForeground1)" }} title={result}>{result}</strong>
    </div>
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" className="relative flex h-7 w-7 items-center justify-center" disabled={!dirty || saving} title={saveError ?? (dirty ? "保存表格修改" : "表格未修改")}
        data-source-input-barrier
        aria-label="保存表格修改" style={{ opacity: dirty ? 1 : 0.45, color: "var(--colorBrandForeground1)" }}
        onClick={() => { setSaving(true); setSaveError(null); void controls.onSaveSourceDraft().catch((reason) => setSaveError(String(reason))).finally(() => setSaving(false)); }}>
        <Save24Regular className="h-4 w-4" />{dirty && <span className="absolute -right-0.5 -top-1 text-sm" style={{ color: "var(--colorPaletteRedForeground1)" }}>*</span>}
      </button>
      <button type="button" className="flex h-7 w-7 items-center justify-center" title={mode.enabled ? "左键关闭热力图，右键切换命中数/参数值" : "显示图片命中热力图"}
        aria-label={`${title} 热力图`} aria-pressed={mode.enabled}
        style={{ color: "var(--colorBrandForeground1)", background: mode.enabled ? "var(--colorBrandBackground2)" : undefined }}
        onClick={() => { if (!mode.enabled) controls.requestHeatmap(); controls.setHeatmapMode(tableId, { enabled: !mode.enabled }); }}
        onContextMenu={(event) => { if (!mode.enabled) return; event.preventDefault(); controls.setHeatmapMode(tableId, { showCounts: !mode.showCounts }); }}>
        <DataHistogram24Regular className="h-4 w-4" />
      </button>
      <button type="button" className="flex h-7 w-7 items-center justify-center" disabled={rows.every((row) => row.length === 0)}
        title={`跳转 ${title} 源码`} aria-label={`跳转 ${title} 源码`} style={{ color: "var(--colorBrandForeground1)" }}
        onClick={() => {
          const fields = rows.flat();
          controls.onSourceJump(`Tone.LCE.${tableId}`, {
            line_ranges: [[Math.min(...fields.map((field) => field.line)), Math.max(...fields.map((field) => field.line))]],
            jump_to: "first", highlight: "ranges",
          });
        }}>
        <Code24Regular className="h-4 w-4" />
      </button>
    </div>
  </div>;
}

function ToneCorner({ top, bottom }: { top: string; bottom: string }) {
  return <div className="relative min-w-0 border-b border-r text-[10px] font-black" style={{ height: "100%", ...lceRowHeaderStyle }}>
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      <line x1="0" y1="0" x2="100" y2="100" stroke="var(--colorNeutralStroke1)" vectorEffect="non-scaling-stroke" />
    </svg>
    <span className="absolute right-2 top-1">{top}</span><span className="absolute bottom-1 left-2">{bottom}</span>
  </div>;
}

function ToneNumberCell({ field, fallback, active, heat, hitCount, showCount, onHitImages, tableId, controls }: {
  field?: FieldEntry;
  fallback?: string;
  active: boolean;
  heat?: React.CSSProperties;
  hitCount?: number;
  showCount?: boolean;
  onHitImages?: () => void;
  tableId: ToneLceTableId;
  controls: ToneTableProps;
}) {
  const value = field?.value ?? fallback ?? "-";
  const [draft, setDraft] = useState(value);
  const [, setFocused] = useState(false);
  const lastCommitted = useRef<string | null>(null);
  const discardOnBlur = useRef(false);
  const inputRef = useRef(value);
  const previousValueRef = useRef(value);
  const buffer = useSourceInputBuffer({ value: () => inputRef.current,
    projection: [value, field, tableId, controls.onCommit, controls.onCellJump, controls.onPreview, controls.sourceDraftText],
    pending: () => Boolean(field) && inputRef.current.trim() !== value,
    commit: () => commit() });
  // A new source projection may refresh untouched/accepted text, never rejected input.
  useEffect(() => {
    if (!buffer.composing() && (inputRef.current === previousValueRef.current || lastCommitted.current === inputRef.current.trim())) {
      inputRef.current = value; setDraft(value); lastCommitted.current = null;
    }
    previousValueRef.current = value;
  }, [value, field]);
  const commit = () => {
    if (buffer.composing()) return false;
    const next = inputRef.current.trim();
    if (!field || next === value) return true;
    if (lastCommitted.current === next) return true;
    if (controls.onCommit(field, next) !== true) return false;
    lastCommitted.current = next;
    return true;
  };
  const color = field ? fieldChangeColor(field, value, controls.sourceInitialText, controls.lineFields) : undefined;
  const cellStyle: React.CSSProperties = {
    minWidth: 0, minHeight: 26, borderRight: `1px solid ${lceGridColor}`, borderBottom: `1px solid ${lceGridColor}`,
    background: heat?.background ?? (active ? "color-mix(in srgb, var(--colorBrandBackground2) 24%, var(--colorNeutralBackground1))" : "var(--colorNeutralBackground1)"),
    color: heat?.color ?? color ?? (active ? "var(--colorBrandForeground1)" : "var(--normal-sheet-text)"),
    boxShadow: active && heat ? "inset 0 0 0 1px var(--colorBrandStroke1)" : undefined,
    fontWeight: active ? 700 : 400,
  };
  if (showCount) return <div className="flex items-center justify-center font-mono text-[10px]"
    style={{ ...cellStyle, cursor: onHitImages && !controls.heatmapLoading && !controls.heatmapFailed ? "pointer" : "default" }}
    onClick={(event) => {
      event.stopPropagation();
      if (!controls.heatmapLoading && !controls.heatmapFailed) onHitImages?.();
    }}
    onContextMenu={(event) => {
      event.preventDefault();
      event.stopPropagation();
      if (field) {
        controls.onCellJump(tableId, field, value);
      }
    }}>
    {controls.heatmapLoading ? "…" : controls.heatmapFailed ? "-" : hitCount ?? 0}
  </div>;
  return <div style={cellStyle}>
    <input value={draft} readOnly={!field || !controls.sourceDraftText} aria-label={`${tableId} ${field?.path ?? fallback ?? ""}`}
      inputMode="decimal" className="h-full w-full min-w-0 bg-transparent px-1 text-center font-mono text-[10px] outline-none"
      style={{ color: "inherit", cursor: field ? "text" : "default" }}
      onFocus={(event) => { buffer.activate(); setFocused(true); event.currentTarget.select(); }}
      onCompositionStart={() => buffer.compositionStart()}
      onCompositionEnd={() => buffer.compositionEnd()}
      onBlur={() => {
        setFocused(false);
        if (discardOnBlur.current) discardOnBlur.current = false;
        else void buffer.flush();
        if (field) controls.onPreview?.(field, null);
      }}
      onChange={(event) => {
        lastCommitted.current = null;
        inputRef.current = event.target.value;
        buffer.changed();
        setDraft(event.target.value);
        if (!buffer.composing() && field && controls.sourceDraftText) controls.onPreview?.(field, event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing && !buffer.composing()) {
          event.preventDefault(); void buffer.flush();
        } else if (event.key === "Escape") {
          event.preventDefault(); discardOnBlur.current = true; inputRef.current = value;
          lastCommitted.current = null; buffer.reset(); setDraft(value);
          if (field) controls.onPreview?.(field, null); event.currentTarget.blur();
        }
      }}
      onContextMenu={(event) => {
        if (!field) return; event.preventDefault();
        const currentAction = buffer.actionReceipt();
        const submitted = inputRef.current.trim();
        void buffer.flush().then((accepted) => {
          if (accepted && currentAction()) {
            controls.onPreview?.(field, null);
            if (currentAction()) controls.onCellJump(tableId, field, submitted);
          }
        });
      }} />
  </div>;
}

function ToneLceTargetCard(props: ToneTableProps & { position: LceImagePosition }) {
  const { tables, position } = props;
  const expanded = useIsp7sVisualStore((state) => !state.visual.tone_lce_formula_collapsed?.includes("target"));
  const toggleFormula = useIsp7sVisualStore((state) => state.toggleToneLceFormula);
  const formulaId = useId();
  const [preview, setPreview] = useState<{ field: FieldEntry; value: string } | null>(null);
  const previewCell = (field: FieldEntry, value: string | null) => {
    if (value === null) setPreview(null);
    else if (isToneNumberText(value)) setPreview({ field, value: value.trim() });
  };
  // Field identity invalidates the preview when the source draft/file is replaced.
  // Keep committed rows on inputs so Escape and commit comparisons use the original value.
  const previewRows = tables.target.map((row) => row.map((field) =>
    field === preview?.field ? { ...field, value: preview.value } : field));
  const ratioLabels = ["LV(Base10)", "DStrenthRatio", "BStrenthRatio"];
  const targetLabels = ["LVTarget", "MaxLceGain", "MaxFinalTarget"];
  const targetWidth = Math.max(1, ...tables.target.map((fields) => fields.length));
  const ratioBracket = axisBracket(position.lv, tables.ratio[0].map((field) => Number(field.value)));
  const targetBracket = indexedBracket(position.lv / 10, position.lvLow, position.lvHigh, targetWidth);
  // Use the same draft row and bracket as the LVTarget grid's displayed result.
  const parameterLvTarget = interpolateFields(previewRows[0] ?? [], targetBracket);
  const calculation = calculateLceTarget(props.tomlData, parameterLvTarget);
  return (
    <section style={lceCardStyle} aria-label="Tone LCE Target">
      <ToneLceChartHeader title="Target" className="min-h-9" expanded={expanded} controls={formulaId}
        onToggle={() => toggleFormula("target")} />
      <div id={formulaId} hidden={!expanded} className="border-b" data-tone-lce-target-formula="true" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
        {expanded && <ToneLceCalCard calculation={calculation} embedded />}
      </div>
      <div className="flex min-w-0 flex-col gap-2 p-2">
        <ToneLceValueGrid tableId="ratio" title="Ratio" labels={ratioLabels} rows={tables.ratio} bracket={ratioBracket} controls={props} />
        <ToneLceValueGrid tableId="target" title="LVTarget" labels={targetLabels} rows={tables.target} previewRows={previewRows}
          bracket={targetBracket} controls={{ ...props, onPreview: previewCell }} />
        <ToneLceProbCard {...props} />
      </div>
    </section>
  );
}

function ToneLceCalCard({ calculation, embedded = false }: { calculation: LceTargetCalculation; embedded?: boolean }) {
  const { t } = useTranslation();
  const { lvTarget, parameterLvTarget, lvProb, lumaTarget, lumaProb, flatProb, flatTarget, lumaFlatProb, lumaFlatTarget,
    finalTarget, parameterFinalTarget, recordedLumaFlatProb, recordedLumaFlatTarget, recordedFinalTarget } = calculation;
  const value = formatInterpolation;
  const comparison = (key: string, recorded: number, computed: number) =>
    t("tone_lce.recorded_comparison", { key, value: value(recorded), delta: value(computed - recorded) });
  const formulas = [
    "LumaFlatProb = LumaProb × FlatProb / 1000",
    "LumaFlatTarget = (FlatTarget × LumaFlatProb + LumaTarget × (1000 − LumaFlatProb)) / 1000",
    "FinalTarget = (LVTarget × LVProb + LumaFlatTarget × (1000 − LVProb)) / 1000",
  ];
  const rows = (["exif", "parameter"] as const).map((key) => {
    const target = key === "exif" ? lvTarget : parameterLvTarget;
    const result = key === "exif" ? finalTarget : parameterFinalTarget;
    return { key, values: [target, lvProb, lumaFlatTarget, result], steps: [
      { title: comparison("SW_LCE_LumaFlatProb", recordedLumaFlatProb, lumaFlatProb), formula: formulas[0],
        substitution: `(${value(lumaProb)} × ${value(flatProb)}) / 1000`, result: lumaFlatProb },
      { title: comparison("SW_LCE_LumaFlatTarget", recordedLumaFlatTarget, lumaFlatTarget), formula: formulas[1],
        substitution: `(${value(flatTarget)} × ${value(lumaFlatProb)} + ${value(lumaTarget)} × (1000 − ${value(lumaFlatProb)})) / 1000`, result: lumaFlatTarget },
      { title: comparison("SW_LCE_FinalTarget", recordedFinalTarget, result), formula: formulas[2],
        substitution: `(${value(target)} × ${value(lvProb)} + ${value(lumaFlatTarget)} × (1000 − ${value(lvProb)})) / 1000`, result },
    ] };
  });
  const sources = [
    { name: "LVTarget", exif: { value: lvTarget, source: "EXIF · SW_LCE_LVTarget" },
      parameter: { value: parameterLvTarget, source: `Tone.cpp · LVTarget.LVTarget [0][0][0][0][3] · ${t("face_fdsz_parameter")}` } },
    ...([
      ["LVProb", lvProb], ["LumaProb", lumaProb], ["FlatProb", flatProb],
      ["LumaTarget", lumaTarget], ["FlatTarget", flatTarget],
    ] as const).map(([name, input]) => ({ name,
      exif: { value: input, source: `EXIF · SW_LCE_${name}` },
      parameter: { value: input, source: `EXIF · SW_LCE_${name}` },
    })),
  ];

  return <section className="min-w-0 px-3 py-2" style={embedded ? undefined : lceCardStyle}>
    <DerivedTargetFormula title="Target" columns={["LVTarget", "LVProb", "LumaFlatTarget"]}
      rows={rows} formulas={formulas} sources={sources} formatValue={value} />
  </section>;
}

function ToneLceProbCard(props: ToneTableProps & { position: LceImagePosition }) {
  const labels = ["LVBriRatio", "LVBriLimit", "FlatLumaLoBound", "FlatLumaHiBound"];
  const width = Math.max(1, ...props.tables.prob.map((fields) => fields.length));
  const bracket = indexedBracket(props.position.lv / 10, props.position.lvLow, props.position.lvHigh, width);
  return <ToneLceValueGrid tableId="prob" title="Prob" labels={labels} rows={props.tables.prob}
    bracket={bracket} controls={props} />;
}

function ToneLceFaceCard(props: ToneTableProps & { position: LceImagePosition }) {
  const rows = props.tables.face.slice(1);
  const labels = rows.map((_, index) => `i4LCEfaceTbL${index + 1}`);
  const width = Math.max(1, ...rows.map((fields) => fields.length));
  const bracket = indexedBracket(props.position.lv / 10, props.position.lvLow, props.position.lvHigh, width);
  const rowTooltips = rows.map((fields, index) => index === 0
    ? "Dark linear blend strength (1000-based)"
    : lastLineComment(props.sourceDraftText, fields[0]));
  return <section style={lceCardStyle}>
    <ToneLceTableHeader tableId="face" title="Face_LCE" result="" rows={props.tables.face} controls={props} />
    <ToneLceFaceL0Grid fields={props.tables.face[0] ?? []} position={props.position} controls={props} />
    <ToneLceValueGrid tableId="face" title="Face_LCE" labels={labels} rows={rows}
      bracket={bracket} rowTooltips={rowTooltips} showResult={false} embedded controls={props} />
  </section>;
}

function ToneLceFaceL0Grid({ fields, position, controls }: {
  fields: FieldEntry[];
  position: LceImagePosition;
  controls: ToneTableProps;
}) {
  const mode = controls.heatmapModes.face;
  const bracket = axisBracket(position.lv / 10, LCE_FACE_L0_LVS);
  const hits = useMemo(() => {
    const columns = Array.from({ length: LCE_FACE_L0_COLUMNS }, () => [] as string[]);
    if (!mode.enabled) return columns;
    for (const point of controls.heatmapPoints) {
      const hit = axisBracket(point.position.lv / 10, LCE_FACE_L0_LVS);
      if (!hit) continue;
      for (const index of new Set([hit.low, hit.high])) {
        columns[index].push(point.path);
        columns[index + LCE_FACE_L0_GROUP_COLUMNS].push(point.path);
      }
    }
    return columns;
  }, [mode.enabled, controls.heatmapPoints]);
  const maximum = Math.max(0, ...hits.map((paths) => paths.length));
  const fieldByPath = new Map(fields.map((field) => [field.path, field]));
  const basePath = LCE_FACE_PATHS[0];
  const groups = [
    { title: "融合强度 (0-1000)：值越大，人脸对比度越高", background: "var(--normal-sheet-yellow-bg)", color: "var(--normal-sheet-yellow-fg)" },
    { title: "HighBound 限制 (85-105)：保护人脸高光", background: "var(--normal-sheet-peach-bg)", color: "var(--normal-sheet-peach-fg)" },
  ];
  return <div className="min-w-0 overflow-x-auto border-b" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
    <div style={{ display: "grid", gridTemplateColumns: `128px repeat(${LCE_FACE_L0_COLUMNS}, minmax(0, 1fr))`,
      gridTemplateRows: "minmax(36px, auto) 26px 26px", width: "100%", minWidth: 0, boxSizing: "border-box",
      border: `2px solid ${lceFrameColor}`, fontFamily: "var(--luxe-font-monospace)", fontVariantNumeric: "tabular-nums" }}>
      <div className="flex min-w-0 items-center justify-center border-b border-r px-2 text-center text-[10px] font-bold"
        style={{ ...lceRowHeaderStyle, gridColumn: 1, gridRow: "1 / span 3" }}>i4LCEfaceTbL0</div>
      {groups.map((group) => <div key={group.title} className="flex min-w-0 items-center border-b border-r px-2 text-[10px] leading-4"
        style={{ gridColumn: `span ${LCE_FACE_L0_GROUP_COLUMNS}`, borderColor: lceFrameColor,
          background: `color-mix(in srgb, ${group.background} 38%, var(--colorNeutralBackground1))`,
          color: "var(--colorNeutralForeground1)" }}>{group.title}</div>)}
      <div className="border-b" style={{ borderColor: lceFrameColor, background: "var(--colorNeutralBackground2)" }} />
      {Array.from({ length: LCE_FACE_L0_COLUMNS }, (_, index) => {
        const group = index < LCE_FACE_L0_GROUP_COLUMNS ? groups[0] : groups[1];
        const lvIndex = index % LCE_FACE_L0_GROUP_COLUMNS;
        return <div key={`h:${index}`} className="flex min-w-0 items-center justify-center border-b border-r px-1 text-[10px] font-bold"
          style={{ borderColor: lceFrameColor, background: index === 18 ? "var(--colorNeutralBackground2)" : group.background,
            color: index === 18 ? "var(--colorNeutralForeground1)" : group.color }}>
          {index === 18 ? "rsv" : `LV${LCE_FACE_L0_LVS[lvIndex]}`}
        </div>;
      })}
      {Array.from({ length: LCE_FACE_L0_COLUMNS }, (_, index) => {
        const paths = hits[index];
        return <ToneNumberCell key={index} field={fieldByPath.get(`${basePath}.${index}`)}
          active={index < 18 && bracketHits(bracket, index % LCE_FACE_L0_GROUP_COLUMNS)}
          heat={mode.enabled ? heatCellStyle(paths.length, maximum) : undefined}
          hitCount={controls.heatmapLoading ? undefined : paths.length} showCount={index < 18 && mode.enabled && mode.showCounts}
          tableId="face" controls={controls} onHitImages={() => controls.onSelectHeatmapImages?.(paths)} />;
      })}
    </div>
  </div>;
}

function ToneLceStrengthCard(props: ToneTableProps & { position: LceImagePosition }) {
  const { tables, position } = props;
  const lvCount = Math.max(19, ...tables.darkStrength.map((fields) => fields.length), ...tables.brightStrength.map((fields) => fields.length));
  const lvBracket = indexedBracket(position.lv / 10, position.lvLow, position.lvHigh, lvCount);
  const drBracket = indexedBracket(position.dr / 100, position.drLow, position.drHigh, tables.darkStrength.length);
  return (
    <section style={lceCardStyle}>
      <div className="flex min-h-9 items-center border-b px-3 text-xs font-bold" style={lceHeaderStyle}>Strength</div>
      <div className="flex min-w-0 flex-col gap-2 p-2">
        <ToneLceMatrixGrid tableId="darkStrength" title="Dark Strength" rows={tables.darkStrength} lvBracket={lvBracket} drBracket={drBracket} controls={props} />
        <ToneLceMatrixGrid tableId="brightStrength" title="Bright Strength" rows={tables.brightStrength} lvBracket={lvBracket} drBracket={drBracket} controls={props} />
      </div>
    </section>
  );
}

function ToneLceValueGrid({ tableId, title, labels, rows, previewRows, bracket, rowTooltips, showResult = true, fillHeight = false, embedded = false, formula, controls }: {
  tableId: ToneLceTableId;
  title: string;
  labels: string[];
  rows: FieldEntry[][];
  previewRows?: FieldEntry[][];
  bracket: AxisBracket | null;
  rowTooltips?: Array<string | undefined>;
  showResult?: boolean;
  fillHeight?: boolean;
  embedded?: boolean;
  formula?: ReactNode;
  controls: ToneTableProps;
}) {
  const count = Math.max(1, ...rows.map((fields) => fields.length));
  const mode = controls.heatmapModes[tableId];
  const hits = useMemo(() => mode.enabled
    ? toneHeatmapHits(tableId, controls.heatmapPoints, controls.tables, rows.length, count) : [],
    [mode.enabled, tableId, controls.heatmapPoints, controls.tables, rows.length, count]);
  const maximum = Math.max(0, ...hits.flat().map((paths) => paths.length));
  const result = showResult ? labels.slice(tableId === "ratio" ? 1 : 0)
    .map((label, index) => `${label}: ${formatInterpolation(interpolateFields((previewRows ?? rows)[index + (tableId === "ratio" ? 1 : 0)] ?? [], bracket))}`)
    .join(" | ") : "";
  return <div className={`${fillHeight ? "flex min-h-0 flex-1 flex-col " : ""}min-w-0`} data-tone-lce-table={tableId} style={embedded ? undefined : lceCardStyle}>
    {!embedded && <ToneLceTableHeader tableId={tableId} title={title} result={result} rows={rows} controls={controls} />}
    {formula && <div className="border-b" style={{ borderColor: "var(--colorNeutralStroke2)" }}>{formula}</div>}
    <div className={`${fillHeight ? "min-h-0 flex-1 " : ""}min-w-0 overflow-x-auto`}>
      <div style={{ display: "grid", gridTemplateColumns: `128px repeat(${count}, minmax(0, 1fr))`,
        gridTemplateRows: fillHeight ? `40px repeat(${labels.length}, minmax(26px, 1fr))` : "40px",
        gridAutoRows: 26, height: fillHeight ? "100%" : undefined,
        width: "100%", minWidth: 0, boxSizing: "border-box", border: `2px solid ${lceFrameColor}`,
        fontFamily: "var(--luxe-font-monospace)", fontVariantNumeric: "tabular-nums" }}>
        <ToneCorner top="LV" bottom={tableId === "ratio" ? "Ratio" : tableId === "face" ? "Face" : title} />
        {Array.from({ length: count }, (_, index) => <div key={`h:${index}`} className="flex min-w-0 items-center justify-center border-b border-r px-1 font-mono text-[10px] font-bold"
          style={{ ...lceAxisHeaderStyle,
            color: bracketHits(bracket, index) ? "var(--colorBrandForeground1)" : lceAxisHeaderStyle.color }}>
          {tableId === "ratio" ? `LV${formatInterpolation(Number(rows[0]?.[index]?.value) / 10)}` : `LV${index}`}
        </div>)}
        {labels.map((label, rowIndex) => <div key={label} style={{ display: "contents" }}>
          <div className="flex min-w-0 items-center justify-center border-b border-r px-2 text-center text-[10px] font-bold" title={rowTooltips?.[rowIndex]}
            style={lceRowHeaderStyle}>{label}</div>
          {Array.from({ length: count }, (_, columnIndex) => {
            const paths = hits[rowIndex]?.[columnIndex] ?? [];
            return <ToneNumberCell key={`${rowIndex}:${columnIndex}`} field={rows[rowIndex]?.[columnIndex]} active={bracketHits(bracket, columnIndex)}
              heat={mode.enabled ? heatCellStyle(paths.length, maximum) : undefined} hitCount={controls.heatmapLoading ? undefined : paths.length}
              showCount={mode.enabled && mode.showCounts} tableId={tableId} controls={controls}
              onHitImages={() => controls.onSelectHeatmapImages?.(paths)} />;
          })}
        </div>)}
      </div>
    </div>
  </div>;
}

function ToneLceMatrixGrid({ tableId, title, rows, lvBracket, drBracket, controls }: {
  tableId: ToneLceTableId;
  title: string;
  rows: FieldEntry[][];
  lvBracket: AxisBracket | null;
  drBracket: AxisBracket | null;
  controls: ToneTableProps;
}) {
  const count = Math.max(19, ...rows.map((fields) => fields.length));
  const mode = controls.heatmapModes[tableId];
  const hits = useMemo(() => mode.enabled
    ? toneHeatmapHits(tableId, controls.heatmapPoints, controls.tables, rows.length, count) : [],
    [mode.enabled, tableId, controls.heatmapPoints, controls.tables, rows.length, count]);
  const maximum = Math.max(0, ...hits.flat().map((paths) => paths.length));
  return <div style={lceCardStyle}>
    <ToneLceTableHeader tableId={tableId} title={title} result={`插值: ${formatInterpolation(interpolateMatrix(rows, drBracket, lvBracket))}`}
      rows={rows} controls={controls} />
    <div className="min-w-0 overflow-x-auto">
      <div style={{ display: "grid", gridTemplateColumns: `72px repeat(${count}, minmax(0, 1fr))`, gridTemplateRows: "40px", gridAutoRows: 26,
        width: "100%", minWidth: 0, boxSizing: "border-box", border: `2px solid ${lceFrameColor}`,
        fontFamily: "var(--luxe-font-monospace)", fontVariantNumeric: "tabular-nums" }}>
        <ToneCorner top="LV" bottom="DR" />
        {Array.from({ length: count }, (_, index) => <div key={`h:${index}`} className="flex min-w-0 items-center justify-center border-b border-r px-1 font-mono text-[10px] font-bold"
          style={{ ...lceAxisHeaderStyle,
            color: bracketHits(lvBracket, index) ? "var(--colorBrandForeground1)" : lceAxisHeaderStyle.color }}>LV{index}</div>)}
        {rows.map((fields, rowIndex) => <div key={rowIndex} style={{ display: "contents" }}>
          <div className="flex min-w-0 items-center justify-center border-b border-r px-2 text-center text-[10px] font-bold"
            style={{ ...lceRowHeaderStyle,
              color: bracketHits(drBracket, rowIndex) ? "var(--colorBrandForeground1)" : lceRowHeaderStyle.color }}>{rowIndex}</div>
          {Array.from({ length: count }, (_, columnIndex) => {
            const paths = hits[rowIndex]?.[columnIndex] ?? [];
            return <ToneNumberCell key={`${rowIndex}:${columnIndex}`} field={fields[columnIndex]}
              active={bracketHits(drBracket, rowIndex) && bracketHits(lvBracket, columnIndex)}
              heat={mode.enabled ? heatCellStyle(paths.length, maximum) : undefined} hitCount={controls.heatmapLoading ? undefined : paths.length}
              showCount={mode.enabled && mode.showCounts} tableId={tableId} controls={controls}
              onHitImages={() => controls.onSelectHeatmapImages?.(paths)} />;
          })}
        </div>)}
      </div>
    </div>
  </div>;
}

function ToneGroupRows({ group, onJump }: {
  group: ToneGroup;
  onJump?: (field: FieldEntry) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(100);
  return (
    <>
      <div className="max-h-72 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0" style={{ background: "var(--colorNeutralBackground2)" }}>
            <tr><th className="px-3 py-1 text-left font-medium">paths</th><th className="px-3 py-1 text-right font-medium">值</th></tr>
          </thead>
          <tbody>
            {group.fields.slice(0, visibleCount).map((field) => (
              <tr key={`${field.path}:${field.line}:${field.index}`} className="border-t"
                  style={{ borderColor: "var(--colorNeutralStroke2)" }}>
                <td className="max-w-0 truncate px-3 py-1 font-mono">
                  {onJump ? <button type="button" onClick={() => onJump(field)}
                          className="max-w-full truncate text-left" style={{ color: "var(--colorBrandForeground1)" }}>{field.path}</button>
                    : field.path}
                </td>
                <td className="px-3 py-1 text-right font-mono"
                    onContextMenu={(event) => {
                      if (!onJump) return;
                      event.preventDefault();
                      onJump(field);
                    }}>{field.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {group.fields.length > visibleCount && (
        <button type="button" className="w-full border-t py-1 text-xs"
                style={{ borderColor: "var(--colorNeutralStroke2)", color: "var(--colorBrandForeground1)" }}
                onClick={() => setVisibleCount((count) => count + 100)}>
          显示更多 ({Math.min(visibleCount, group.fields.length)}/{group.fields.length})
        </button>
      )}
    </>
  );
}
