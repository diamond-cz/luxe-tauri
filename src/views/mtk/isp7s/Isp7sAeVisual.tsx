import "./isp7s.css";
import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@fluentui/react-components";
import { Panel, PanelGroup, type ImperativePanelHandle } from "react-resizable-panels";
import { PanelBottomExpand20Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { ResizeHandle } from "@/components/common/ResizeHandle";
import { getIsp7sSchema, type Isp7sSchemaRoot } from "@/ipc/cppParser";
import type { ExifParseProgress, ImageEntry } from "@/ipc/imageScan";
import { replaceWorkspaceImageMetadata, ImageExifTaskError } from "@/services/imageExifService";
import type { ToastKind } from "@/components/common/Toast";
import { useMtkStore, DEFAULT_IMAGE_DIR_STATE } from "@/stores/mtkStore";
import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import type { IspId } from "@/features/mtk/model/isp";
import { TablePane } from "./TablePane/TablePane";
import { ExifTable } from "./TablePane/ExifTable";
import { AeParameterCompare } from "./ImagePane/AeParameterCompare";
import { matchImageAeParam } from "@/features/mtk/isp7s/ae/imageParamMatch";
import { runSourceNavigation } from "@/services/sourceTransitions";
import type { Isp7sSourceJumpRequest } from "./ImagePane/contracts";
import { ParaCheckMode } from "./ImagePane/ParaCheckMode";
import type { Isp7sPreviewMode, Isp7sSourceEditorBinding } from "./ImagePane/contracts";
import type { Isp7sToneTab } from "@/types/isp7s";
import type { Isp7sAeHeader, Isp7sParamIdTable } from "@/types/isp7s";
import type { ParseResult } from "@/types/cpp_parser";
import { workspaceSession, type DetailsTab, type ScrollPosition, type WorkspaceSession } from "./workspaceSession";
import { WorkspaceColumns, WorkspaceHideButton } from "./WorkspaceColumns";
import { panelMotionStyle, usePanelCollapseTransition } from "./usePanelCollapseTransition";
import { publishImageSelection } from "@/services/imageSyncService";
import { useSelectedImageToml } from "./useSelectedImageToml";
import { useImageAeParamMatch } from "./useImageAeParamMatch";
import { useSelectedImageParamId } from "./useSelectedImageParamId";
import type { SelectAeParam } from "@/features/mtk/isp7s/ae/imageParamMatch";

const ImagePane = lazy(() => import("./ImagePane/ImagePane").then(({ ImagePane }) => ({ default: ImagePane })));

interface Props {
  isp:       IspId;
  tabIdx:    number;
  /** cpp file path — must be present when `parsed` is true so source jumps work. */
  filePath:  string | null;
  /** true once the parameter file has been successfully parsed. */
  parsed:    boolean;
  aeComparisonHeaders?: Isp7sAeHeader[];
  aeComparisonRevision?: number;
  tonePage?: boolean;
  toneTab?: Isp7sToneTab;
  onToneTabChange?: (tab: Isp7sToneTab) => void;
  toneMode?: boolean;
  toneParsed?: ParseResult | null;
  caLtmParsed?: ParseResult | null;
  caLtmPath?: string | null;
  caLtmRevision?: number;
  caLtmStatus?: "idle" | "parsing" | "done" | "error";
  caLtmMessage?: string | null;
  cppImportRevision: number;
  onImageDirChange: (dir: string) => void;
  onCppPathChange: (path: string) => void;
  parameterHeaders: Isp7sAeHeader[];
  paramIdTable?: Isp7sParamIdTable | null;
  parameterDbPath?: string | null;
  selectedParamId: number | null;
  onParamIdChange: SelectAeParam;
  onNotice: (toast: { kind: ToastKind; title: string; detail?: string }) => void;
  onWorkspaceDividerChange: (x: number) => void;
}

const CARD_GAP_PX      = 12;
const WORKSPACE_DIVIDER_ID = "isp7s-workspace-source-divider";
const DETAILS_DEFAULT_SIZE = 42;
const DETAILS_MIN_SIZE = 25;
const AE_DETAILS_TABS = [
  { id: "exif", label: "EXIF" },
  { id: "bcompare", label: "bcompare" },
] as const;
const TONE_DETAILS_TABS = AE_DETAILS_TABS;
let isp7sSchemaPromise: Promise<Isp7sSchemaRoot> | null = null;

export function Isp7sAeVisual({
  isp, tabIdx, filePath, cppImportRevision, aeComparisonHeaders, aeComparisonRevision = 0, tonePage = false, toneTab = "LTM", onToneTabChange, toneMode = false, toneParsed, caLtmParsed, caLtmPath, caLtmRevision, caLtmStatus, caLtmMessage, onImageDirChange, onCppPathChange, parameterHeaders, paramIdTable, parameterDbPath, selectedParamId, onParamIdChange, onNotice, onWorkspaceDividerChange,
}: Props) {
  const { t } = useTranslation();
  const workspaceKey = `${isp}|${tabIdx}`;
  const session = workspaceSession(workspaceKey);
  const [schema, setSchema] = useState<Isp7sSchemaRoot | null>(null);
  const [err,    setErr]    = useState<string | null>(null);
  const [detailsTab, setDetailsTab] = useState<DetailsTab>(() => {
    const saved = useIsp7sVisualStore.getState().visual.workspace_details_tab ?? session.detailsTab;
    const initial = saved === "bcompare" ? "bcompare" : "exif";
    session.detailsTab = initial;
    return initial;
  });
  const tonePreviewMode = useIsp7sVisualStore(state => state.visual.tone_preview_mode) === "param_map" ? "param_map" : "chart_map";
  const [comparisonJump, setComparisonJump] = useState<Isp7sSourceJumpRequest | null>(null);
  const clearComparisonJump = useCallback(() => setComparisonJump(null), []);
  useEffect(() => {
    if (comparisonJump && !tonePage && comparisonJump.filePath !== filePath) setComparisonJump(null);
  }, [comparisonJump, tonePage, filePath]);
  const comparisonJumpKey = useRef(0);
  const [sourceEditorBinding, setSourceEditorBinding] = useState<Isp7sSourceEditorBinding | null>(null);
  const [imageSearchQuery, setImageSearchQuery] = useState("");
  const [heatmapSelection, setHeatmapSelection] = useState<{ entries: ImageEntry[]; paths: string[] } | null>(null);
  const [visibleHeatmapPaths, setVisibleHeatmapPaths] = useState<{ entries: ImageEntry[]; paths: string[] | null } | null>(null);
  const [imageSearchError, setImageSearchError] = useState<string | null>(null);
  const [calculatorSourcePath, setCalculatorSourcePath] = useState<string | null>(filePath);
  const [exifProgress, setExifProgress] = useState<ExifParseProgress | null>(null);
  const [exifParsing, setExifParsing] = useState(false);
  const exifParsingRef = useRef(false);
  const exifRequestRef = useRef(0);
  const exifProgressControllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    exifRequestRef.current += 1;
    exifProgressControllerRef.current?.abort();
    exifProgressControllerRef.current = null;
    exifParsingRef.current = false;
  }, []);
  const workspaceRootRef = useRef<HTMLDivElement | null>(null);
  const workspaceLeftRef = useRef<HTMLDivElement | null>(null);
  const reportWorkspaceDivider = useCallback(() => {
    const rect = document.getElementById(WORKSPACE_DIVIDER_ID)?.getBoundingClientRect();
    if (rect && rect.width > 0) onWorkspaceDividerChange(rect.left + rect.width / 2);
  }, [onWorkspaceDividerChange]);

  useLayoutEffect(() => {
    const root = workspaceRootRef.current;
    const left = workspaceLeftRef.current;
    if (!schema || !root || !left) return;
    const observer = new ResizeObserver(reportWorkspaceDivider);
    observer.observe(root);
    observer.observe(left);
    reportWorkspaceDivider();
    return () => observer.disconnect();
  }, [schema, reportWorkspaceDivider]);
  const imageTabIdx = toneMode ? 0 : tabIdx;
  const imageDirEntry = useMtkStore((s) => s.imageDir[`${isp}|${imageTabIdx}`]);
  const workspaceSelection = useMtkStore((s) => s.imageSelection[workspaceKey]);
  const setImageSelection = useMtkStore((s) => s.setImageSelection);
  const imageDir = imageDirEntry ?? DEFAULT_IMAGE_DIR_STATE;
  const exifDirectoryRef = useRef(imageDir.dir);
  useEffect(() => {
    if (exifDirectoryRef.current === imageDir.dir) return;
    exifDirectoryRef.current = imageDir.dir;
    // The shared service still finishes the disk task. Only this view's old
    // progress/confirmation is invalidated, including directory A -> B -> A.
    exifRequestRef.current += 1;
    exifProgressControllerRef.current?.abort();
    exifProgressControllerRef.current = null;
    exifParsingRef.current = false;
    setExifParsing(false);
    setExifProgress(null);
  }, [imageDir.dir]);
  const imageDataRevision = imageDir.metadataRevision ?? 0;
  const selectionSyncEnabled = useIsp7sVisualStore((s) => s.selectionSyncEnabled);
  const setSelectionSyncEnabled = useIsp7sVisualStore((s) => s.setSelectionSyncEnabled);
  const pairedWorkspaceKey: string | null = null; // AE/Tone use the same ISP7S|0 image workspace.
  const syncPairedScroll = (path: string, position: ScrollPosition | null,
    enabled = useIsp7sVisualStore.getState().selectionSyncEnabled) => {
    if (!enabled || !pairedWorkspaceKey) return;
    const pairedSession = workspaceSession(pairedWorkspaceKey);
    pairedSession.imageDir = imageDir.dir;
    pairedSession.imagePath = path;
    pairedSession.imageScroll = position ? { ...position } : { top: 0, left: 0 };
    pairedSession.imageScrollPath = path;
  };
  const selectedIndex = workspaceSelection
    ? imageDir.entries.findIndex((entry) => entry.jpg_path === workspaceSelection)
    : imageDir.current;
  const currentIndex = selectedIndex >= 0 && selectedIndex < imageDir.entries.length ? selectedIndex : imageDir.current;
  const currentEntry = imageDir.entries[currentIndex];
  const setImageDir   = useMtkStore((s) => s.setImageDir);
  const { data: selectedTomlData, pending: selectedTomlPending, read: readSelectedToml } = useSelectedImageToml({
    entry: currentEntry, entries: imageDir.entries, dir: imageDir.dir, revision: imageDataRevision, session,
  });

  const isMatchImageCurrent = useCallback(() => {
    const state = useMtkStore.getState();
    const latestImage = state.imageDir[`${isp}|${imageTabIdx}`];
    if (!currentEntry) return !latestImage?.entries.length;
    const latestPath = state.imageSelection[workspaceKey] ?? latestImage?.entries[latestImage.current]?.jpg_path;
    return latestImage?.entries === imageDir.entries && (latestImage.metadataRevision ?? 0) === imageDataRevision
      && latestPath === currentEntry.jpg_path;
  }, [currentEntry, imageDir.entries, imageDataRevision, imageTabIdx, isp, workspaceKey]);
  const selectedParamMetadata = useSelectedImageParamId({ entry: currentEntry, entries: imageDir.entries, revision: imageDataRevision,
    data: selectedTomlData, pending: selectedTomlPending });
  const paramMatch = useImageAeParamMatch({ headers: parameterHeaders, imagePath: currentEntry?.jpg_path ?? null,
    data: selectedParamMetadata.data, pending: selectedParamMetadata.pending, revision: imageDataRevision,
    selectedId: selectedParamId, onSelect: onParamIdChange, isImageCurrent: isMatchImageCurrent });

  const patchVis = useIsp7sVisualStore((s) => s.patch);
  const aeMatch = matchImageAeParam(aeComparisonHeaders ?? parameterHeaders, currentEntry?.jpg_path ?? null,
    selectedParamMetadata.data, selectedParamMetadata.pending);
  const comparisonHeader = tonePage && aeMatch.kind === "candidate"
    ? aeComparisonHeaders?.find(header => header.param_id === aeMatch.id) : undefined;
  const comparisonPath = tonePage ? comparisonHeader?.path ?? null : filePath;
  const comparisonRevision = tonePage ? aeComparisonRevision : cppImportRevision;
  const comparisonTarget = useMemo(() => ({ path: comparisonPath, revision: comparisonRevision, tonePage }), [comparisonPath, comparisonRevision, tonePage]);
  const latestComparisonTarget = useRef(comparisonTarget);
  latestComparisonTarget.current = comparisonTarget;
  const onComparisonJump = useCallback<Isp7sSourceEditorBinding["onSourceJump"]>((label, spec, details) => {
    if (!comparisonPath) return;
    void runSourceNavigation(() => {
      if (latestComparisonTarget.current !== comparisonTarget || !isMatchImageCurrent()) return;
      if (tonePage && comparisonHeader?.param_id !== null && comparisonHeader?.param_id !== undefined) {
        patchVis({ ae_param_id: comparisonHeader.param_id });
      }
      patchVis({ preview_mode: "param_map",
        ...(useIsp7sVisualStore.getState().visual.chart_map_tab === "ParamID" ? { chart_map_tab: "CAE" } : {}) });
      setComparisonJump({ filePath: comparisonPath, label, spec, details, key: ++comparisonJumpKey.current });
      useMtkStore.getState().setCurrentTab(0);
    });
  }, [comparisonPath, comparisonHeader, tonePage, patchVis, comparisonTarget, isMatchImageCurrent]);

  useEffect(() => {
    if (!imageDir.dir) {
      session.selectedToml = null;
      setHeatmapSelection(null);
      return;
    }
    const folderChanged = session.imageDir !== imageDir.dir;
    const previousPath = folderChanged ? null : session.imagePath;
    if (folderChanged) {
      session.imageDir = imageDir.dir;
      session.imageScroll = null;
      session.imageScrollPath = null;
      session.selectedToml = null;
      setHeatmapSelection(null);
    }
    if (imageDir.entries.length === 0) return;
    const selectedPath = imageDir.entries.find((entry) => entry.jpg_path === workspaceSelection)?.jpg_path;
    if (selectedPath) {
      session.imagePath = selectedPath;
    } else {
      const restoredPath = imageDir.entries.find((entry) => entry.jpg_path === previousPath)?.jpg_path;
      const fallbackPath = restoredPath ?? currentEntry?.jpg_path ?? null;
      session.imagePath = fallbackPath;
      if (fallbackPath) setImageSelection(workspaceKey, fallbackPath);
    }
  }, [currentEntry?.jpg_path, imageDir.dir, imageDir.entries, session, setImageSelection, workspaceKey, workspaceSelection]);

  const handleReplaceExif = async () => {
    if (exifParsingRef.current || imageDir.metadataPreparing) return;
    const request = ++exifRequestRef.current;
    const dir = imageDir.dir;
    const active = () => request === exifRequestRef.current;
    const sameWorkspace = () => active() && useMtkStore.getState().imageDir[`${isp}|${imageTabIdx}`]?.dir === dir;
    const controller = new AbortController();
    exifProgressControllerRef.current = controller;
    exifParsingRef.current = true;
    setExifParsing(true);
    setExifProgress({ stage: "QUEUED", completed: 0, total: 0 });
    try {
      const { summary } = await replaceWorkspaceImageMetadata(isp, imageTabIdx, [],
        (progress) => { if (sameWorkspace()) setExifProgress(progress); }, workspaceKey, controller.signal);
      if (sameWorkspace()) onNotice({ kind: summary.failed ? "error" : summary.unavailable || summary.partial ? "info" : "success",
        title: t("image_exif.native.completed"), detail: t("image_exif.native.summary", { ...summary }) });
    } catch (error) {
      if (sameWorkspace()) onNotice({ kind: "error", title: t("image_exif.native.failed"),
        detail: error instanceof ImageExifTaskError ? t(`image_exif.error.${error.code}`) : String(error) });
    } finally {
      controller.abort();
      if (exifProgressControllerRef.current === controller) exifProgressControllerRef.current = null;
      if (active()) { exifParsingRef.current = false; setExifParsing(false); setExifProgress(null); }
    }
  };
  const currentExifParsing = exifParsing && exifDirectoryRef.current === imageDir.dir;
  const metadataProgress = imageDir.metadataPreparing ? imageDir.preparationProgress : currentExifParsing ? exifProgress : null;

  const visual   = useIsp7sVisualStore((s) => s.visual);

  useEffect(() => {
    let cancelled = false;
    isp7sSchemaPromise ??= getIsp7sSchema();
    isp7sSchemaPromise
      .then((s) => { if (!cancelled) setSchema(s); })
      .catch((e) => { isp7sSchemaPromise = null; if (!cancelled) setErr(String(e)); });
    return () => { cancelled = true; };
  }, []);

  /* Image switching is driven by TablePane row clicks; folder selection also
   * lives in the image-list card. */
  const onPickImage = async (idx: number, options?: { preserveHeatmapSelection?: boolean }) => {
    if (idx < 0 || idx >= imageDir.entries.length) return;
    const selectedEntry = imageDir.entries[idx];
    session.imageDir = imageDir.dir;
    session.imagePath = selectedEntry.jpg_path;
    session.imageScrollPath = selectedEntry.jpg_path;
    const imageDirKey = `${isp}|${imageTabIdx}`;
    setImageSelection(workspaceKey, selectedEntry.jpg_path);
    void publishImageSelection(selectedEntry.jpg_path).catch((error) =>
      console.debug("publish image sync selection failed", error),
    );
    if (selectionSyncEnabled && pairedWorkspaceKey) {
      setImageSelection(pairedWorkspaceKey, selectedEntry.jpg_path);
      syncPairedScroll(selectedEntry.jpg_path, session.imageScroll);
    }
    const selectionIsCurrent = () => {
      const latest = useMtkStore.getState();
      const current = latest.imageDir[imageDirKey];
      return current?.loadRevision === selectionRevision && current.dir === imageDir.dir && current.current === idx
        && current.entries[idx]?.jpg_path === selectedEntry.jpg_path;
    };
    // 普通点击图片时清除热力图筛选；标题栏的上一张/下一张导航会显式保留
    // 当前命中集合，避免切换当前图片时把多选状态一并清空。
    if (!options?.preserveHeatmapSelection) setHeatmapSelection(null);
    const cachedToml = session.selectedToml?.dir === imageDir.dir
      && session.selectedToml.path === selectedEntry.toml_path
      && session.selectedToml.revision === imageDataRevision
      ? session.selectedToml.data : null;
    setImageDir(isp, imageTabIdx, {
      current: idx, tomlData: cachedToml ?? {}, status: cachedToml ? "done" : "loading", message: null,
    });
    const selectionRevision = useMtkStore.getState().imageDir[imageDirKey].loadRevision;
    if (cachedToml) return;
    try {
      const tomlData = await readSelectedToml(selectedEntry.toml_path);
      if (!selectionIsCurrent()) return;
      session.selectedToml = { dir: imageDir.dir ?? "", path: selectedEntry.toml_path, revision: imageDataRevision, data: tomlData };
      setImageDir(isp, imageTabIdx, {
        tomlData, status: "done",
        message: `当前 ${imageDir.entries[idx].name}`,
      });
    } catch {
      if (!selectionIsCurrent()) return;
      setImageDir(isp, imageTabIdx, {
        tomlData: {},
        status: "done",
        message: t("image_sync.current_without_toml", { name: imageDir.entries[idx].name }),
      });
    }
  };

  const onSelectHeatmapImages = (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => {
    const currentPaths = heatmapSelection?.entries === imageDir.entries ? heatmapSelection.paths : [];
    const nextPaths = new Set(currentPaths);
    const matchingPaths = new Set(paths);
    if (options?.toggle) {
      for (const path of matchingPaths) {
        if (nextPaths.has(path)) nextPaths.delete(path);
        else nextPaths.add(path);
      }
    } else {
      nextPaths.clear();
      matchingPaths.forEach((path) => nextPaths.add(path));
    }
    const selected = imageDir.entries.filter((entry) => nextPaths.has(entry.toml_path));
    if (options?.focusPath) {
      const focusIndex = selected.findIndex((entry) => entry.toml_path === options.focusPath);
      if (focusIndex > 0) selected.unshift(selected.splice(focusIndex, 1)[0]);
    }
    if (selected.length > 0) {
      const firstIndex = imageDir.entries.indexOf(selected[0]);
      void onPickImage(firstIndex, { preserveHeatmapSelection: true });
    }
    setHeatmapSelection({ entries: imageDir.entries, paths: selected.map((entry) => entry.toml_path) });
  };
  const selectedHeatmapPaths = heatmapSelection?.entries === imageDir.entries ? heatmapSelection.paths : [];
  const filteredHeatmapPaths = visibleHeatmapPaths?.entries === imageDir.entries ? visibleHeatmapPaths.paths : null;
  const handleVisibleHeatmapPathsChange = useCallback((entries: ImageEntry[], paths: string[] | null) => {
    setVisibleHeatmapPaths((current) => {
      if (current?.entries === entries && current.paths === paths) return current;
      if (current?.entries === entries && current.paths && paths && current.paths.length === paths.length
        && current.paths.every((path, index) => path === paths[index])) return current;
      return { entries, paths };
    });
  }, []);

  const handleImageSearch = async () => {
    const query = imageSearchQuery.trim();
    if (!query) {
      setImageSearchError(null);
      return;
    }

    let pattern: RegExp;
    try {
      pattern = new RegExp(query, "i");
    } catch {
      setImageSearchError("正则表达式无效");
      return;
    }
    const matchIndex = imageDir.entries.findIndex((entry) => {
      const fileName = entry.jpg_path.split(/[\\/]/).filter(Boolean).pop() ?? entry.name;
      return pattern.test(entry.name) || pattern.test(fileName);
    });
    if (matchIndex < 0) {
      setImageSearchError("未找到匹配图片");
      return;
    }

    const matched = imageDir.entries[matchIndex];
    const fileName = matched.jpg_path.split(/[\\/]/).filter(Boolean).pop() ?? matched.name;
    setImageSearchQuery(fileName);
    setImageSearchError(null);
    await onPickImage(matchIndex);
  };

  const workspaceRatios = useMemo(() => {
    const values = visual.workspace_column_ratios ?? [];
    return values.every((value) => Number.isFinite(value) && value >= 0) && values.some((value) => value > 0)
      ? values : [67, 33];
  }, [visual.workspace_column_ratios]);
  const sourceColumnSize = Math.min(70, Math.max(24, workspaceRatios[workspaceRatios.length - 1] ?? 33));
  const detailsSize = Number.isFinite(visual.workspace_details_ratio)
    ? Math.min(70, Math.max(DETAILS_MIN_SIZE, visual.workspace_details_ratio))
    : DETAILS_DEFAULT_SIZE;
  const detailsPanelRef = useRef<ImperativePanelHandle | null>(null);
  const detailsShowButtonRef = useRef<HTMLButtonElement | null>(null);
  const focusAfterDetailsCollapseRef = useRef(false);
  const { transitioning: detailsTransitioning, motion: detailsMotion, collapse: collapseDetails, expand: expandDetails, onTransitionEnd: onDetailsTransitionEnd } = usePanelCollapseTransition();
  useLayoutEffect(() => {
    if (visual.table_collapsed && !detailsTransitioning && focusAfterDetailsCollapseRef.current) {
      focusAfterDetailsCollapseRef.current = false;
      detailsShowButtonRef.current?.focus();
    }
  }, [visual.table_collapsed, detailsTransitioning]);
  const hideDetailsPanel = useCallback(() => {
    const panel = detailsPanelRef.current;
    if (!panel) return;
    const size = panel.getSize();
    if (size >= DETAILS_MIN_SIZE) patchVis({ workspace_details_ratio: size });
    focusAfterDetailsCollapseRef.current = true;
    collapseDetails(() => panel.collapse());
  }, [collapseDetails, patchVis]);
  const setPreviewMode = useCallback((m: Isp7sPreviewMode) => patchVis({ preview_mode: m }), [patchVis]);
  const handleNormalPreviewMode = useCallback((mode: Isp7sPreviewMode) => {
    setPreviewMode(mode);
  }, [setPreviewMode]);
  const handleTonePreviewMode = useCallback((mode: Isp7sPreviewMode) => {
    patchVis({ tone_preview_mode: mode === "param_map" ? "param_map" : "chart_map" });
  }, [patchVis]);
  const handleDetailsTabChange = useCallback((tab: DetailsTab) => {
    if (session.detailsTab === tab) return;
    void runSourceNavigation(() => {
      session.detailsTab = tab;
      setDetailsTab(tab);
      if (tab === "exif" || tab === "bcompare") patchVis({ workspace_details_tab: tab });
    });
  }, [session, patchVis]);

  if (err) {
    return (
      <div className="m-4 rounded-md border p-4 text-sm"
           style={{
             background: "var(--colorPaletteRedBackground1)",
             borderColor:"var(--colorPaletteRedBorder1)",
             color:      "var(--colorPaletteRedForeground1)",
           }}>
        无法加载 Isp7s.toml：{err}
      </div>
    );
  }
  if (!schema) {
    return (
      <div className="p-4 text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
        加载 Isp7s schema…
      </div>
    );
  }

  /* ── Table panel — wraps TablePane in standard padding. ── */
  const renderTablePanel = (onHide: () => void) => (
    <div className="h-full w-full min-w-0">
      <Suspense fallback={<PaneFallback label="正在加载图片列表..." />}>
        <TablePane
          onHide={onHide}
          schema={schema}
          toneMode={toneMode}
          filePath={filePath}
          cppImportRevision={cppImportRevision}
          calculatorSourcePath={calculatorSourcePath}
          entries={imageDir.entries}
          current={currentIndex}
          selectedHeatmapPaths={selectedHeatmapPaths}
          onSelectHeatmapImages={onSelectHeatmapImages}
          onVisibleHeatmapPathsChange={handleVisibleHeatmapPathsChange}
          imageDir={imageDir.dir}
          imageDataRevision={imageDataRevision}
          scrollPosition={session.imageDir === imageDir.dir
            && session.imageScrollPath === currentEntry?.jpg_path ? session.imageScroll : null}
          onScrollPositionChange={(position) => {
            session.imageScroll = position;
            session.imageScrollPath = currentEntry?.jpg_path ?? null;
            if (pairedWorkspaceKey && currentEntry?.jpg_path
              && useMtkStore.getState().imageSelection[pairedWorkspaceKey] === currentEntry.jpg_path) {
              syncPairedScroll(currentEntry.jpg_path, position);
            }
          }}
          exifParsing={currentExifParsing || imageDir.metadataPreparing}
          onParseExif={() => void handleReplaceExif()}
          onReplaceExif={() => void handleReplaceExif()}
          metadataProgress={metadataProgress}
          onNotice={onNotice}
          onPickImage={onPickImage}
          onImageDirChange={onImageDirChange}
          selectionSyncEnabled={selectionSyncEnabled}
          onSelectionSyncChange={(enabled) => {
            setSelectionSyncEnabled(enabled);
            if (enabled && currentEntry && pairedWorkspaceKey) {
              setImageSelection(pairedWorkspaceKey, currentEntry.jpg_path);
              syncPairedScroll(currentEntry.jpg_path, session.imageScroll, true);
            }
          }}
          imageSearchQuery={imageSearchQuery}
          imageSearchError={imageSearchError}
          onImageSearchQueryChange={(value) => {
            setImageSearchQuery(value);
            if (imageSearchError) setImageSearchError(null);
          }}
          onImageSearch={() => void handleImageSearch()}
        />
      </Suspense>
    </div>
  );

  /* ── Final layout ── */
  const renderSourceCodePanel = (onHide: () => void) => (
    <div className="h-full w-full min-w-0">
      <Suspense fallback={<PaneFallback label="正在加载源代码卡片..." />}>
        <ImagePane
          onSourceJumpHandled={clearComparisonJump}
          sourceJumpRequest={!tonePage ? comparisonJump : null}
          tonePage={tonePage}
          toneGroupTab={toneTab}
          onToneTabChange={onToneTabChange}
          parameterHeaders={parameterHeaders}
          paramIdTable={paramIdTable}
          parameterDbPath={parameterDbPath}
          onNotice={onNotice}
          selectedParamId={selectedParamId}
          onParamIdChange={paramMatch.selectManual}
          paramMatchStatus={paramMatch.status}
          onRetryParamMatch={paramMatch.retryMatch}
          onHide={onHide}
          key={`${filePath ?? ""}|${cppImportRevision}`}
          toneMode={toneMode}
          toneParsed={toneParsed}
          caLtmParsed={caLtmParsed}
          caLtmPath={caLtmPath}
          caLtmRevision={caLtmRevision}
          caLtmStatus={caLtmStatus}
          caLtmMessage={caLtmMessage}
          importRevision={cppImportRevision}
          mode={tonePage ? tonePreviewMode : toneMode ? visual.tone_preview_mode ?? "chart_map"
            : visual.preview_mode === "param_map" ? "param_map" : "chart_map"}
          onMode={tonePage || toneMode ? handleTonePreviewMode : handleNormalPreviewMode}
          filePath={filePath ?? ""}
          onCppPathChange={onCppPathChange}
          schema={schema}
          entry={currentEntry}
          entries={imageDir.entries}
          imageDataRevision={imageDataRevision}
          visibleHeatmapPaths={filteredHeatmapPaths}
          selectedHeatmapPaths={selectedHeatmapPaths}
          tomlData={selectedTomlData}
          imageDataPending={selectedTomlPending}
          onSelectHeatmapImages={onSelectHeatmapImages}
          onCalculatorSourcePathChange={setCalculatorSourcePath}
          onSourceEditorBindingChange={setSourceEditorBinding}
          scrollSession={session}
        />
      </Suspense>
    </div>
  );

  const updateSourceColumnSize = (size: number) => {
    const nextSourceSize = Math.min(70, Math.max(24, size));
    if (Math.abs(nextSourceSize - sourceColumnSize) < 0.05) return;
    patchVis({ workspace_column_ratios: [100 - nextSourceSize, nextSourceSize] });
  };

  if (toneMode) {
    return (
      <div ref={workspaceRootRef} className="flex h-full w-full min-w-0 flex-col">
        <WorkspaceColumns session={session} sourceSize={session.toneSourceSize}
          onSourceSizeChange={(size) => { session.toneSourceSize = size; }}
          dividerId={WORKSPACE_DIVIDER_ID}
          renderSource={renderSourceCodePanel}
          renderImages={(hide) => (
            <div ref={workspaceLeftRef} className="h-full w-full min-w-0">
              <PanelGroup direction="vertical" className="h-full w-full min-w-0">
                <Panel defaultSize={100 - session.toneLceSize} minSize={25} className="min-h-0 overflow-hidden">
                  {renderTablePanel(hide)}
                </Panel>
                <ResizeHandle direction="vertical" size={CARD_GAP_PX} />
                <Panel defaultSize={session.toneLceSize} minSize={25} className="min-h-0 overflow-hidden" onResize={(size) => {
                  if (Number.isFinite(size) && size >= 25 && size <= 75) session.toneLceSize = size;
                }}>
                  <DetailsPanel
                    toneMode
                    detailsTab={detailsTab}
                    onTabChange={handleDetailsTabChange}
                    session={session}
                    schema={schema}
                    tomlData={selectedTomlData}
                    tomlPath={currentEntry?.toml_path ?? null}
                    imageEntries={imageDir.entries}
                    imageDataRevision={imageDataRevision}
                    filePath={comparisonPath}
                    cppImportRevision={comparisonRevision}
                    onComparisonJump={onComparisonJump}
                    sourceEditorBinding={toneMode && detailsTab === "bcompare" ? sourceEditorBinding : null}
                  />
                </Panel>
              </PanelGroup>
            </div>
          )} />
      </div>
    );
  }

  return (
    <div ref={workspaceRootRef} className="flex h-full w-full min-w-0 flex-col">
    <WorkspaceColumns session={session} sourceSize={sourceColumnSize}
      savedSide={visual.workspace_hidden_side === "source" || visual.workspace_hidden_side === "images" ? visual.workspace_hidden_side : null}
      onSideChange={side => patchVis({ workspace_hidden_side: side })}
      onSourceSizeChange={updateSourceColumnSize}
      dividerId={WORKSPACE_DIVIDER_ID}
      renderSource={renderSourceCodePanel}
      renderImages={(hide) => (
        <div ref={workspaceLeftRef} className="relative h-full w-full min-w-0">
          <PanelGroup direction="vertical" className="h-full w-full min-w-0">
            <Panel defaultSize={visual.table_collapsed ? 100 : 100 - detailsSize} minSize={30}
              className={detailsTransitioning ? "transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none" : undefined}>
              {renderTablePanel(hide)}
            </Panel>
            <ResizeHandle direction="vertical" size={visual.table_collapsed ? 0 : CARD_GAP_PX}
              className={`overflow-hidden ${detailsTransitioning ? "transition-[height] duration-300 ease-out motion-reduce:transition-none" : ""}`} />
            <Panel ref={detailsPanelRef} defaultSize={visual.table_collapsed ? 0 : detailsSize} minSize={DETAILS_MIN_SIZE}
              className={detailsTransitioning ? "transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none" : undefined}
              onTransitionEnd={onDetailsTransitionEnd}
              collapsible collapsedSize={0} onCollapse={() => patchVis({ table_collapsed: true })}
              onExpand={() => patchVis({ table_collapsed: false })}
              onResize={(size) => { if (size >= DETAILS_MIN_SIZE && Math.abs(size - detailsSize) > 0.05) patchVis({ workspace_details_ratio: size }); }}>
              {(!visual.table_collapsed || detailsTransitioning) && <div className="h-full w-full min-h-0" style={panelMotionStyle(detailsMotion, "bottom")}>
                <DetailsPanel
                toneMode={false}
                detailsTab={detailsTab}
                onTabChange={handleDetailsTabChange}
                onHide={hideDetailsPanel}
                session={session}
                schema={schema}
                tomlData={selectedTomlData}
                tomlPath={currentEntry?.toml_path ?? null}
                imageEntries={imageDir.entries}
                imageDataRevision={imageDataRevision}
                filePath={comparisonPath}
                cppImportRevision={comparisonRevision}
                onComparisonJump={onComparisonJump}
                sourceEditorBinding={toneMode && detailsTab === "bcompare" ? sourceEditorBinding : null}
                />
              </div>}
            </Panel>
          </PanelGroup>
          {visual.table_collapsed && (!detailsTransitioning || detailsMotion === "expanding") && <Button ref={detailsShowButtonRef} size="small" appearance="subtle"
            title="显示图片详情卡片" aria-label="显示图片详情卡片"
            onClick={() => expandDetails(() => detailsPanelRef.current?.expand(detailsSize))}
            icon={<PanelBottomExpand20Regular />}
            className="absolute bottom-1 left-1/2 z-20 -translate-x-1/2"
            style={{ width: 28, minWidth: 28, height: 28, padding: 0, border: "1px solid var(--colorNeutralStroke2)",
              borderRadius: 8, background: "var(--colorNeutralBackground1)", color: "var(--colorBrandForeground1)" }} />}
        </div>
      )} />
    </div>
  );

}

