import { useEffect, useMemo, useRef, useState } from "react";
import type { FieldEntry } from "@/types/cpp_parser";
import { cppGetFieldsAtPath } from "@/ipc/cppParser";
import { brightToneNumber } from "@/features/mtk/isp7s/ae/brightToneThd";
import { MAX_TONE_GAIN_PATH, maxToneGainValues, type MaxToneGainPath } from "@/features/mtk/isp7s/ae/maxToneGain";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { sameNumericSourceStructure } from "./paraCheckSource";
import { caeSourceFieldPatch, jumpCaeSourceField, projectCaeSourceField, sameCaeThdDocument, type CaeSourceReference, type CaeGainEditing } from "./caeThdEditing";

const EMPTY_GAIN_VALUES: number[] = [];

type Snapshot = CaeSourceReference & {
  filePath: string; resolvePath: string; sourceRevision: number; gainPath: MaxToneGainPath;
  fields: FieldEntry[]; values: number[]; error: boolean;
};

/** One bounded source column, shareable across tables. The canonical draft is the only edit owner. */
export function useMaxToneGain({ enabled, filePath, resolvePath, sourceRevision, pending, sourceEditor, gainPath = MAX_TONE_GAIN_PATH }: {
  enabled: boolean; filePath: string; resolvePath: string | null; sourceRevision: number; pending: boolean;
  sourceEditor?: Isp7sSourceEditorBinding | null; gainPath?: MaxToneGainPath;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const snapshotRef = useRef(snapshot); snapshotRef.current = snapshot;
  const editorRef = useRef(sourceEditor); editorRef.current = sourceEditor;
  const pathRef = useRef(gainPath); pathRef.current = gainPath;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const sessionId = sourceEditor?.sessionId, revision = sourceEditor?.revision, text = sourceEditor?.text, importRevision = sourceEditor?.importRevision;
  const source = snapshot?.gainPath === gainPath && snapshot.filePath === filePath && sourceEditor && sameCaeThdDocument(snapshot, sourceEditor) ? snapshot : null;
  const projection = useMemo(() => {
    if (!source || !sourceEditor || source.error || !source.fields.length || !source.origin
      || !sameNumericSourceStructure(source.origin.text, sourceEditor.text)) return null;
    const cells = source.fields.map(field => projectCaeSourceField(source, sourceEditor, field));
    if (cells.some(cell => !cell)) return null;
    return { values: cells.map(cell => brightToneNumber(cell!.value)), dirty: cells.some(cell => cell!.dirty),
      cell: (index: number) => Number.isSafeInteger(index) && index >= 0 ? cells[index] ?? null : null };
  }, [source, sessionId, revision, text, sourceEditor?.savedText, sourceEditor?.filePath, importRevision]);
  useEffect(() => {
    if (!enabled || !filePath || !resolvePath || pending || projection) return;
    const editor = editorRef.current, previous = snapshotRef.current;
    if (previous?.gainPath === gainPath && previous.filePath === filePath && previous.resolvePath === resolvePath && previous.sourceRevision === sourceRevision
      && (!editor || sameCaeThdDocument(previous, editor) && previous.origin?.revision === editor.revision)) return;
    let active = true;
    const origin = editor && editor.filePath === filePath && editor.resolveFilePath === resolvePath && editor.revision === sourceRevision
      ? { filePath, importRevision: editor.importRevision, sessionId: editor.sessionId, revision: editor.revision, text: editor.text } : undefined;
    void cppGetFieldsAtPath(resolvePath, gainPath).then(fields => {
      const values = maxToneGainValues(fields, gainPath);
      if (active) setSnapshot({ filePath, resolvePath, sourceRevision, gainPath, fields: [...fields].sort((a, b) => Number(a.path.split(".").at(-1)) - Number(b.path.split(".").at(-1))), values, origin, error: false });
    }).catch(() => {
      if (active) setSnapshot({ filePath, resolvePath, sourceRevision, gainPath, fields: [], values: [], origin, error: true });
    });
    return () => { active = false; };
  }, [enabled, filePath, resolvePath, sourceRevision, pending, sessionId, revision, text, importRevision, gainPath, projection]);
  const current = !pending && snapshot?.gainPath === gainPath && snapshot.filePath === filePath && snapshot.resolvePath === resolvePath && snapshot.sourceRevision === sourceRevision
    && (!sourceEditor || sameCaeThdDocument(snapshot, sourceEditor)) ? snapshot : null;
  const editing = useMemo<CaeGainEditing | null>(() => projection && source && sourceEditor ? {
    cell: projection.cell,
    commit: (index, value) => {
      const editor = editorRef.current, cell = projection.cell(index);
      if (!mounted.current || pathRef.current !== gainPath || !editor || !cell || editor.revision !== sourceEditor.revision || editor.text !== sourceEditor.text || !sameCaeThdDocument(source, editor)) return false;
      const patch = caeSourceFieldPatch(source, editor, cell.field, value);
      return Boolean(patch && editor.onPatch(patch) === true);
    },
    jump: (index, label) => {
      const editor = editorRef.current, cell = projection.cell(index);
      if (mounted.current && pathRef.current === gainPath && editor && cell && sameCaeThdDocument(source, editor)) jumpCaeSourceField(source, editor, cell.field, label);
    },
  } : null, [projection, source, sessionId, revision, text]);
  return { values: projection?.values ?? current?.values ?? EMPTY_GAIN_VALUES, editing, dirty: projection?.dirty ?? false,
    error: Boolean(enabled && current?.error), loading: Boolean(enabled && filePath && !projection && (!resolvePath || pending || !current)) };
}
