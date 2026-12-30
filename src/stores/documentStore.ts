import { applySourcePatches, type SourcePatchTransaction } from "@/features/source/sourcePatches";
import { create } from "zustand";
import {
  acknowledgeDocumentSave, editDocument, openDocument, sourceDraftDirty, travelDocument,
  DOCUMENT_TEXT_BYTES, DOCUMENT_SINGLE_TEXT_BYTES, DocumentCapacityError,
  documentSessionTexts, retainedDocumentTextBytes,
  type DocumentSession, type SourceCodeDraft, type DocumentFileBaseline,
} from "@/features/source/documentSession";

type LoadTicket = { generation: number; previous: DocumentSession | undefined };
interface DocumentState {
  sessions: Record<string, DocumentSession>;
  open: (path: string, text: string, importRevision: number, baseline?: DocumentFileBaseline) => void;
  beginLoad: (path: string) => LoadTicket;
  cancelLoad: (path: string, generation: number) => void;
  settleLoad: (path: string, generation: number) => void;
  completeLoad: (path: string, text: string, importRevision: number, ticket: LoadTicket, baseline?: DocumentFileBaseline) => void;
  refresh: (path: string, previous: DocumentSession, text: string, baseline: DocumentFileBaseline) => boolean;
  patch: (path: string, transaction: SourcePatchTransaction) => void;
  edit: (path: string, text: string, revision: number) => void;
  travel: (path: string, direction: "undo" | "redo") => void;
  saved: (path: string, snapshot: SourceCodeDraft, diskToken?: string) => void;
}

