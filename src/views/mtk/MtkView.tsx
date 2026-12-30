import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { runSourceNavigation } from "@/services/sourceTransitions";

import { parseCppFile } from "@/ipc/cppParser";
import { isFile } from "@/ipc/shell";
import { prepareWorkspaceImageDirectory, ImageExifTaskError } from "@/services/imageExifService";
import { useTranslation } from "react-i18next";
import { flushStateNow, saveStateSection } from "@/ipc/stateIo";
import { useMtkStore } from "@/stores/mtkStore";
import { Toast, type ToastKind } from "@/components/common/Toast";

import { ISP_LIST, ISP_TABS } from "@/features/mtk/config/ispTabs";
import type { IspId } from "@/features/mtk/model/isp";
import { IspSelectBar } from "./IspSelectBar";
import { Isp7sSelectBar } from "./isp7s/Isp7sSelectBar";
import { useToneParameterDirectory } from "./isp7s/useToneParameterDirectory";
import { useAeParameterDirectory } from "./isp7s/useAeParameterDirectory";
import { isDebugParserExecutable } from "./debugParserPath";

const Isp7sAeVisual = lazy(() => import("./isp7s/Isp7sAeVisual").then(({ Isp7sAeVisual }) => ({ default: Isp7sAeVisual })));
const Isp6sAeVisual = lazy(() => import("./isp6s/Isp6sAeVisual").then(({ Isp6sAeVisual }) => ({ default: Isp6sAeVisual })));

/**
 * MTK platform view.
 *
 * Layout:
 *   ┌─ IspSelectBar:  [ISP6S ▼]  AE Basic | ToneMap | …
 *   ├─ MtkPickerBar:  [🖼 图片文件夹][⇿][📄 参数文件]
 *   └─ Body: TablePane on top (image loaded) | Cards + ImagePane LR (parsed)
 */
