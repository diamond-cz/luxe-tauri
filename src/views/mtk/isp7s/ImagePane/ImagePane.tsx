import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Isp7sToneTab } from "@/types/isp7s";
import { ToneGroupTabs } from "./ToneGroupTabs";
import type { Isp7sAeHeader, Isp7sParamIdTable } from "@/types/isp7s";
import { normalizeIsp7sChartTab } from "@/features/mtk/isp7s/ae/chartTabs";
import type { AeParamMatchStatus } from "@/features/mtk/isp7s/ae/imageParamMatch";
import { useTranslation } from "react-i18next";
import { Button, Select } from "@fluentui/react-components";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { ImageEntry } from "@/ipc/imageScan";
import type { ParseResult } from "@/types/cpp_parser";
import { rememberSourceScroll, type WorkspaceSession } from "../workspaceSession";
import { type CardSourceSpec, type Isp7sSchemaRoot } from "@/ipc/cppParser";
import { HoverTooltip } from "@/components/common/HoverTooltip";
import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import { useSourceDraft } from "@/hooks/useSourceDraft";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { WorkspaceHideButton } from "@/views/mtk/isp7s/WorkspaceColumns";
import { CaeToneThdPage } from "./CaeToneThdPage";
import { ParamIdPage } from "./ParamIdPage";
import { ParameterFileBadge, type ParameterFileNotice } from "./ParameterFileBadge";
import type { Isp7sSourceJumpRequest } from "./contracts";
import { AeChartTabs } from "./AeChartTabs";
import { ChartMapMode } from "./ChartMapMode";
import { ToneChartMapMode } from "./ToneChartMapMode";
import { ToneLtmChartMap } from "./ToneLtmChartMap";
import { ToneTncChartMap } from "./ToneTncChartMap";
import { ParamMapMode } from "./ParamMapMode";
import type { Isp7sPreviewMode, Isp7sSourceEditorBinding, Isp7sChartSourceJumpDetails, Isp7sChartPreviewTarget, Isp7sSourceOverride } from "./contracts";
import {
  ChartMultiple24Regular,
  Code24Regular,
  CodeBlock24Regular,
} from "@fluentui/react-icons";

interface Props {
  onSourceJumpHandled?: () => void;
  sourceJumpRequest?: Isp7sSourceJumpRequest | null;
  tonePage?: boolean;
  toneGroupTab?: Isp7sToneTab;
  onToneTabChange?: (tab: Isp7sToneTab) => void;
  parameterHeaders: Isp7sAeHeader[];
  paramIdTable?: Isp7sParamIdTable | null;
  parameterDbPath?: string | null;
  onNotice?: (notice: ParameterFileNotice) => void;
  selectedParamId: number | null;
  onParamIdChange: (id: number) => void;
  paramMatchStatus?: AeParamMatchStatus;
  onRetryParamMatch?: () => void;
  mode:        Isp7sPreviewMode | "image" | "image_split";
  toneMode?: boolean;
  toneParsed?: ParseResult | null;
  caLtmParsed?: ParseResult | null;
  caLtmPath?: string | null;
  caLtmRevision?: number;
  caLtmStatus?: "idle" | "parsing" | "done" | "error";
  caLtmMessage?: string | null;
  onMode:      (m: Isp7sPreviewMode) => void;
  filePath:    string;
  importRevision: number;
  onCppPathChange: (path: string) => void;
  schema:      Isp7sSchemaRoot;
  entry:       ImageEntry | undefined;
  entries:     ImageEntry[];
  imageDataRevision?: number;
  imageDataPending?: boolean;
  visibleHeatmapPaths?: string[] | null;
  selectedHeatmapPaths?: string[];
  tomlData:    Record<string, string>;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  onCalculatorSourcePathChange?: (path: string | null) => void;
  onSourceEditorBindingChange?: (binding: Isp7sSourceEditorBinding | null) => void;
  scrollSession?: WorkspaceSession;
  onHide?: () => void;
}

