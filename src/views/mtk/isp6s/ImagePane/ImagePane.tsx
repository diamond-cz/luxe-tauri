import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { ImageEntry } from "@/ipc/imageScan";
import type { ParseResult } from "@/types/cpp_parser";
import { rememberSourceScroll, type WorkspaceSession } from "../workspaceSession";
import { type CardSourceSpec, type Isp6sSchemaRoot } from "@/ipc/cppParser";
import { HoverTooltip } from "@/components/common/HoverTooltip";
import { useIsp6sVisualStore } from "@/stores/isp6sVisualStore";
import { useSourceDraft } from "@/hooks/useSourceDraft";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { WorkspaceHideButton } from "@/views/mtk/isp6s/WorkspaceColumns";
import { ChartMapMode, type ChartSourceJumpDetails } from "./ChartMapMode";
import { ToneChartMapMode } from "./ToneChartMapMode";
import { ParamMapMode, type ChartPreviewTarget, type SourceOverride } from "./ParamMapMode";
import {
  ChartMultiple24Regular,
  Code24Regular,
  CodeBlock24Regular,
} from "@fluentui/react-icons";

export type PreviewMode = "para_check" | "param_map" | "chart_map";

import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
export interface SourceEditorBinding {
  sessionId: number;
  revision: number;
  onPatch: (transaction: SourcePatchTransaction) => boolean;
  filePath: string;
  importRevision: number;
  resolveFilePath: string | null;
  text: string;
  savedText: string;
  getText: () => string;
  onTextChange: (text: string) => boolean;
  onSave: () => Promise<void>;
  onSourceJump: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}

interface Props {
  mode:        PreviewMode | "image" | "image_split";
  toneMode?: boolean;
  toneParsed?: ParseResult | null;
  caLtmParsed?: ParseResult | null;
  caLtmPath?: string | null;
  caLtmRevision?: number;
  caLtmStatus?: "idle" | "parsing" | "done" | "error";
  caLtmMessage?: string | null;
  onMode:      (m: PreviewMode) => void;
  filePath:    string;
  importRevision: number;
  onCppPathChange: (path: string) => void;
  schema:      Isp6sSchemaRoot;
  entry:       ImageEntry | undefined;
  entries:     ImageEntry[];
  imageDataRevision?: number;
  imageDataPending?: boolean;
  visibleHeatmapPaths?: string[] | null;
  selectedHeatmapPaths?: string[];
  tomlData:    Record<string, string>;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  onCalculatorSourcePathChange?: (path: string | null) => void;
  onSourceEditorBindingChange?: (binding: SourceEditorBinding | null) => void;
  scrollSession?: WorkspaceSession;
  onHide?: () => void;
}

const rejectPendingSourceEdit = () => false;

const TABS: { id: PreviewMode; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "chart_map",   label: "图表映射", Icon: ChartMultiple24Regular },
  { id: "param_map",   label: "源码映射", Icon: Code24Regular },
];

export function ImagePane({
  mode, toneMode = false, toneParsed, caLtmParsed, caLtmPath, caLtmRevision = 0, caLtmStatus, caLtmMessage, onMode, filePath, importRevision, onCppPathChange, schema, entry, entries, imageDataRevision = 0, imageDataPending = false, visibleHeatmapPaths, selectedHeatmapPaths = [], tomlData, onSelectHeatmapImages, onCalculatorSourcePathChange, onSourceEditorBindingChange, scrollSession, onHide,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const dropPathsRef = useRef<string[]>([]);
  const [dropState, setDropState] = useState<"ok" | "bad" | null>(null);
  const [sourceOverride, setSourceOverride] = useState<(SourceOverride & { filePath: string }) | undefined>(undefined);
  const toneSource = useSourceDraft(filePath, importRevision);
  const caSource = useSourceDraft(toneMode ? caLtmPath ?? "" : "", caLtmRevision);
  const toneTab = useIsp6sVisualStore((state) => state.visual.tone_chart_map_tab);
  const effectiveMode: Exclude<PreviewMode, "para_check"> =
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
    const scroller = chartWrapRef.current?.querySelector<HTMLElement>("[data-isp6s-chart-scroll]");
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
    const cppPath = (paths: string[]) => paths.find((path) => /\.(cpp|c|h|hpp|cxx|cc)$/i.test(path));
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
        const path = hovering ? cppPath(payload.paths) : undefined;
        if (path) onCppPathChange(path);
        return;
      }
      setDropState(hovering ? (cppPath(dropPathsRef.current) ? "ok" : "bad") : null);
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

  const handleMode = (nextMode: PreviewMode) => {
    void runSourceNavigation(() => {
      if (nextMode === "param_map") setSourceOverride(undefined);
      if (nextMode === "chart_map") setChartFocus(null);
      onMode(nextMode);
    });
  };

  const handleSourceJump = useCallback((label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => {
    void runSourceNavigation(() => {
      setSourceOverride({ label, spec, details, filePath: activeFilePath });
      onMode("param_map");
    });
  }, [activeFilePath, onMode]);

  const handleToneSourceJump = useCallback((label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => {
    void runSourceNavigation(() => {
      setSourceOverride({ label, spec, details, filePath });
      onMode("param_map");
    });
  }, [filePath, onMode]);

  const handleBackToChart = useCallback((target?: ChartPreviewTarget) => {
    void runSourceNavigation(() => {
      if (target?.label) {
        setChartFocus((current) => ({ label: target.label, key: (current?.key ?? 0) + 1 }));
      }
      onMode("chart_map");
    });
  }, [onMode]);

  useEffect(() => {
    const onHistory = (event: KeyboardEvent) => {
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
  }, [effectiveMode, activeSource.onUndo, activeSource.onRedo,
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

      <div className="min-h-0 flex-1 overflow-hidden" aria-busy={imageDataPending}>
        {effectiveMode === "chart_map" && chartVisible && (
          <div ref={chartWrapRef}
               aria-busy={toneSourcePending || (caLtmActive && caSourcePending)}
               style={{ width: "100%", height: "100%" }}
               onScrollCapture={(event) => {
                 const target = event.target;
                 if (target instanceof HTMLElement && target.matches("[data-isp6s-chart-scroll]") && scrollSession) {
                   rememberSourceScroll(scrollSession, `${filePath}|chart_map`, { top: target.scrollTop, left: target.scrollLeft });
                 }
               }}>
            {toneMode ? <ToneChartMapMode
              key={toneSource.draft ? `${toneSource.draft.sessionId}:${toneSource.draft.loadVersion}` : filePath}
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
            /> : <ChartMapMode
              key={toneSource.draft ? `${toneSource.draft.sessionId}:${toneSource.draft.loadVersion}` : filePath}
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
        {effectiveMode === "chart_map" && !chartVisible && !toneMode && (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
            {toneSource.tempPending ? "\u6b63\u5728\u540c\u6b65\u6e90\u7801\u8349\u7a3f..." : "\u6e90\u7801\u8349\u7a3f\u672a\u51c6\u5907\u5b8c\u6210"}
          </div>
        )}
        {effectiveMode === "chart_map" && toneMode && !chartVisible && (
          <div className="flex h-full items-center justify-center text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
            请在上方导入 Tone.cpp 或 CA-LTM.cpp 参数文件
          </div>
        )}
        {effectiveMode === "param_map"   && (
          <ParamMapMode
            key={activeFilePath}
            filePath={activeFilePath}
            resolveFilePath={activeSource.resolvePath}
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
    </div>
  );
}
