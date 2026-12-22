import { create } from "zustand";
import {
  acknowledgeDocumentSave, editDocument, openDocument, sourceDraftDirty, travelDocument,
  type DocumentSession, type SourceCodeDraft,
} from "@/features/source/documentSession";

// Only this store owns accepted drafts. React controls may still hold uncommitted IME/field text.
const SESSION_LIMIT = 16;
const readers = new Map<string, number>();
export function retainDocument(path: string): () => void {
  readers.set(path, (readers.get(path) ?? 0) + 1);
  return () => {
    const remaining = (readers.get(path) ?? 1) - 1;
    if (remaining) readers.set(path, remaining);
    else readers.delete(path);
  };
}
interface DocumentState {
  sessions: Record<string, DocumentSession>;
  open: (path: string, text: string, importRevision: number) => void;
  edit: (path: string, text: string, revision: number) => void;
  travel: (path: string, direction: "undo" | "redo") => void;
  saved: (path: string, snapshot: SourceCodeDraft) => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  sessions: {},
  open: (path, text, importRevision) => set((state) => {
    const previous = state.sessions[path];
    const next = openDocument(path, text, importRevision, previous);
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
  edit: (path, text, revision) => set((state) => {
    const current = state.sessions[path];
    if (!current) return state;
    return { sessions: { ...state.sessions, [path]: editDocument(current, text, revision) } };
  }),
  travel: (path, direction) => set((state) => {
    const current = state.sessions[path];
    return current ? { sessions: { ...state.sessions, [path]: travelDocument(current, direction) } } : state;
  }),
  saved: (path, snapshot) => set((state) => {
    const current = state.sessions[path];
    return current ? { sessions: { ...state.sessions, [path]: acknowledgeDocumentSave(current, snapshot) } } : state;
  }),
}));
