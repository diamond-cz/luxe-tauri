import { retainHeaderRefresh } from "@/services/headerFileRefresh";
import { assertSourceInputsSettled, flushSourceInputs, sourceInputEpoch } from "@/features/source/inputBuffers";
import { useCallback, useEffect, useRef, useState } from "react";
import { retainDocument, retainDocumentSnapshot, retainDocumentResolution, assertCanonicalDocument, loadCanonicalDocument, configureDocumentReleases, useDocumentStore } from "@/stores/documentStore";
import { assertDocumentTextSize, serializeSourceText, sourceDraftDirty } from "@/features/source/documentSession";
import { DocumentFileError, resolveDocumentFile, openDocumentFile, releaseDocumentFile, saveDocumentFile, prepareDocumentCopy, saveDocumentCopy } from "@/ipc/text";
import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
import { createSharedSourceParser } from "@/features/source/sharedSourceParser";
import type { SourceCodeDraft } from "@/features/source/documentSession";
import { sourceTextTransaction } from "@/features/source/sourcePatches";
import { queueDocumentWrite, runDocumentOperation, type DocumentOperation } from "@/features/source/documentWrites";
import { cppClearCache, parseSourceSnapshot, releaseSourceSnapshot } from "@/ipc/cppParser";

const sharedSourceParser = createSharedSourceParser<SourceCodeDraft, Awaited<ReturnType<typeof parseSourceSnapshot>>>(
  snapshot => parseSourceSnapshot(snapshot.filePath, snapshot.sessionId, snapshot.version, snapshot.text),
  result => { void releaseSourceSnapshot(result.handle).catch(error => console.warn("release shared source snapshot", error)); },
);

configureDocumentReleases(token => { void releaseDocumentFile(token).catch(error => console.warn("release retired document baseline", error)); });

function sourceOperation(run: (operation: DocumentOperation) => Promise<void>): Promise<void> {
  return runDocumentOperation(run).catch(reason => {
    if (reason instanceof DocumentFileError) throw reason;
    if (reason instanceof Error && "code" in reason && (reason.code === "capacity" || reason.code === "operation_blocked"))
      throw new DocumentFileError(reason.code === "capacity" ? "capacity" : "input_pending", reason.message);
    throw reason;
  });
}