export function MtkView() {
  const { t } = useTranslation();
  const mtk            = useMtkStore((s) => s.mtk);
  const setCurrentIsp  = useMtkStore((s) => s.setCurrentIsp);
  const setCurrentTab  = useMtkStore((s) => s.setCurrentTab);
  const setInnerSplit  = useMtkStore((s) => s.setInnerSplit);
  const aeParameters = useAeParameterDirectory(ISP_LIST[mtk.current_isp]?.id === "ISP7S" && mtk.current_tab <= 1);
  const tonePage = ISP_LIST[mtk.current_isp]?.id === "ISP7S" && mtk.current_tab === 1;
  const toneDirectory = useToneParameterDirectory(tonePage);
  const aeDirectory = tonePage ? toneDirectory : aeParameters;
  const debugParserPath = useMtkStore((s) => s.debugParserPath);
  const setDebugParserPath = useMtkStore((s) => s.setDebugParserPath);
  const setCppPath = useMtkStore((s) => s.setCppPath);
  const restoredCppPaths = useRef<Record<string, string>>({});
  const restoredParserPath = useRef<string | null>(null);
  const cppRequestIds = useRef<Record<string, number>>({});
  const parserRequestId = useRef(0);
  const imageRequestId = useRef(0);

  const ispIdx = Math.max(0, Math.min(mtk.current_isp, ISP_LIST.length - 1));
  const ispId: IspId = ISP_LIST[ispIdx].id;
  const tabs   = ISP_TABS[ispId];
  const tabIdx = Math.max(0, Math.min(mtk.current_tab, tabs.length - 1));
  const tab    = tabs[tabIdx];
  const key    = `${ispId}|${tabIdx}`;
  const imageTabIdx = (ispId === "ISP6S" || ispId === "ISP7S") && (tabIdx === 0 || tabIdx === 1) ? 0 : tabIdx;
  const imageKey = `${ispId}|${imageTabIdx}`;

  useEffect(() => () => {
    for (const key of Object.keys(cppRequestIds.current)) cppRequestIds.current[key] += 1;
    restoredCppPaths.current = {};
  }, []);
  useEffect(() => () => { parserRequestId.current += 1; }, []);
  // Import preparation is shared service work. Only view-local notices are
  // invalidated by navigation; switching AE/Tone must not cancel its refresh.
  useEffect(() => () => { imageRequestId.current += 1; }, [imageKey]);

  const importsEntry = useMtkStore((s) => s.imports[key]);
  const caLtmImport = useMtkStore((s) => s.imports["ISP6S|CA-LTM"]);
  const imports = importsEntry ?? { filePath: null, parsed: null, revision: 0, status: "idle" as const, message: null };
  const setImport = useMtkStore((s) => s.setImport);

  const [toast, setToast] = useState<{
    kind: ToastKind;
    title: string;
    detail?: string;
    duration?: number;
  } | null>(null);
  const workspaceDividerXRef = useRef<number | null>(null);
  const alignWorkspaceDividerRef = useRef<((x: number) => void) | null>(null);
  const registerWorkspaceDividerAlign = useCallback((align: ((x: number) => void) | null) => {
    alignWorkspaceDividerRef.current = align;
    if (align && workspaceDividerXRef.current !== null) align(workspaceDividerXRef.current);
  }, []);
  const reportWorkspaceDivider = useCallback((x: number) => {
    if (workspaceDividerXRef.current !== null && Math.abs(workspaceDividerXRef.current - x) < 0.5) return;
    workspaceDividerXRef.current = x;
    alignWorkspaceDividerRef.current?.(x);
  }, []);

  const importCppPath = useCallback(async (path: string, targetIsp: IspId, targetTab: number | "CA-LTM") => {
    const importKey = `${targetIsp}|${targetTab}`;
    let requestId = 0;
    if (!await runSourceNavigation(() => {
      requestId = cppRequestIds.current[importKey] = (cppRequestIds.current[importKey] ?? 0) + 1;
      restoredCppPaths.current[importKey] = path;
      setCppPath(path, targetIsp, targetTab);
      setImport(targetIsp, targetTab, { filePath: path, parsed: null, status: "parsing", message: null });
    })) return;
    try {
      if (!(await isFile(path))) {
        if (requestId === cppRequestIds.current[importKey]) {
          setImport(targetIsp, targetTab, { status: "error", message: "参数文件不存在" });
          setToast({ kind: "error", title: "参数文件不存在", detail: path });
        }
        return;
      }
      if (requestId !== cppRequestIds.current[importKey]) return;
      const result = await parseCppFile(path);
      if (requestId !== cppRequestIds.current[importKey]) return;
      setImport(targetIsp, targetTab, {
        parsed:  result,
        revision: (useMtkStore.getState().imports[importKey]?.revision ?? 0) + 1,
        status:  "done",
        message: null,
      });
      setToast({
        kind:  "success",
        title: "解析完成",
        detail: `${result.fields.length} 字段 / ${result.comments.length} 注释`,
      });
    } catch (err) {
      if (requestId !== cppRequestIds.current[importKey]) return;
      const msg = err instanceof Error ? err.message : String(err);
      setImport(targetIsp, targetTab, { filePath: path, parsed: null, status: "error", message: msg });
      setToast({ kind: "error", title: "解析失败", detail: msg });
    }
  }, [setCppPath, setImport]);
  const onCppPathChange = useCallback((path: string) => {
    void importCppPath(path, ispId, tabIdx);
  }, [importCppPath, ispId, tabIdx]);
  const onCaLtmPathChange = useCallback((path: string) => {
    void importCppPath(path, "ISP6S", "CA-LTM");
  }, [importCppPath]);

  const onDebugParserPathChange = useCallback(async (path: string) => {
    const requestId = ++parserRequestId.current;
    if (!isDebugParserExecutable(path)) {
      setToast({ kind: "error", title: "请选择 DebugParser.exe", detail: path });
      return;
    }
    restoredParserPath.current = path;
    setDebugParserPath(path);
    try {
      await saveStateSection("mtk", useMtkStore.getState().mtk);
      await flushStateNow();
    } catch (error) {
      if (requestId === parserRequestId.current) {
        setToast({ kind: "error", title: "DP解析工具路径", detail: String(error) });
      }
      return;
    }
    if (requestId !== parserRequestId.current) return;
    try {
      if (!(await isFile(path))) {
        if (requestId === parserRequestId.current) setToast({ kind: "error", title: "DP 解析工具不存在", detail: path });
        return;
      }
      if (requestId !== parserRequestId.current) return;
    } catch (error) {
      if (requestId === parserRequestId.current) setToast({ kind: "error", title: "检查 DP 解析工具失败", detail: String(error) });
    }
  }, [setDebugParserPath]);

  useEffect(() => {
    const paths = { ...mtk.cpp_paths };
    if (mtk.cpp_path && !paths["ISP6S|0"]) paths["ISP6S|0"] = mtk.cpp_path;
    for (const [savedKey, path] of Object.entries(paths)) {
      const [savedIsp, savedTab] = savedKey.split("|");
      if (savedIsp === "ISP7S" && (savedTab === "0" || savedTab === "1")) continue;
      const savedTabIdx = savedIsp === "ISP6S" && savedTab === "CA-LTM" ? "CA-LTM" : Number(savedTab);
      if (!path || !(savedTabIdx === "CA-LTM" || ISP_TABS[savedIsp as IspId]?.[savedTabIdx]?.fileHint)
        || restoredCppPaths.current[savedKey] === path) continue;
      restoredCppPaths.current[savedKey] = path;
      const requestId = cppRequestIds.current[savedKey] = (cppRequestIds.current[savedKey] ?? 0) + 1;
      const currentImport = useMtkStore.getState().imports[savedKey];
      // Terminal results survive route remounts in the store. Failed restores
      // should notify once per session, not retry every time MTK is reopened.
      // Explicit file selection still calls importCppPath and can retry.
      if (currentImport?.filePath === path && (currentImport.status === "done" || currentImport.status === "error")) continue;
      setImport(savedIsp as IspId, savedTabIdx, { filePath: path, parsed: null, status: "parsing", message: null });
      void isFile(path).then(async (valid) => {
        if (requestId !== cppRequestIds.current[savedKey]) return;
        if (!valid) {
          setImport(savedIsp as IspId, savedTabIdx, { status: "error", message: "参数文件不存在" });
          setToast({ kind: "error", title: "上次的参数文件暂时不可用", detail: path });
          return;
        }
        try {
          const parsed = await parseCppFile(path);
          if (requestId !== cppRequestIds.current[savedKey]) return;
          setImport(savedIsp as IspId, savedTabIdx, {
            parsed, revision: (useMtkStore.getState().imports[savedKey]?.revision ?? 0) + 1,
            status: "done", message: null,
          });
        } catch (error) {
          if (requestId !== cppRequestIds.current[savedKey]) return;
          const message = error instanceof Error ? error.message : String(error);
          setImport(savedIsp as IspId, savedTabIdx, { status: "error", message });
          setToast({ kind: "error", title: "上次的参数文件无法加载", detail: message });
        }
      }).catch((error) => {
        if (requestId !== cppRequestIds.current[savedKey]) return;
        setImport(savedIsp as IspId, savedTabIdx, { status: "error", message: String(error) });
        setToast({ kind: "error", title: "检查参数文件失败", detail: String(error) });
      });
    }
  }, [mtk.cpp_path, mtk.cpp_paths, setImport]);

  useEffect(() => {
    if (ispId === "ISP7S") return;
    const path = mtk.debug_parser_path;
    if (!path || restoredParserPath.current === path) return;
    restoredParserPath.current = path;
    const requestId = ++parserRequestId.current;
    let cancelled = false;
    let completed = false;
    isFile(path).then((valid) => {
      if (cancelled || requestId !== parserRequestId.current) return;
      completed = true;
      if (!valid || !isDebugParserExecutable(path)) {
        setToast({ kind: "error", title: "上次的 DP 解析工具路径已失效", detail: path });
      }
    }).catch((error) => {
      if (!cancelled && requestId === parserRequestId.current) setToast({ kind: "error", title: "检查 DP 解析工具失败", detail: String(error) });
    });
    return () => {
      cancelled = true;
      if (!completed && restoredParserPath.current === path) restoredParserPath.current = null;
    };
  }, [ispId, mtk.debug_parser_path]);

  const onImageDirChange = useCallback(async (dir: string, selectedImage?: string | null) => {
    const requestId = ++imageRequestId.current;
    try {
      const { summary } = await prepareWorkspaceImageDirectory(ispId, imageTabIdx, dir, selectedImage);
      if (requestId !== imageRequestId.current || useMtkStore.getState().imageDir[`${ispId}|${imageTabIdx}`]?.dir !== dir) return;
      if (summary.total === 0) { setToast({ kind: "info", title: t("image_exif.error.empty") }); return; }
      if (summary.failed || summary.unavailable || summary.created || summary.replaced) {
        setToast({ kind: summary.failed ? "error" : summary.unavailable ? "info" : "success",
          title: t("image_exif.import.completed"), detail: t("image_exif.import.summary", { ...summary }) });
      }
    } catch (error) {
      if (requestId !== imageRequestId.current) return;
      setToast({ kind: "error", title: t("image_exif.import.failed"),
        detail: error instanceof ImageExifTaskError ? t(`image_exif.error.${error.code}`) : String(error) });
    }
  }, [ispId, imageTabIdx, t]);

  const savedImageDir = mtk.image_workspaces?.[imageKey]?.dir;
  useEffect(() => {
    if (!savedImageDir || useMtkStore.getState().imageDir[imageKey]?.dir === savedImageDir) return;
    const selected = useMtkStore.getState().mtk.image_workspaces?.[imageKey]?.selected_image;
    void onImageDirChange(savedImageDir, selected);
  }, [savedImageDir, imageKey, onImageDirChange]);

  const isIsp6sWorkspace = ispId === "ISP6S" && (tab.label === "AE Basic" || tab.label === "ToneMap");
  const parsedReady = Boolean(imports.parsed && imports.filePath);

  return (
    <div className="flex h-full w-full flex-col">
      {ispId === "ISP7S" ? <Isp7sSelectBar
        tabIdx={tabIdx} directory={aeDirectory.directory} loading={aeDirectory.loading}
        onDirectory={aeDirectory.importDirectory}
        onRegisterWorkspaceDividerAlign={registerWorkspaceDividerAlign}
        onIspChange={(id) => { void runSourceNavigation(() => setCurrentIsp(ISP_LIST.findIndex(item => item.id === id))); }}
        onTabChange={(index) => { void runSourceNavigation(() => setCurrentTab(index)); }}
      /> : <IspSelectBar
        isp={ispId}
        tabIdx={tabIdx}
        cppFileHint={tab.fileHint}
        cppPath={imports.filePath}
        debugParserPath={debugParserPath}
        caLtmPath={caLtmImport?.filePath ?? null}
        pickerRatios={mtk.inner_splitter}
        onRegisterWorkspaceDividerAlign={registerWorkspaceDividerAlign}
        onIspChange={(id) => { void runSourceNavigation(() => setCurrentIsp(ISP_LIST.findIndex((i) => i.id === id))); }}
        onTabChange={(index) => { void runSourceNavigation(() => setCurrentTab(index)); }}
        onCppPathChange={onCppPathChange}
        onDebugParserPathChange={onDebugParserPathChange}
        onCaLtmPathChange={onCaLtmPathChange}
        onPickerRatiosChange={setInnerSplit}
        onToast={setToast}
      />}
      {ispId === "ISP7S" && aeDirectory.error && <div role="alert" className="px-3 py-1 text-xs" style={{ color: "var(--colorPaletteRedForeground1)" }}>{t(tonePage ? "isp7s.tone_import_failed" : "isp7s.ae_import_failed")}: {t(aeDirectory.error, { defaultValue: aeDirectory.error })}</div>}

      {/* Placeholder tabs (ISP7S 三 channel, etc.) get a single-message body. */}
      {tab.fileHint === null ? (
        <div className="flex flex-1 items-center justify-center text-sm"
             style={{ color: "var(--colorNeutralForeground3)" }}>
          {tab.subtitle}（待开发）
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            {isIsp6sWorkspace ? (
              <Suspense fallback={<Hint hint="正在加载 ISP6S AE 可视化..." />}>
                <Isp6sAeVisual
                  key={`${ispId}|${tabIdx}`}
                  isp={ispId}
                  tabIdx={tabIdx}
                  filePath={imports.filePath}
                  parsed={parsedReady}
                  toneMode={tab.label === "ToneMap"}
                  toneParsed={tab.label === "ToneMap" ? imports.parsed : null}
                  caLtmParsed={tab.label === "ToneMap" ? caLtmImport?.parsed ?? null : null}
                  caLtmPath={tab.label === "ToneMap" ? caLtmImport?.filePath ?? null : null}
                  caLtmRevision={tab.label === "ToneMap" ? caLtmImport?.revision ?? 0 : 0}
                  caLtmStatus={tab.label === "ToneMap" ? caLtmImport?.status ?? "idle" : "idle"}
                  caLtmMessage={tab.label === "ToneMap" ? caLtmImport?.message ?? null : null}
                  cppImportRevision={imports.revision}
                  onImageDirChange={onImageDirChange}
                  onCppPathChange={onCppPathChange}
                  debugParserPath={debugParserPath}
                  onNotice={setToast}
                  onWorkspaceDividerChange={reportWorkspaceDivider}
                />
              </Suspense>
            ) : ispId === "ISP7S" && (tabIdx === 0 || tabIdx === 1) ? (
              <Suspense fallback={<Hint hint={t("isp7s.loading")} />}>
                <Isp7sAeVisual
                  key="ISP7S|0"
                  isp="ISP7S"
                  tabIdx={0}
                  tonePage={tonePage}
                  aeComparisonHeaders={aeParameters.headers}
                  aeComparisonRevision={aeParameters.revision}
                  toneTab={toneDirectory.tab}
                  onToneTabChange={toneDirectory.selectTab}
                  filePath={aeDirectory.selected?.path ?? null}
                  parsed={Boolean(aeDirectory.selected)}
                  cppImportRevision={aeDirectory.revision}
                  parameterHeaders={aeDirectory.headers}
                  paramIdTable={aeDirectory.catalogue?.param_id_table ?? null}
                  parameterDbPath={aeDirectory.catalogue?.parameter_db_path ?? null}
                  selectedParamId={aeDirectory.selected?.param_id ?? null}
                  onParamIdChange={aeDirectory.selectParam}
                  onImageDirChange={onImageDirChange}
                  onCppPathChange={aeDirectory.importDirectory}
                  onNotice={setToast}
                  onWorkspaceDividerChange={reportWorkspaceDivider}
                />
              </Suspense>
            ) : parsedReady ? (
              <ParsedSummary parsed={imports.parsed!} />
            ) : (
              <Hint hint={`选择 ${tab.fileHint} 开始`} />
            )}
          </div>
        </>
      )}

      {toast && (
        <Toast
          kind={toast.kind}
          title={toast.title}
          detail={toast.detail}
          duration={toast.duration ?? 3000}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}

function Hint({ hint }: { hint: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center text-sm"
         style={{ color: "var(--colorNeutralForeground3)" }}>
      {hint}
    </div>
  );
}

import type { ParseResult } from "@/types/cpp_parser";
function ParsedSummary({ parsed }: { parsed: ParseResult }) {
  return (
    <div className="mx-1 my-1 rounded-md border p-3 text-xs"
         style={{
           background:  "var(--colorNeutralBackground3)",
           borderColor: "var(--colorNeutralStroke2)",
           color:       "var(--colorNeutralForeground2)",
           fontFamily: "var(--luxe-font-monospace)",
         }}>
      <div>变量：{parsed.var_type} {parsed.var_name}</div>
      <div>路径：{parsed.file}</div>
      <div>字段：{parsed.fields.length}</div>
      <div>注释：{parsed.comments.length}</div>
      <div>头部：{parsed.includes.slice(0, 8).join(", ")}{parsed.includes.length > 8 ? " …" : ""}</div>
    </div>
  );
}
