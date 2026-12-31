import { useEffect, useMemo, useRef, useState } from "react";
import { cppGetFieldsAtPath } from "@/ipc/cppParser";
import { BRIGHT_TONE_THD_PATHS, buildCaeToneThdTable, brightToneThdSizePaths, type BrightToneThdTable, type BrightToneThdPaths } from "@/features/mtk/isp7s/ae/brightToneThd";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { caeThdPatch, jumpCaeThdCell, projectCaeThdSource, sameCaeThdDocument, type CaeThdSource, type CaeThdEditing } from "./caeThdEditing";

export async function loadCaeThdSource(resolvePath: string, paths: BrightToneThdPaths, origin?: CaeThdSource["origin"]) {
  const sizePaths = brightToneThdSizePaths(paths);
  const [bv, b2d, values, bvSize, b2dSize] = await Promise.all([
    cppGetFieldsAtPath(resolvePath, paths.bv), cppGetFieldsAtPath(resolvePath, paths.b2d), cppGetFieldsAtPath(resolvePath, paths.values),
    sizePaths ? cppGetFieldsAtPath(resolvePath, sizePaths.bv) : Promise.resolve([]),
    sizePaths ? cppGetFieldsAtPath(resolvePath, sizePaths.b2d) : Promise.resolve([]),
  ]);
  const sizes = { bv: bvSize ?? [], b2d: b2dSize ?? [] };
  const table = buildCaeToneThdTable(bv, b2d, values, paths, sizes);
  const ordered = (fields: CaeThdSource["fields"]["bv"]) => [...fields].sort((a, b) => Number(a.path.split(".").at(-1)) - Number(b.path.split(".").at(-1)));
  const source: CaeThdSource | null = table ? { table, paths, origin,
    fields: { bv: ordered(bv), b2d: ordered(b2d), values: ordered(values), sizes: [...sizes.bv, ...sizes.b2d] } } : null;
  return { table, source };
}

export async function loadBrightToneThdTable(resolvePath: string, paths: BrightToneThdPaths = BRIGHT_TONE_THD_PATHS): Promise<BrightToneThdTable | null> {
  return (await loadCaeThdSource(resolvePath, paths)).table;
}

/** Parser ownership stays with useSourceDraft; accepted table edits go to that same document. */
export function useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending, paths = BRIGHT_TONE_THD_PATHS, sourceEditor }: {
  filePath: string; resolvePath: string | null; sourceRevision: number; pending: boolean; paths?: BrightToneThdPaths;
  sourceEditor?: Isp7sSourceEditorBinding | null;
}) {
  const { bv, b2d, values } = paths;
  const sizePaths = brightToneThdSizePaths(paths);
  const pathKey = `${bv}|${b2d}|${values}|${sizePaths?.bv ?? ""}|${sizePaths?.b2d ?? ""}`;
  const editorRef = useRef(sourceEditor); editorRef.current = sourceEditor;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [snapshot, setSnapshot] = useState<{ filePath: string; resolvePath: string; sourceRevision: number; pathKey: string;
    table: BrightToneThdTable | null; source: CaeThdSource | null; error: string | null } | null>(null);
  const sessionId = sourceEditor?.sessionId, revision = sourceEditor?.revision, text = sourceEditor?.text, importRevision = sourceEditor?.importRevision;
  const source = snapshot?.filePath === filePath && snapshot.pathKey === pathKey ? snapshot.source : null;
  const projection = useMemo(() => source && sourceEditor ? projectCaeThdSource(source, sourceEditor) : null,
    [source, sessionId, revision, text, sourceEditor?.savedText, sourceEditor?.filePath, sourceEditor?.importRevision]);
  const reuseProjection = Boolean(projection && !snapshot?.error);
  useEffect(() => {
    // A proven literal-only update can reuse this table's fields. Keep both
    // the grid and its inputs mounted while the shared parser catches up.
    if (!filePath || !resolvePath || pending || reuseProjection) return;
    let active = true;
    const editor = editorRef.current;
    const origin = editor && editor.filePath === filePath && editor.resolveFilePath === resolvePath && editor.revision === sourceRevision
      ? { filePath, importRevision: editor.importRevision, sessionId: editor.sessionId, revision: editor.revision, text: editor.text } : undefined;
    void loadCaeThdSource(resolvePath, { bv, b2d, values }, origin).then(result => {
      if (active) setSnapshot({ filePath, resolvePath, sourceRevision, pathKey, ...result, error: null });
    }).catch(reason => {
      if (active) setSnapshot(previous => ({ filePath, resolvePath, sourceRevision, pathKey, table: null,
        source: editor && previous?.source && previous.pathKey === pathKey && sameCaeThdDocument(previous.source, editor) ? previous.source : null,
        error: reason instanceof Error && reason.message === "isp7s.hs_thd.invalid_table" ? reason.message : "isp7s.hs_thd.read_failed" }));
    });
    return () => { active = false; };
  }, [filePath, resolvePath, sourceRevision, pending, bv, b2d, values, pathKey, sessionId, revision, text, importRevision, reuseProjection]);
  const current = !pending && snapshot?.filePath === filePath && snapshot.resolvePath === resolvePath && snapshot.sourceRevision === sourceRevision && snapshot.pathKey === pathKey ? snapshot : null;
  const editing = useMemo<CaeThdEditing | null>(() => projection && source && sourceEditor && current?.error !== "isp7s.hs_thd.read_failed" ? {
    ...projection,
    commit: (target, value) => {
      const latest = editorRef.current;
      if (!mounted.current || !latest || latest.sessionId !== sourceEditor.sessionId || latest.revision !== sourceEditor.revision
        || latest.text !== sourceEditor.text || !sameCaeThdDocument(source, latest)) return false;
      const transaction = caeThdPatch(source, latest, target, value);
      return Boolean(transaction && latest.onPatch(transaction) === true);
    },
    jump: (target, label) => {
      const latest = editorRef.current;
      if (mounted.current && latest && sameCaeThdDocument(source, latest)) jumpCaeThdCell(source, latest, target, label);
    },
  } : null, [projection, source, sessionId, revision, text, current?.error]);
  return { table: current?.table ?? null, error: current?.error ?? null, editing,
    empty: Boolean(current && !current.table && !current.error),
    loading: Boolean(filePath && !editing && (!resolvePath || pending || !current)) };
}