interface DetailsPanelProps {
  toneMode?: boolean;
  detailsTab: DetailsTab;
  onTabChange: (tab: DetailsTab) => void;
  onHide?: () => void;
  session: WorkspaceSession;
  schema: Isp7sSchemaRoot;
  tomlData: Record<string, string>;
  tomlPath: string | null;
  imageEntries: readonly ImageEntry[];
  imageDataRevision: number;
  filePath: string | null;
  cppImportRevision: number;
  onComparisonJump: Isp7sSourceEditorBinding["onSourceJump"];
  sourceEditorBinding: Isp7sSourceEditorBinding | null;
}

/**
 * The detail sheet is deliberately isolated from the image list workspace.
 * Image scanning, progress updates and splitter movement should not cause a
 * large table subtree to render again when its input data has not changed.
 */
const DetailsPanel = memo(function DetailsPanel({
  toneMode,
  detailsTab,
  onTabChange,
  onHide,
  session,
  schema,
  tomlData,
  tomlPath,
  imageEntries,
  imageDataRevision,
  filePath,
  cppImportRevision,
  sourceEditorBinding,
  onComparisonJump,
}: DetailsPanelProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  // The panel is intentionally mounted only while expanded. Restoring here
  // makes a collapse/expand cycle restore the saved scroll position as soon as
  // the selected table has mounted, without keeping an observer alive while
  // the panel is hidden.
  useLayoutEffect(() => {
    const saved = session.detailsScroll[detailsTab];
    if (!saved || detailsTab === "bcompare" || detailsTab === "tone_cpp") return;
    const body = bodyRef.current;
    if (!body) return;
    let frame: number | null = null;
    let timeout: number | null = null;
    let finished = false;
    const restore = () => {
      const scroller = body.querySelector<HTMLElement>(".isp7s-normal-sheet-viewport, [data-isp7s-details-scroll]");
      if (!scroller) return false;
      finished = true;
      frame = window.requestAnimationFrame(() => {
        scroller.scrollTop = saved.top;
        scroller.scrollLeft = saved.left;
      });
      return true;
    };
    const observer = new MutationObserver(() => {
      if (restore()) observer.disconnect();
    });
    if (!restore()) {
      observer.observe(body, { childList: true, subtree: true });
      timeout = window.setTimeout(() => {
        if (!finished) observer.disconnect();
      }, 3000);
    }
    return () => {
      observer.disconnect();
      if (timeout !== null) window.clearTimeout(timeout);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [detailsTab, session, schema]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden"
         style={{ background: "var(--colorNeutralBackground1)", border: "1px solid var(--colorNeutralStroke2)", borderRadius: "8px 8px 0 0" }}>
      <div className="flex h-8 shrink-0 items-stretch px-2"
           style={{ background: "var(--colorNeutralBackground2)", borderBottom: "1px solid var(--colorNeutralStroke2)" }}>
        {(toneMode ? TONE_DETAILS_TABS : AE_DETAILS_TABS).map((tab) => {
          const active = detailsTab === tab.id;
          return <button key={tab.id} type="button" role="tab" aria-selected={active} data-source-input-barrier
            onClick={() => onTabChange(tab.id)}
            className="px-3 text-xs transition-colors"
            style={{ color: active ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForeground3)", background: active ? "var(--colorNeutralBackground1)" : "transparent", border: 0, borderBottom: active ? "2px solid var(--colorBrandStroke1)" : "2px solid transparent", fontWeight: active ? 600 : 400 }}>
            {tab.label}
          </button>;
        })}
        {onHide && <div className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center">
          <WorkspaceHideButton side="details" onHide={onHide} />
        </div>}
      </div>
      <div ref={bodyRef} className="min-h-0 flex-1 overflow-hidden"
           onScrollCapture={(event) => {
             const target = event.target;
             if (target instanceof HTMLElement && target !== bodyRef.current) {
               session.detailsScroll[detailsTab] = { top: target.scrollTop, left: target.scrollLeft };
             }
           }}>

        {detailsTab === "exif" && <ExifTable tomlPath={tomlPath} revision={imageDataRevision} dataset={imageEntries} />}
        {detailsTab === "bcompare" && (toneMode ? <ParaCheckMode filePath={filePath ?? ""} schema={schema} tomlData={tomlData}
          toneMode
          sourceEditor={sourceEditorBinding?.filePath === filePath && sourceEditorBinding.importRevision === cppImportRevision ? sourceEditorBinding : null} />
          : <AeParameterCompare filePath={filePath ?? ""} importRevision={cppImportRevision} schema={schema} tomlData={tomlData} onSourceJump={onComparisonJump} />)}
      </div>
    </div>
  );
});

function PaneFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center text-xs"
         style={{ color: "var(--colorNeutralForeground3)" }}>
      {label}
    </div>
  );
}