/** One main-WebView authority. The factory isolates fixtures, not production stores. */
export function createDocumentStore(limits: { textBytes?: number; singleTextBytes?: number; sessions?: number } = {}) {
  const textLimit = limits.textBytes ?? DOCUMENT_TEXT_BYTES;
  const singleLimit = limits.singleTextBytes ?? DOCUMENT_SINGLE_TEXT_BYTES;
  const sessionLimit = limits.sessions ?? 16;
  const readers = new Map<string, number>();
  const loads = new Map<string, LoadTicket & { pending: number }>();
  const loadReservations = new Map<number, { pending: number; release: () => void }>();
  // Only in-flight IO, owned by this same store/load ticket; no completed text cache.
  const sharedReads = new Map<string, { generation: number; promise: Promise<void> }>();
  const reservations = new Map<symbol, { path: string; texts: readonly string[] }>();
  let loadSequence = 0;
  let releaseBaseline: (token: string) => void = () => {};
  const reservedTexts = () => [...reservations.values()].map(item => item.texts);
  const bytes = (sessions: Record<string, DocumentSession>) => retainedDocumentTextBytes(Object.values(sessions), reservedTexts());
  const checkText = (text: string) => { if (text.length * 2 > singleLimit) throw new DocumentCapacityError(); };
  const protectedPath = (path: string) => readers.has(path) || [...reservations.values()].some(item => item.path === path);
  const fit = (sessions: Record<string, DocumentSession>, path: string, next: DocumentSession) => {
    if (next === sessions[path]) return sessions;
    const candidate = { ...sessions, [path]: next };
    while (Object.keys(candidate).length > sessionLimit || bytes(candidate) > textLimit) {
      const victim = Object.keys(candidate).find(key => key !== path && !protectedPath(key) && !sourceDraftDirty(candidate[key].draft));
      if (!victim) throw new DocumentCapacityError(Object.keys(candidate).length > sessionLimit ? "document-session-limit" : "document-text-capacity");
      delete candidate[victim];
    }
    return candidate;
  };
  const reserve = (path: string, texts: readonly string[]) => {
    if (reservations.size >= 64) throw new DocumentCapacityError("document-reservation-limit");
    const id = Symbol("document-text-lease");
    reservations.set(id, { path, texts });
    if (bytes(useDocumentStore.getState().sessions) > textLimit) {
      reservations.delete(id); throw new DocumentCapacityError();
    }
    return () => { reservations.delete(id); };
  };
  const useDocumentStore = create<DocumentState>((set, get) => ({
    sessions: {},
    beginLoad: (path) => {
      const previous = get().sessions[path];
      const shared = loads.get(path);
      if (shared && shared.previous === previous) {
        shared.pending++; loadReservations.get(shared.generation)!.pending++;
        return { generation: shared.generation, previous };
      }
      const release = reserve(path, previous ? documentSessionTexts(previous) : []);
      const ticket = { generation: ++loadSequence, previous };
      loads.set(path, { ...ticket, pending: 1 });
      loadReservations.set(ticket.generation, { pending: 1, release });
      return ticket;
    },
    cancelLoad: (path, generation) => {
      if (!readers.has(path) && loads.get(path)?.generation === generation) loads.delete(path);
    },
    settleLoad: (path, generation) => {
      const reservation = loadReservations.get(generation);
      if (reservation && --reservation.pending === 0) { reservation.release(); loadReservations.delete(generation); }
      const entry = loads.get(path);
      if (entry?.generation === generation && --entry.pending === 0) loads.delete(path);
    },
    completeLoad: (path, text, importRevision, ticket, baseline) => {
      if (loads.get(path)?.generation !== ticket.generation || get().sessions[path] !== ticket.previous) return;
      loads.delete(path);
      get().open(path, text, importRevision, baseline);
    },
    open: (path, text, importRevision, baseline) => set(state => {
      const previous = state.sessions[path];
      if (previous && (sourceDraftDirty(previous.draft) || previous.importRevision === importRevision)) return state;
      checkText(text);
      const next = openDocument(path, text, importRevision, previous, baseline);
      return { sessions: fit(state.sessions, path, next) };
    }),
    refresh: (path, previous, text, baseline) => {
      let accepted = false;
      set(state => {
        if (state.sessions[path] !== previous || sourceDraftDirty(previous.draft) || baseline.canonical_path !== path) return state;
        checkText(text);
        // Force a new disk load while preserving the user's import generation.
        const next = openDocument(path, text, previous.importRevision + 1, previous, baseline);
        const sessions = fit(state.sessions, path, { ...next, importRevision: previous.importRevision });
        accepted = true;
        return { sessions };
      });
      return accepted;
    },
    patch: (path, transaction) => set(state => {
      const current = state.sessions[path];
      if (!current) throw new Error("missing-document-session");
      const text = applySourcePatches(current.draft.text, transaction, current.draft.sessionId, current.draft.version, singleLimit);
      return { sessions: fit(state.sessions, path, editDocument(current, text, transaction.revision)) };
    }),
    edit: (path, text, revision) => set(state => {
      const current = state.sessions[path];
      if (!current) return state;
      checkText(text);
      return { sessions: fit(state.sessions, path, editDocument(current, text, revision)) };
    }),
    travel: (path, direction) => set(state => {
      const current = state.sessions[path];
      return current ? { sessions: fit(state.sessions, path, travelDocument(current, direction)) } : state;
    }),
    saved: (path, snapshot, diskToken) => set(state => {
      const current = state.sessions[path];
      return current ? { sessions: fit(state.sessions, path, acknowledgeDocumentSave(current, snapshot, diskToken)) } : state;
    }),
  }));
  // Reclamation is tied to actual publication, never speculative victim selection.
  // The hook installs the IPC adapter once per module; fixtures may supply a recorder.
  useDocumentStore.subscribe((next, previous) => {
    if (next.sessions === previous.sessions) return;
    const retained = new Set(Object.values(next.sessions).map(session => session.baseline?.disk_token));
    const retired = new Set(Object.values(previous.sessions).map(session => session.baseline?.disk_token));
    for (const token of retired) if (token && !retained.has(token)) releaseBaseline(token);
  });
  const assertCanonicalDocument = (path: string, requested: string) => {
    const split = Object.entries(useDocumentStore.getState().sessions).some(([key, session]) =>
      key !== path && (session.baseline?.canonical_path === path
        // A baseline bound to its own key is a retained old canonical document,
        // not evidence that this requested route still aliases the new target.
        // Missing/mismatched baseline provenance remains a conservative conflict.
        || key === requested && session.baseline?.canonical_path !== key));
    if (split) throw Object.assign(new Error("existing-document-alias-conflict"), { code: "conflict" });
  };
  return {
    useDocumentStore,
    assertCanonicalDocument,
    // Resolution has no text, but its real in-flight lifetime still uses the
    // existing bounded reservation admission (including after reader cancellation).
    retainDocumentResolution(path: string) { return reserve(path, []); },
    loadCanonicalDocument(path: string, requested: string, importRevision: number,
      read: () => Promise<DocumentFileBaseline & { text: string }>, releaseFile: (token: string) => Promise<unknown>): Promise<void> {
      assertCanonicalDocument(path, requested);
      const existing = useDocumentStore.getState().sessions[path];
      if (existing && (sourceDraftDirty(existing.draft) || existing.importRevision === importRevision)) return Promise.resolve();
      const shared = sharedReads.get(path);
      if (shared && loads.get(path)?.generation === shared.generation && loads.get(path)?.previous === existing) return shared.promise;
      const ticket = useDocumentStore.getState().beginLoad(path);
      const entry = { generation: ticket.generation, promise: Promise.resolve() };
      entry.promise = Promise.resolve().then(read).then(async file => {
        try {
          if (file.canonical_path !== path)
            throw Object.assign(new Error("document-canonical-binding-changed"), { code: "conflict" });
          assertCanonicalDocument(path, requested);
          useDocumentStore.getState().completeLoad(path, file.text, importRevision, ticket, file);
        } finally {
          const adopted = Object.values(useDocumentStore.getState().sessions).some(session => session.baseline?.disk_token === file.disk_token);
          if (!adopted) await releaseFile(file.disk_token);
        }
      }).finally(() => {
        useDocumentStore.getState().settleLoad(path, ticket.generation);
        if (sharedReads.get(path) === entry) sharedReads.delete(path);
      });
      sharedReads.set(path, entry);
      return entry.promise;
    },
    configureDocumentReleases(release: (token: string) => void) { releaseBaseline = release; },
    retainDocumentSnapshot(draft: SourceCodeDraft) { return reserve(draft.filePath, [draft.text, draft.savedText, draft.initialText]); },
    documentTextUsage() { return { bytes: bytes(useDocumentStore.getState().sessions), limit: textLimit, reservations: reservations.size }; },
    retainDocument(path: string) {
      readers.set(path, (readers.get(path) ?? 0) + 1);
      let released = false;
      return () => {
        if (released) return; released = true;
        const remaining = (readers.get(path) ?? 1) - 1;
        if (remaining) readers.set(path, remaining);
        else { readers.delete(path); loads.delete(path); }
      };
    },
    documentSessionResourceCounts() { return { readers: [...readers.values()].reduce((count, value) => count + value, 0), loads: loads.size }; },
  };
}

export const { useDocumentStore, configureDocumentReleases, retainDocument, retainDocumentSnapshot,
  retainDocumentResolution, assertCanonicalDocument, loadCanonicalDocument,
  documentTextUsage, documentSessionResourceCounts } = createDocumentStore();
