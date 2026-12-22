import { useCallback, useEffect, useRef, useState } from "react";
import { retainDocument, useDocumentStore } from "@/stores/documentStore";
import { serializeSourceText, sourceDraftDirty } from "@/features/source/documentSession";
import { readTextFile, writeTempTextFile, writeTextFile } from "@/ipc/text";
import { cppClearCache } from "@/ipc/cppParser";

export function useSourceDraft(filePath: string, importRevision: number) {
  const session = useDocumentStore((state) => state.sessions[filePath]);
  const draft = session?.draft ?? null;
  const currentDraft = draft;
  const [error, setError] = useState<string | null>(null);
  const [tempDraft, setTempDraft] = useState<{ version: number; path: string; sourcePath: string } | null>(null);
  const [tempPending, setTempPending] = useState(false);
  const dirty = sourceDraftDirty(currentDraft);
  const tempReady = Boolean(currentDraft && tempDraft && tempDraft.sourcePath === filePath && tempDraft.version === currentDraft.version);
  const resolvePath = dirty && tempReady ? tempDraft!.path : filePath;
  const chartPath = filePath ? (dirty
    ? (tempReady ? tempDraft!.path : tempDraft?.sourcePath === filePath ? tempDraft.path : filePath)
    : filePath) : null;
  const chartRevision = dirty ? (tempReady ? tempDraft!.version : 0) : currentDraft?.version ?? 0;
  const current = useCallback(() => useDocumentStore.getState().sessions[filePath]?.draft, [filePath]);

  useEffect(() => {
    if (!filePath) return;
    const release = retainDocument(filePath);
    let cancelled = false;
    let cancelLoad = () => {};
    setError(null);
    setTempDraft(null);
    setTempPending(false);
    const existing = useDocumentStore.getState().sessions[filePath];
    if (!existing || (!sourceDraftDirty(existing.draft) && existing.importRevision !== importRevision)) {
      const ticket = useDocumentStore.getState().beginLoad(filePath);
      cancelLoad = () => useDocumentStore.getState().cancelLoad(filePath, ticket.generation);
      readTextFile(filePath).then((rawText) => {
        if (!cancelled) useDocumentStore.getState().completeLoad(filePath, rawText, importRevision, ticket);
      }).catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      }).finally(cancelLoad);
    }
    return () => { cancelled = true; cancelLoad(); release(); };
  }, [filePath, importRevision]);

  useEffect(() => {
    if (!draft || !dirty) { setTempPending(false); return; }
    if (tempDraft?.version === draft.version && tempDraft.sourcePath === filePath) return;
    let cancelled = false;
    setTempPending(true);
    writeTempTextFile(filePath, serializeSourceText(draft))
      .then(async (path) => {
        await cppClearCache();
        if (!cancelled) setTempDraft({ version: draft.version, path, sourcePath: filePath });
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => { if (!cancelled) setTempPending(false); });
    return () => { cancelled = true; };
  }, [dirty, draft, filePath, tempDraft]);

  const onTextChange = useCallback((text: string) => {
    const snapshot = current();
    if (snapshot) useDocumentStore.getState().edit(filePath, text, snapshot.version);
  }, [current, filePath]);

  const onSave = useCallback(async () => {
    const snapshot = current();
    if (!snapshot) return;
    await writeTextFile(filePath, serializeSourceText(snapshot));
    // Saving R must not mark an edit accepted during the write (R+1) as saved.
    useDocumentStore.getState().saved(filePath, snapshot);
    await cppClearCache();
    if (current()?.text === snapshot.text) setTempDraft(null);
  }, [current, filePath]);

  const onSaveAs = useCallback(async (path: string) => {
    const snapshot = current();
    if (snapshot) await writeTextFile(path, serializeSourceText(snapshot));
  }, [current]);

  const onRestore = useCallback(() => {
    const snapshot = current();
    if (snapshot) onTextChange(snapshot.initialText);
  }, [current, onTextChange]);
  const onUndo = useCallback(() => useDocumentStore.getState().travel(filePath, "undo"), [filePath]);
  const onRedo = useCallback(() => useDocumentStore.getState().travel(filePath, "redo"), [filePath]);
  const getText = useCallback(() => current()?.text ?? "", [current]);
  // Compatibility for existing keyboard/toolbars; these are read-only projections, not owners.
  const undoHistoryRef = useRef<string[]>([]);
  const redoHistoryRef = useRef<string[]>([]);
  undoHistoryRef.current = session?.past ?? [];
  redoHistoryRef.current = session?.future ?? [];
  return { draft: currentDraft, error, dirty, tempReady, tempPending,
    resolvePath, chartPath, chartRevision, getText, onTextChange, onSave, onSaveAs, onRestore,
    onUndo, onRedo, undoHistoryRef, redoHistoryRef };
}