const rejectPendingSourceEdit = () => false;

const TABS: { id: Isp7sPreviewMode; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "chart_map",   label: "图表映射", Icon: ChartMultiple24Regular },
  { id: "param_map",   label: "源码映射", Icon: Code24Regular },
];

export function ImagePane({
  mode, sourceJumpRequest, onSourceJumpHandled, tonePage = false, toneGroupTab = "LTM", onToneTabChange, parameterHeaders, paramIdTable, parameterDbPath, onNotice, selectedParamId, onParamIdChange, paramMatchStatus, onRetryParamMatch, toneMode = false, toneParsed, caLtmParsed, caLtmPath, caLtmRevision = 0, caLtmStatus, caLtmMessage, onMode, filePath, importRevision, onCppPathChange, schema, entry, entries, imageDataRevision = 0, imageDataPending = false, visibleHeatmapPaths, selectedHeatmapPaths = [], tomlData, onSelectHeatmapImages, onCalculatorSourcePathChange, onSourceEditorBindingChange, scrollSession, onHide,
}: Props) {
  const { t } = useTranslation();
  const selectedHeader = parameterHeaders.find(header => header.param_id === selectedParamId);
  const paramMatchLabel = paramMatchStatus ? t(tonePage && paramMatchStatus.kind === "no-directory"
    ? "isp7s.tone_select_directory" : `isp7s.param_match.${paramMatchStatus.kind}`, { id: paramMatchStatus.id }) : "";
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const dropPathsRef = useRef<string[]>([]);
  const [dropState, setDropState] = useState<"ok" | "bad" | null>(null);
  const [sourceOverride, setSourceOverride] = useState<(Isp7sSourceOverride & { filePath: string }) | undefined>(undefined);
  const toneSource = useSourceDraft(filePath, importRevision);
  const caSource = useSourceDraft(toneMode ? caLtmPath ?? "" : "", caLtmRevision);
  const chartTab = useIsp7sVisualStore(state => state.visual.chart_map_tab);
  const caeThdActive = !tonePage && !toneMode && normalizeIsp7sChartTab(chartTab) === "CAE";
  const paramIdActive = !tonePage && !toneMode && normalizeIsp7sChartTab(chartTab) === "ParamID";
  const toneTab = useIsp7sVisualStore((state) => state.visual.tone_chart_map_tab);
  const tncTab = useIsp7sVisualStore(state => state.visual.tone_tnc_tab) === "BCE" ? "BCE" : "GTM";
  const caeVertical = useIsp7sVisualStore(state => state.visual.cae_vertical);
  const caeFaceSingle = useIsp7sVisualStore(state => state.visual.cae_face_single);
  const caeFaceIndex = useIsp7sVisualStore(state => state.visual.cae_face_index);
  const caeHeatmapModes = useIsp7sVisualStore(state => state.visual.chart_face_heatmap_modes);
  const effectiveMode: Exclude<Isp7sPreviewMode, "para_check"> =
    mode === "chart_map" ? "chart_map" : "param_map";
  // Tone.cpp comparison jumps must stay on Tone.cpp even while the CA-LTM chart tab is selected.
  const caLtmActive = toneMode && toneTab === "CA-LTM"
    && !(effectiveMode === "param_map" && sourceOverride?.filePath === filePath);
  const activeSource = caLtmActive ? caSource : toneSource;
  // Readiness gates parser/field access, not the lifetime of the same document's
  // chart subtree. Never substitute a stale handle just to keep it mounted.
  const toneSourcePending = Boolean(toneSource.draft && toneSource.dirty && !toneSource.tempReady);
  const caSourcePending = Boolean(caSource.draft && caSource.dirty && !caSource.tempReady);
  const chartVisible = Boolean(toneSource.chartPath || toneSource.draft || (toneMode && caLtmPath));
  const activeFilePath = caLtmActive ? caLtmPath ?? "" : filePath;
  const [chartFocus, setChartFocus] = useState<{ label: string; key: number } | null>(null);

  useLayoutEffect(() => {
    if (effectiveMode !== "chart_map" || !scrollSession) return;
    const scroller = chartWrapRef.current?.querySelector<HTMLElement>("[data-isp7s-chart-scroll]");
    const saved = scrollSession.sourceScroll[`${filePath}|chart_map`];
    if (!scroller || !saved) return;
    const restore = () => {
      scroller.scrollTop = saved.top;
      scroller.scrollLeft = saved.left;
      if (scroller.scrollTop >= saved.top - 1 && scroller.scrollLeft >= saved.left - 1) observer.disconnect();
    };
    const observer = new ResizeObserver(restore);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    const frame = window.requestAnimationFrame(restore);
    return () => { window.cancelAnimationFrame(frame); observer.disconnect(); };
  }, [effectiveMode, filePath, scrollSession]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    const insideCard = (position: { x: number; y: number }) => {
      const bounds = rootRef.current?.getBoundingClientRect();
      if (!bounds) return false;
      const scale = window.devicePixelRatio || 1;
      const x = position.x / scale;
      const y = position.y / scale;
      return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
    };
    getCurrentWindow().onDragDropEvent((event) => {
      const payload = event.payload;
      if (payload.type === "leave") {
        dropPathsRef.current = [];
        setDropState(null);
        return;
      }
      if (payload.type === "enter") dropPathsRef.current = payload.paths;
      const hovering = insideCard(payload.position);
      if (payload.type === "drop") {
        dropPathsRef.current = [];
        setDropState(null);
        const path = hovering && payload.paths.length === 1 ? payload.paths[0] : undefined;
        if (path) onCppPathChange(path);
        return;
      }
      setDropState(hovering ? (dropPathsRef.current.length === 1 ? "ok" : "bad") : null);
    }).then((stop) => {
      if (cancelled) stop();
      else unlisten = stop;
    }).catch((error) => console.warn("register source card drop listener failed", error));
    return () => {
      cancelled = true;
      dropPathsRef.current = [];
      unlisten?.();
    };
  }, [onCppPathChange]);

  const toneImportedPathsMatchDraft = Boolean(toneMode && toneSource.draft && toneParsed
    && toneSource.draft.text === toneSource.draft.initialText);
  const toneSourceFields = toneImportedPathsMatchDraft
    ? toneParsed?.fields
    : toneMode && toneSource.dirty && !toneSource.tempReady ? [] : undefined;
  const caImportedPathsMatchDraft = Boolean(caSource.draft && caLtmParsed
    && caSource.draft.text === caSource.draft.initialText);
  const activeSourceFields = caLtmActive
    ? caImportedPathsMatchDraft ? caLtmParsed?.fields : caSource.dirty && !caSource.tempReady ? [] : undefined
    : toneSourceFields;
  const activeSourceTree = caLtmActive
    ? caImportedPathsMatchDraft ? caLtmParsed?.tree : undefined
    : toneImportedPathsMatchDraft ? toneParsed?.tree : undefined;
  const calculatorSourcePath = toneSource.chartPath;
  useEffect(() => {
    onCalculatorSourcePathChange?.(calculatorSourcePath);
  }, [calculatorSourcePath, onCalculatorSourcePathChange]);
  void entry;

  const handleMode = (nextMode: Isp7sPreviewMode) => {
    void runSourceNavigation(() => {
      if (nextMode === "param_map") setSourceOverride(undefined);
      if (nextMode === "chart_map") setChartFocus(null);
      onMode(nextMode);
    });
  };

  const handleSourceJump = useCallback((label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => {
    void runSourceNavigation(() => {
      setSourceOverride({ label, spec, details, filePath: activeFilePath });
      onMode("param_map");
    });
  }, [activeFilePath, onMode]);

  const consumedJump = useRef<number | null>(null);
  useEffect(() => {
    if (!sourceJumpRequest || sourceJumpRequest.filePath !== filePath || tonePage
      || consumedJump.current === sourceJumpRequest.key) return;
    let cancelled = false;
    void runSourceNavigation(() => {
      if (cancelled) return;
      consumedJump.current = sourceJumpRequest.key;
      setSourceOverride({ label: sourceJumpRequest.label, spec: sourceJumpRequest.spec,
        details: sourceJumpRequest.details, filePath });
      onMode("param_map");
      onSourceJumpHandled?.();
    });
    return () => { cancelled = true; };
  }, [sourceJumpRequest, filePath, tonePage, onMode, onSourceJumpHandled]);

  const handleToneSourceJump = useCallback((label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => {
    void runSourceNavigation(() => {
      setSourceOverride({ label, spec, details, filePath });
      onMode("param_map");
    });
  }, [filePath, onMode]);

  const publishLtmSourceJump = useCallback<Isp7sSourceEditorBinding["onSourceJump"]>((label, spec, details) => {
    // The LTM reader resolves the token inside its navigation barrier.
    setSourceOverride({ label, spec, details, filePath });
    onMode("param_map");
  }, [filePath, onMode]);

  const handleBackToChart = useCallback((target?: Isp7sChartPreviewTarget) => {
    void runSourceNavigation(() => {
      if (target?.label) {
        setChartFocus((current) => ({ label: target.label, key: (current?.key ?? 0) + 1 }));
      }
      onMode("chart_map");
    });
  }, [onMode]);

  useEffect(() => {
    const onHistory = (event: KeyboardEvent) => {
      if (paramIdActive) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      if (!rootRef.current?.contains(event.target as Node)) return;
      const key = event.key.toLowerCase();
      const undo = key === "z" && !event.shiftKey;
      const redo = key === "y" || (key === "z" && event.shiftKey);
      if (!undo && !redo) return;
      const available = undo ? activeSource.undoHistoryRef.current.length : activeSource.redoHistoryRef.current.length;
      if (!available) return;
      event.preventDefault();
      event.stopPropagation();
      if (undo) activeSource.onUndo();
      else activeSource.onRedo();
    };
    window.addEventListener("keydown", onHistory, true);
    return () => window.removeEventListener("keydown", onHistory, true);
  }, [effectiveMode, paramIdActive, activeSource.onUndo, activeSource.onRedo,
    activeSource.undoHistoryRef, activeSource.redoHistoryRef]);

  useEffect(() => {
    onSourceEditorBindingChange?.(toneSource.draft && toneSource.displayPath === filePath ? {
      filePath,
      importRevision,
      resolveFilePath: toneSource.dirty ? (toneSource.tempReady ? toneSource.resolvePath : null) : toneSource.resolvePath,
      sessionId: toneSource.draft.sessionId,
      revision: toneSource.draft.version,
      onPatch: toneSource.onPatch,
      text: toneSource.draft.text,
      savedText: toneSource.draft.savedText,
      getText: toneSource.getText,
      onTextChange: toneSource.onTextChange,
      onSave: toneSource.onSave,
      onSourceJump: toneMode ? handleToneSourceJump : handleSourceJump,
    } : null);
  }, [filePath, importRevision, toneSource.draft, toneSource.dirty, toneSource.tempReady, toneSource.resolvePath,
    toneSource.getText, toneSource.onTextChange, toneSource.onPatch, toneSource.onSave, handleSourceJump, handleToneSourceJump,
    toneMode, onSourceEditorBindingChange]);
  useEffect(() => () => onSourceEditorBindingChange?.(null), [onSourceEditorBindingChange]);

  return (
    <div ref={rootRef} className="relative flex h-full w-full flex-col"
         style={{
           background: dropState === "ok" ? "var(--colorPaletteGreenBackground1)" : "var(--colorNeutralBackground2)",
           border: `1px solid ${dropState === "ok" ? "var(--colorPaletteGreenBorder2)" : dropState === "bad" ? "var(--colorPaletteRedBorder2)" : "var(--colorNeutralStroke2)"}`,
           borderRadius: "12px 12px 0 0",
           overflow: "hidden",
         }}>
      <div className="flex h-8 shrink-0 items-center justify-between gap-3 px-4"
           style={{ borderBottom: "1px solid var(--colorNeutralStroke2)" }}>
        <div className="flex shrink-0 items-center gap-2 text-xs"
             style={{ color: "var(--colorNeutralForeground2)" }}>
          <CodeBlock24Regular className="h-4 w-4"
                              style={{ color: "var(--colorBrandForeground1)" }} />
          <span>源代码卡片</span>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 overflow-hidden">
          {TABS.map(({ id, label, Icon }) => {
            const active = id === effectiveMode;
            return (
              <HoverTooltip key={id} content={label} positioning="below-center" inline>
                <Button
                  size="small"
                  appearance={active ? "primary" : "subtle"}
                  icon={<Icon className="h-4 w-4" />}
                  onClick={() => handleMode(id)}
                  data-source-input-barrier
                  aria-label={label}
                  aria-pressed={active}
                  style={{ width: 28, minWidth: 28, height: 28, padding: 0 }}
                />
              </HoverTooltip>
            );
          })}
          {onHide && <WorkspaceHideButton side="source" onHide={onHide} />}
        </div>
      </div>

      <div className="isp7s-param-selector-row">
        <label className="isp7s-param-id-control" data-source-input-barrier>
          <Select size="small" appearance="filled-darker" className="isp7s-param-id-select"
            select={{ className: "isp7s-param-id-input" }} icon={{ className: "isp7s-param-id-chevron" }}
            aria-label={tonePage ? `tone_group${toneGroupTab.toLowerCase()}_ParamID` : "ae_group_ParamID"} value={selectedParamId === null ? "" : String(selectedParamId)}
            disabled={parameterHeaders.length === 0} onChange={(_, data) => onParamIdChange(Number(data.value))}>
            {selectedParamId === null && <option value="">—</option>}
            {parameterHeaders.map(header => <option key={header.path} value={String(header.param_id)}>{header.param_id}</option>)}
          </Select>
        </label>
        {selectedHeader && <ParameterFileBadge key={selectedHeader.path} name={selectedHeader.name} path={selectedHeader.path} onNotice={onNotice} />}
        {parameterDbPath && <ParameterFileBadge key={parameterDbPath} name={tonePage ? "ParameterDB_tone.db" : "ParameterDB_ae.db"} path={parameterDbPath} database onNotice={onNotice} />}
        {paramMatchStatus && <span role="status" aria-live="polite" className="isp7s-param-match-status"
          data-match-state={paramMatchStatus.kind} title={paramMatchLabel}>
          {paramMatchLabel}
        </span>}
        {paramMatchStatus?.kind === "blocked" && <Button size="small" appearance="subtle" onClick={onRetryParamMatch} className="isp7s-param-match-retry">{t("isp7s.param_match.retry")}</Button>}
      </div>
      {tonePage && toneGroupTab === "TNC" && effectiveMode === "chart_map"
        ? <ToneTncChartMap onToneTabChange={onToneTabChange} active={tncTab}
            onSelect={tab => useIsp7sVisualStore.getState().patch({ tone_tnc_tab: tab })} /> : <>
      {tonePage ? <ToneGroupTabs selected={toneGroupTab} onSelect={onToneTabChange} /> : !toneMode && <AeChartTabs />}
      <div className="min-h-0 flex-1 overflow-hidden" aria-busy={imageDataPending}>
        {paramIdActive && <ParamIdPage table={paramIdTable ?? null} />}
        {effectiveMode === "chart_map" && (tonePage ? toneGroupTab === "LTM" : !paramIdActive && (chartVisible || caeThdActive)) && (
          <div ref={chartWrapRef}
               aria-busy={toneSourcePending || (caLtmActive && caSourcePending)}
               style={{ width: "100%", height: "100%" }}
               onScrollCapture={(event) => {
                 const target = event.target;
                 if (target instanceof HTMLElement && target.matches("[data-isp7s-chart-scroll]") && scrollSession) {
                   rememberSourceScroll(scrollSession, `${filePath}|chart_map`, { top: target.scrollTop, left: target.scrollLeft });
                 }
               }}>
            {tonePage ? <ToneLtmChartMap
              key={`${filePath}:${importRevision}:${toneSource.draft?.sessionId ?? ""}`}
              filePath={filePath}
              sourceEditor={toneSource.draft ? {
                filePath, importRevision, resolveFilePath: toneSource.chartPath,
                sessionId: toneSource.draft.sessionId, revision: toneSource.draft.version,
                text: toneSource.draft.text, savedText: toneSource.draft.savedText, getText: toneSource.getText,
                onPatch: toneSource.onPatch, onTextChange: toneSource.onTextChange,
                onSave: toneSource.onSave, onSourceJump: publishLtmSourceJump,
              } : null}
              sourceFailed={Boolean(toneSource.error && !toneSource.tempPending)}
              tomlData={tomlData}
              imageDataPending={imageDataPending}
            /> : toneMode ? <ToneChartMapMode
              key={toneSource.draft ? `${filePath}:${toneSource.draft.sessionId}` : filePath}
              filePath={toneSource.chartPath ?? ""}
              sourcePending={toneSourcePending}
              sourceEditor={toneSource.draft ? {
                sessionId: toneSource.draft.sessionId, revision: toneSource.draft.version,
                text: toneSource.draft.text, resolveFilePath: toneSource.chartPath,
              } : null}
              parsed={toneParsed ?? null}
              caLtmParsed={caLtmParsed ?? null}
              caLtmPath={caLtmPath ?? null}
              caLtmSourcePath={caSource.chartPath}
              caLtmSourceRevision={caSource.chartRevision}
              caLtmStatus={caLtmStatus ?? "idle"}
              caLtmMessage={caLtmMessage ?? null}
              tomlData={tomlData}
              entries={entries}
              imageDataRevision={imageDataRevision}
              visibleHeatmapPaths={visibleHeatmapPaths}
              sourceDraftText={toneSource.draft?.text ?? null}
              sourceInitialText={toneSource.draft?.initialText ?? null}
              sourceSavedText={toneSource.draft?.savedText ?? null}
              onSourceDraftTextChange={toneSourcePending ? rejectPendingSourceEdit : toneSource.onTextChange}
              onSaveSourceDraft={toneSource.onSave}
              onSelectHeatmapImages={onSelectHeatmapImages}
              onSourceJump={handleSourceJump}
            /> : caeThdActive ? <CaeToneThdPage
              options={{ cae_vertical: caeVertical, cae_face_single: caeFaceSingle, cae_face_index: caeFaceIndex,
                chart_face_heatmap_modes: caeHeatmapModes }}
              patchOptions={update => {
                const { visual, patch } = useIsp7sVisualStore.getState();
                patch(update(visual));
              }}
              entries={entries}
              imageDataRevision={imageDataRevision}
              selectedParamId={selectedParamId}
              currentImagePath={entry?.toml_path}
              selectedHeatmapPaths={selectedHeatmapPaths}
              onSelectHeatmapImages={onSelectHeatmapImages}
              filePath={filePath}
              resolvePath={toneSource.chartPath}
              sourceRevision={toneSource.chartRevision}
              sourcePending={toneSourcePending}
              sourceLoadError={toneSource.error}
              sourceEditor={toneSource.draft ? {
                filePath, importRevision, resolveFilePath: toneSource.chartPath,
                sessionId: toneSource.draft.sessionId, revision: toneSource.draft.version,
                text: toneSource.draft.text, savedText: toneSource.draft.savedText, getText: toneSource.getText,
                onPatch: toneSource.onPatch, onTextChange: toneSource.onTextChange,
                onSave: toneSource.onSave, onSourceJump: handleSourceJump,
              } : null}
              tomlData={tomlData}
              imageDataPending={imageDataPending}
              onSourceJump={handleSourceJump}
            /> : <ChartMapMode
              key={toneSource.draft ? `${filePath}:${toneSource.draft.sessionId}` : filePath}
              sourceEditor={toneSource.draft ? {
                sessionId: toneSource.draft.sessionId, revision: toneSource.draft.version,
                text: toneSource.draft.text, onPatch: toneSource.onPatch,
                resolveFilePath: toneSource.chartPath,
              } : null}
              filePath={toneSource.chartPath ?? ""}
              sourcePending={toneSourcePending}
              sourceBasePath={filePath}
              schema={schema}
              entries={entries}
              imageDataRevision={imageDataRevision}
              currentImagePath={entry?.toml_path}
              visibleHeatmapPaths={visibleHeatmapPaths}
              selectedHeatmapPaths={selectedHeatmapPaths}
              tomlData={tomlData}
              active={effectiveMode === "chart_map"}
              onSelectHeatmapImages={onSelectHeatmapImages}
              focusTarget={chartFocus}
              onFocusHandled={(key) => setChartFocus((current) => current?.key === key ? null : current)}
              sourceRevision={toneSource.chartRevision}
              sourceDraftText={toneSource.draft?.text ?? null}
              sourceInitialText={toneSource.draft?.initialText ?? null}
              sourceSavedText={toneSource.draft?.savedText ?? null}
              onSourceDraftTextChange={toneSourcePending ? rejectPendingSourceEdit : toneSource.onTextChange}
              onSaveSourceDraft={toneSource.onSave}
              onSourceJump={handleSourceJump}
            />}
          </div>
        )}
        {!tonePage && !paramIdActive && !caeThdActive && effectiveMode === "chart_map" && !chartVisible && !toneMode && (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
            {toneSource.tempPending ? "\u6b63\u5728\u540c\u6b65\u6e90\u7801\u8349\u7a3f..." : t("isp7s.ae_select_directory")}
          </div>
        )}
        {!tonePage && effectiveMode === "chart_map" && toneMode && !chartVisible && (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
            请在上方导入 Tone.cpp 或 CA-LTM.cpp 参数文件
          </div>
        )}
        {!paramIdActive && effectiveMode === "param_map" && (
          <ParamMapMode
            key={activeFilePath}
            filePath={activeFilePath}
            resolveFilePath={activeSource.dirty && !activeSource.tempReady ? "" : activeSource.resolvePath}
            schema={schema}
            sourceOverride={sourceOverride?.filePath === activeFilePath ? sourceOverride : undefined}
            draft={activeSource.draft}
            draftLoadError={activeSource.error}
            onDraftTextChange={activeSource.onTextChange}
            onSaveDraft={activeSource.onSave}
            onSaveDraftAs={activeSource.onSaveAs}
            onRestoreDraft={activeSource.onRestore}
            onUndoDraft={activeSource.onUndo}
            onRedoDraft={activeSource.onRedo}
            canUndoDraft={activeSource.undoHistoryRef.current.length > 0}
            canRedoDraft={activeSource.redoHistoryRef.current.length > 0}
            onBackToChart={handleBackToChart}
            sourceFields={activeSourceFields}
            sourceTree={activeSourceTree}
            scrollSession={scrollSession}
          />
        )}
      </div>
      </>}
    </div>
  );
}