export function useSourceDraft(displayPath: string, importRevision: number) {
  // Per-reader display routing only; all text/history/baselines live under the
  // host-proven canonical key in the existing sole main-WebView store.
  const [binding, setBinding] = useState<{ requested: string; canonical: string } | null>(null);
  const filePath = binding?.requested === displayPath ? binding.canonical : "";
  const session = useDocumentStore((state) => state.sessions[filePath]);
  const draft = session?.draft ?? null;
  const currentDraft = draft;
  const [error, setError] = useState<string | null>(null);
  const [externalError, setExternalError] = useState<string | null>(null);
  useEffect(() => {
    setExternalError(null);
    return filePath && draft ? retainHeaderRefresh(filePath, setExternalError) : undefined;
  }, [filePath, draft?.sessionId]);
  const [tempDraft, setTempDraft] = useState<{ version: number; path: string; sourcePath: string } | null>(null);
  const [tempPending, setTempPending] = useState(false);
  const dirty = sourceDraftDirty(currentDraft);
  const tempReady = Boolean(currentDraft && tempDraft && tempDraft.sourcePath === filePath && tempDraft.version === currentDraft.version);
  const resolvePath = dirty && tempReady ? tempDraft!.path : filePath;
  const chartPath = filePath ? (dirty ? (tempReady ? tempDraft!.path : null) : filePath) : null;
  const chartRevision = dirty ? (tempReady ? tempDraft!.version : 0) : currentDraft?.version ?? 0;
  const current = useCallback(() => useDocumentStore.getState().sessions[filePath]?.draft, [filePath]);

  useEffect(() => {
    // A successful peer load supersedes this reader's prior load failure.
    if (draft) setError(null);
  }, [draft?.sessionId, draft?.loadVersion]);

  useEffect(() => {
    if (!displayPath) return;
    let cancelled = false;
    // A reimport keeps its mounted reader protected while re-resolving an alias,
    // including a missing/deleted source. A different display path gets no old draft.
    let release = filePath ? retainDocument(filePath) : () => {};
    let releaseResolution: () => void;
    setError(null);
    setTempDraft(null);
    setTempPending(false);
    try { releaseResolution = retainDocumentResolution(filePath || displayPath); }
    catch (reason) {
      setError(new DocumentFileError("capacity", String(reason)).message);
      return () => { cancelled = true; release(); };
    }
    resolveDocumentFile(displayPath).then(identity => {
      releaseResolution();
      if (cancelled) return;
      if (filePath && filePath !== identity.canonical_path)
        throw new DocumentFileError("conflict", "source alias changed its canonical target");
      assertCanonicalDocument(identity.canonical_path, displayPath);
      if (!filePath) release = retainDocument(identity.canonical_path);
      setBinding({ requested: displayPath, canonical: identity.canonical_path });
      return loadCanonicalDocument(identity.canonical_path, displayPath, importRevision,
        () => openDocumentFile(displayPath),
        token => releaseDocumentFile(token).catch(error => console.warn("release unused document baseline", error)));
    }).catch(reason => {
      if (!cancelled) setError(reason instanceof Error && "code" in reason
        ? new DocumentFileError(String(reason.code), reason.message).message
        : reason instanceof Error ? reason.message : String(reason));
    }).finally(releaseResolution);
    return () => { cancelled = true; release(); };
    // binding changes are published by this operation, not a second load trigger.
  }, [displayPath, importRevision]);

  useEffect(() => {
    if (!draft || !dirty) { setTempDraft(null); setTempPending(false); return; }
    let releaseSnapshot: () => void;
    try { releaseSnapshot = retainDocumentSnapshot(draft); }
    catch (reason) { setError(new DocumentFileError("capacity", String(reason)).message); setTempPending(false); return; }
    let canceled = false;
    let started = false;
    let lease: ReturnType<typeof sharedSourceParser.acquire> | undefined;
    setTempPending(true);
    const timer = setTimeout(() => {
      started = true;
      void (async () => {
        lease = sharedSourceParser.acquire(draft);
        const result = await lease.result;
        if (!result) return;
        const latest = current();
        if (canceled || result.document_id !== filePath || result.session_id !== latest?.sessionId || result.revision !== latest.version) {
          lease.release();
          return;
        }
        setError(null);
        setTempDraft({ version: result.revision, path: result.handle, sourcePath: filePath });
      })().catch((reason) => {
        if (!canceled) {
          setTempDraft(null);
          setError(reason instanceof Error && "code" in reason && reason.code === "parse_busy"
            ? new DocumentFileError("parse_busy", "").message
            : reason instanceof Error ? reason.message : String(reason));
        }
      }).finally(() => { releaseSnapshot(); if (!canceled) setTempPending(false); });
    }, 120);
    return () => {
      canceled = true;
      clearTimeout(timer);
      if (!started) releaseSnapshot();
      lease?.release();
    };
  }, [dirty, draft?.sessionId, draft?.version, filePath, current]);

  const onPatch = useCallback((transaction: SourcePatchTransaction): boolean => {
    try {
      useDocumentStore.getState().patch(filePath, transaction);
      setError(null);
      return true;
    } catch (reason) {
      setError(new DocumentFileError(reason instanceof Error && "code" in reason && reason.code === "capacity" ? "capacity" : "stale_projection",
        reason instanceof Error ? reason.message : String(reason)).message);
      return false;
    }
  }, [filePath]);

  const onTextChange = useCallback((text: string): boolean => {
    const snapshot = current();
    if (!snapshot || !draft) return false;
    if (snapshot.sessionId !== draft.sessionId || snapshot.version !== draft.version) {
      setError(new DocumentFileError("stale_projection", "").message);
      return false;
    }
    if (snapshot.text === text) return true;
    try { assertDocumentTextSize(text); }
    catch (reason) { setError(new DocumentFileError("capacity", String(reason)).message); return false; }
    return onPatch(sourceTextTransaction(draft.text, text, draft.sessionId, draft.version));
  }, [current, draft, onPatch]);

  const flushBeforeSave = async () => {
    const epoch = sourceInputEpoch();
    try { await flushSourceInputs(); return epoch; }
    catch { throw new DocumentFileError("input_pending", ""); }
  };
  const assertSaveInput = (epoch: number) => {
    try {
      assertSourceInputsSettled();
      if (sourceInputEpoch() !== epoch) throw new Error("input-changed-before-save");
    } catch { throw new DocumentFileError("input_pending", ""); }
  };
  const reserveSaveSnapshot = (snapshot: SourceCodeDraft) => {
    try { return retainDocumentSnapshot(snapshot); }
    catch (reason) { throw new DocumentFileError("capacity", reason instanceof Error ? reason.message : String(reason)); }
  };
  const onSave = useCallback(() => sourceOperation(async (operation) => {
    const inputEpoch = await flushBeforeSave();
    // Awaiting the flush is not a ticket to capture forever: a new input may
    // register in the microtask gap. Check synchronously at capture and IPC start.
    assertSaveInput(inputEpoch);
    const snapshot = current();
    if (!snapshot) return;
    operation.reserve(snapshot.text.length * 2);
    const releaseSnapshot = reserveSaveSnapshot(snapshot);
    try {
      const identity = useDocumentStore.getState().sessions[filePath]?.baseline?.canonical_path ?? filePath;
      await queueDocumentWrite(identity, async () => {
        const latest = useDocumentStore.getState().sessions[filePath];
        if (latest?.draft.sessionId !== snapshot.sessionId || latest.draft.loadVersion !== snapshot.loadVersion)
          throw new DocumentFileError("stale_projection", "session replaced before queued write");
        if (!latest.baseline) throw new DocumentFileError("missing_baseline", "");
        assertSaveInput(inputEpoch);
        operation.check();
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
    } finally { releaseSnapshot(); }
  }), [current, filePath]);

  const onSaveAs = useCallback((path: string) => sourceOperation(async (operation) => {
    const inputEpoch = await flushBeforeSave();
    assertSaveInput(inputEpoch);
    const snapshot = current();
    if (!snapshot) return;
    operation.reserve(snapshot.text.length * 2);
    // Existing UI says “save as a new parameter file”: this creates a copy, not a
    // session rename. Original path, undo history and dirty baseline remain unchanged.
    const releaseSnapshot = reserveSaveSnapshot(snapshot);
    let target: Awaited<ReturnType<typeof prepareDocumentCopy>> | undefined;
    try {
      const prepared = target = await prepareDocumentCopy(path);
      await queueDocumentWrite(prepared.canonical_path, async () => {
        const latest = useDocumentStore.getState().sessions[filePath];
        if (latest?.draft.sessionId !== snapshot.sessionId || latest.draft.loadVersion !== snapshot.loadVersion)
          throw new DocumentFileError("stale_projection", "source session replaced during Save As");
        if (!latest.baseline) throw new DocumentFileError("missing_baseline", "");
        assertSaveInput(inputEpoch);
        operation.check();
        await saveDocumentCopy(latest.baseline.disk_token, prepared.target_token, serializeSourceText(snapshot));
      }, snapshot.text.length * 2);
    } catch (reason) {
      if (reason instanceof Error && "code" in reason && reason.code === "capacity")
        throw new DocumentFileError("capacity", reason.message);
      throw reason;
    } finally {
      try {
        if (target) await releaseDocumentFile(target.target_token).catch((error) => console.warn("release Save As target", error));
      } finally { releaseSnapshot(); }
    }
  }), [current, filePath]);

  // History acts only on accepted transactions. Pending/IME input must first be
  // submitted (Enter/blur) or explicitly cancelled (Escape), never silently lost.
  const historyReady = () => {
    try { assertSourceInputsSettled(); return true; }
    catch { setError(new DocumentFileError("input_pending", "").message); return false; }
  };
  const onRestore = useCallback(() => {
    if (!historyReady()) return false;
    const snapshot = current();
    return snapshot ? onTextChange(snapshot.initialText) : false;
  }, [current, onTextChange]);
  const onUndo = useCallback(() => { if (historyReady()) useDocumentStore.getState().travel(filePath, "undo"); }, [filePath]);
  const onRedo = useCallback(() => { if (historyReady()) useDocumentStore.getState().travel(filePath, "redo"); }, [filePath]);
  const getText = useCallback(() => current()?.text ?? "", [current]);
  // Compatibility for existing keyboard/toolbars; these are read-only projections, not owners.
  const undoHistoryRef = useRef<string[]>([]);
  const redoHistoryRef = useRef<string[]>([]);
  undoHistoryRef.current = session?.past ?? [];
  redoHistoryRef.current = session?.future ?? [];
  return { displayPath, draft: currentDraft, error: error ?? externalError, dirty, tempReady, tempPending,
    resolvePath, chartPath, chartRevision, getText, onTextChange, onSave, onSaveAs, onRestore,
    onUndo, onRedo, onPatch, undoHistoryRef, redoHistoryRef };
}
