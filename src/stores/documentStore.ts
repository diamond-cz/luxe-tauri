import { applySourcePatches, type SourcePatchTransaction } from "@/features/source/sourcePatches";
import { create } from "zustand";
import {
  acknowledgeDocumentSave, editDocument, openDocument, sourceDraftDirty, travelDocument,
  type DocumentSession, type SourceCodeDraft, type DocumentFileBaseline,
} from "@/features/source/documentSession";

// Only this store owns accepted drafts. React controls may still hold uncommitted IME/field text.
const SESSION_LIMIT = 16;
const readers = new Map<string, number>();
const loads = new Map<string, { generation: number; previous: DocumentSession | undefined; pending: number }>();
let loadSequence = 0;
export function retainDocument(path: string): () => void {
  readers.set(path, (readers.get(path) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (readers.get(path) ?? 1) - 1;
    if (remaining) readers.set(path, remaining);
    else {
      readers.delete(path);
      // Path ownership ends even when this last reader never started the current request.
      loads.delete(path);
    }
  };
}
export function documentSessionResourceCounts(): { readers: number; loads: number } {
  return { readers: [...readers.values()].reduce((count, value) => count + value, 0), loads: loads.size };
}

interface DocumentState {
  sessions: Record<string, DocumentSession>;
  open: (path: string, text: string, importRevision: number, baseline?: DocumentFileBaseline) => void;
  beginLoad: (path: string) => { generation: number; previous: DocumentSession | undefined };
  cancelLoad: (path: string, generation: number) => void;
  settleLoad: (path: string, generation: number) => void;
  completeLoad: (path: string, text: string, importRevision: number, ticket: { generation: number; previous: DocumentSession | undefined }, baseline?: DocumentFileBaseline) => void;
  patch: (path: string, transaction: SourcePatchTransaction) => void;
  edit: (path: string, text: string, revision: number) => void;
  travel: (path: string, direction: "undo" | "redo") => void;
  saved: (path: string, snapshot: SourceCodeDraft, diskToken?: string) => void;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  sessions: {},
  beginLoad: (path) => {
    const previous = get().sessions[path];
    const shared = loads.get(path);
    if (shared && shared.previous === previous) {
      shared.pending++;
      return { generation: shared.generation, previous };
    }
    const ticket = { generation: ++loadSequence, previous };
    loads.set(path, { ...ticket, pending: 1 });
    return ticket;
  },
  cancelLoad: (path, generation) => {
    // A departing reader cannot cancel the publication lease of a surviving reader.
    if (!readers.has(path) && loads.get(path)?.generation === generation) loads.delete(path);
  },
  settleLoad: (path, generation) => {
    const entry = loads.get(path);
    if (entry?.generation === generation && --entry.pending === 0) loads.delete(path);
  },
  completeLoad: (path, text, importRevision, ticket, baseline) => {
    // Import revisions belong to consumers, not a shared clock. Compare load ownership
    // and the immutable session identity captured before I/O (including save/undo changes).
    if (loads.get(path)?.generation !== ticket.generation || get().sessions[path] !== ticket.previous) return;
    loads.delete(path);
    get().open(path, text, importRevision, baseline);
  },
  open: (path, text, importRevision, baseline) => set((state) => {
    const previous = state.sessions[path];
    const next = openDocument(path, text, importRevision, previous, baseline);
    if (next === previous) return state;
    const sessions = { ...state.sessions };
    if (!previous && Object.keys(sessions).length >= SESSION_LIMIT) {
      const disposable = Object.keys(sessions).find((key) => !readers.has(key) && !sourceDraftDirty(sessions[key].draft));
      if (!disposable) throw new Error("document-session-limit: save documents before opening another");
      delete sessions[disposable];
    }
    sessions[path] = next;
    return { sessions };
  }),
  patch: (path, transaction) => set((state) => {
    const current = state.sessions[path];
    if (!current) throw new Error("missing-document-session");
    const text = applySourcePatches(current.draft.text, transaction, current.draft.sessionId, current.draft.version);
    return { sessions: { ...state.sessions, [path]: editDocument(current, text, transaction.revision) } };
  }),
  edit: (path, text, revision) => set((state) => {
    const current = state.sessions[path];
    if (!current) return state;
    return { sessions: { ...state.sessions, [path]: editDocument(current, text, revision) } };
  }),
  travel: (path, direction) => set((state) => {
    const current = state.sessions[path];
    return current ? { sessions: { ...state.sessions, [path]: travelDocument(current, direction) } } : state;
  }),
  saved: (path, snapshot, diskToken) => set((state) => {
    const current = state.sessions[path];
    return current ? { sessions: { ...state.sessions, [path]: acknowledgeDocumentSave(current, snapshot, diskToken) } } : state;
  }),
}));
