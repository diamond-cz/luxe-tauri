import { useEffect, useMemo, useRef, useState } from "react";
import { cppGetFieldsAtPath } from "@/ipc/cppParser";
import { isLtmEditValue, LTM_SECTION_PATH, projectLtmParameters } from "@/features/mtk/isp7s/tone/ltmParameters";
import { runSourceNavigation } from "@/services/sourceTransitions";
import type { FieldEntry } from "@/types/cpp_parser";
import { caeSourceFieldPatch, jumpCaeSourceField, sameCaeThdDocument } from "./caeThdEditing";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { locateParaCheckField, projectParaCheckFields, sameNumericSourceStructure } from "./paraCheckSource";

export function useToneLtmSource(editor: Isp7sSourceEditorBinding | null) {
  const { filePath, importRevision, sessionId, revision, resolveFilePath, text } = editor ?? {};
  const latest = useRef(editor); latest.current = editor;
  const mounted = useRef(true);
  const jumpTicket = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; jumpTicket.current++; };
  }, []);

  const request = useMemo(() => editor && resolveFilePath ? {
    origin: { filePath: editor.filePath, importRevision: editor.importRevision, sessionId: editor.sessionId,
      revision: editor.revision, text: editor.text },
    resolveFilePath,
  } : null, [filePath, importRevision, sessionId, revision, resolveFilePath, text]);
  const [snapshot, setSnapshot] = useState<{
    request: NonNullable<typeof request>; fields: FieldEntry[] | null;
  } | null>(null);

  // Keep the exact field/row identity mounted during accepted numeric edits and
  // save, without using an old handle to fetch or authorizing a stale patch.
  const projection = useMemo(() => {
    if (!snapshot?.fields || !editor || !sameCaeThdDocument(snapshot.request, editor)) return null;
    const before = snapshot.request.origin.text;
    const fields = before === editor.text ? snapshot.fields : projectParaCheckFields(before, editor.text, snapshot.fields);
    return fields ? projectLtmParameters(fields) : null;
  }, [snapshot, filePath, importRevision, sessionId, text]);
  const reusable = Boolean(projection);

  useEffect(() => {
    if (!request || reusable) return;
    let active = true;
    void cppGetFieldsAtPath(request.resolveFilePath, LTM_SECTION_PATH).then(fields => {
      if (!active) return;
      const selected = projectLtmParameters(fields);
      setSnapshot({ request, fields: selected ? Object.values(selected).flat().filter(field => field !== null) : [] });
    }).catch(() => {
      if (active) setSnapshot({ request, fields: null });
    });
    return () => { active = false; };
  }, [request, reusable]);

  const scope = editor ? { origin: editor } : null;
  const canEdit = (field: FieldEntry) => Boolean(editor && isLtmEditValue(field.value) &&
    locateParaCheckField(editor.text, editor.text, field)?.value === field.value);
  const commit = (field: FieldEntry, value: string) => {
    const current = latest.current;
    if (!mounted.current || !scope || !current || current.revision !== editor?.revision
      || current.text !== editor.text || !isLtmEditValue(value)) return false;
    const patch = caeSourceFieldPatch(scope, current, field, value);
    return Boolean(patch && current.onPatch(patch));
  };
  const jump = (field: FieldEntry, label: string) => {
    if (!scope) return;
    const ticket = ++jumpTicket.current;
    void runSourceNavigation(() => {
      const current = latest.current;
      if (!mounted.current || jumpTicket.current !== ticket || !current || !sameCaeThdDocument(scope, current)
        || !sameNumericSourceStructure(scope.origin.text, current.getText())) return;
      // Resolve after *all* inputs ACK: another cell on this line may have moved the target.
      jumpCaeSourceField(scope, current, field, `LTM.${label}`);
    });
  };

  const settled = Boolean(request && snapshot?.request === request);
  return { rows: projection, settled, failed: settled && snapshot?.fields === null, canEdit, commit, jump };
}
