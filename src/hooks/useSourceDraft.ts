import { useCallback, useEffect, useRef, useState } from "react";
import { retainDocument, useDocumentStore } from "@/stores/documentStore";
import { serializeSourceText, sourceDraftDirty } from "@/features/source/documentSession";
import { DocumentFileError, openDocumentFile, releaseDocumentFile, saveDocumentFile, prepareDocumentCopy, saveDocumentCopy, writeTempTextFile } from "@/ipc/text";
import { queueDocumentWrite } from "@/features/source/documentWrites";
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
    // A successful peer load supersedes this reader's prior load failure.
    if (draft) setError(null);
  }, [draft?.sessionId, draft?.loadVersion]);

  useEffect(() => {
    if (!filePath) return;
    const release = retainDocument(filePath);
    let cancelled = false;
    let settleLoad = () => {};
    setError(null);
    setTempDraft(null);
    setTempPending(false);
    const existing = useDocumentStore.getState().sessions[filePath];
    if (!existing || (!sourceDraftDirty(existing.draft) && existing.importRevision !== importRevision)) {
      const ticket = useDocumentStore.getState().beginLoad(filePath);
      settleLoad = () => useDocumentStore.getState().settleLoad(filePath, ticket.generation);
      openDocumentFile(filePath).then((file) => {
        try {
          if (!cancelled) {
            const before = useDocumentStore.getState().sessions;
            useDocumentStore.getState().completeLoad(filePath, file.text, importRevision, ticket, file);
            const retained = new Set(Object.values(useDocumentStore.getState().sessions).map((session) => session.baseline?.disk_token));
            for (const session of Object.values(before)) {
              const token = session.baseline?.disk_token;
              if (token && !retained.has(token)) void releaseDocumentFile(token).catch((error) => console.warn("release document baseline", error));
            }
          }
        } finally {
          // Every open gets its own file lease, including canceled, rejected and losing readers.
          const adopted = Object.values(useDocumentStore.getState().sessions).some((session) => session.baseline?.disk_token === file.disk_token);
          if (!adopted) void releaseDocumentFile(file.disk_token).catch((error) => console.warn("release unused document baseline", error));
        }
      }).catch((reason) => {
        if (!cancelled) setError(reason instanceof Error && reason.message.startsWith("document-session-limit")
          ? new DocumentFileError("capacity", reason.message).message
          : reason instanceof Error ? reason.message : String(reason));
      }).finally(settleLoad);
    }
    return () => { cancelled = true; release(); };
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
    if (!snapshot || !draft) return;
    if (snapshot.sessionId !== draft.sessionId || snapshot.version !== draft.version) {
      setError(new DocumentFileError("stale_projection", "").message);
      return;
    }
    useDocumentStore.getState().edit(filePath, text, draft.version);
    setError(null);
  }, [current, filePath, draft]);

  const onSave = useCallback(async () => {
    const snapshot = current();
    if (!snapshot) return;
    const identity = useDocumentStore.getState().sessions[filePath]?.baseline?.canonical_path ?? filePath;
    await queueDocumentWrite(identity, async () => {
      const latest = useDocumentStore.getState().sessions[filePath];
      if (latest?.draft.sessionId !== snapshot.sessionId || latest.draft.loadVersion !== snapshot.loadVersion)
        throw new DocumentFileError("stale_projection", "session replaced before queued write");
      if (!latest.baseline) throw new DocumentFileError("missing_baseline", "");
      const saved = await saveDocumentFile(latest.baseline.canonical_path, latest.baseline.disk_token, serializeSourceText(snapshot));
      // Saving R must not mark an edit accepted during the write (R+1) as saved.
      useDocumentStore.getState().saved(filePath, snapshot, saved.disk_token);
      const retained = Object.values(useDocumentStore.getState().sessions).some((session) => session.baseline?.disk_token === saved.disk_token);
      if (!retained) await releaseDocumentFile(saved.disk_token);
      // The old token is retired by Rust's successful commit; a delayed old release is harmless.
    }, snapshot.text.length * 2).catch((reason) => {
      if (reason instanceof Error && "code" in reason && reason.code === "capacity")
        throw new DocumentFileError("capacity", reason.message);
      throw reason;
    });
    await cppClearCache();
    if (current()?.text === snapshot.text) setTempDraft(null);
  }, [current, filePath]);

  const onSaveAs = useCallback(async (path: string) => {
    const snapshot = current();
    if (!snapshot) return;
    // Existing UI says “save as a new parameter file”: this creates a copy, not a
    // session rename. Original path, undo history and dirty baseline remain unchanged.
    const target = await prepareDocumentCopy(path);
    try {
      await queueDocumentWrite(target.canonical_path, async () => {
        const latest = useDocumentStore.getState().sessions[filePath];
        if (latest?.draft.sessionId !== snapshot.sessionId || latest.draft.loadVersion !== snapshot.loadVersion)
          throw new DocumentFileError("stale_projection", "source session replaced during Save As");
        if (!latest.baseline) throw new DocumentFileError("missing_baseline", "");
        await saveDocumentCopy(latest.baseline.disk_token, target.target_token, serializeSourceText(snapshot));
      }, snapshot.text.length * 2);
    } catch (reason) {
      if (reason instanceof Error && "code" in reason && reason.code === "capacity")
        throw new DocumentFileError("capacity", reason.message);
      throw reason;
    } finally {
      await releaseDocumentFile(target.target_token).catch((error) => console.warn("release Save As target", error));
    }
  }, [current, filePath]);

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
