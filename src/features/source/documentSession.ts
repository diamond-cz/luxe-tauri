/** Main-WebView document state. No React, IPC, filesystem or persistent configuration. */
export interface SourceCodeDraft {
  filePath: string;
  text: string;
  savedText: string;
  initialText: string;
  lineEnding: "\n" | "\r\n";
  version: number;
  loadVersion: number;
}

export interface DocumentSession {
  draft: SourceCodeDraft;
  importRevision: number;
  past: string[];
  future: string[];
}

export const DOCUMENT_HISTORY_BYTES = 8 * 1024 * 1024;
export const DOCUMENT_HISTORY_STEPS = 100;

export function normalizeSourceText(rawText: string): Pick<SourceCodeDraft, "text" | "lineEnding"> {
  return { text: rawText.replace(/\r\n/g, "\n"), lineEnding: rawText.includes("\r\n") ? "\r\n" : "\n" };
}

export function serializeSourceText(draft: Pick<SourceCodeDraft, "text" | "lineEnding">): string {
  return draft.text.replace(/\n/g, draft.lineEnding);
}

export function sourceDraftDirty(draft: SourceCodeDraft | null): boolean {
  return Boolean(draft && draft.text !== draft.savedText);
}

export function sourceDraftCanRestore(draft: SourceCodeDraft | null): boolean {
  return Boolean(draft && draft.text !== draft.initialText);
}

export function openDocument(filePath: string, rawText: string, importRevision: number, previous?: DocumentSession): DocumentSession {
  // Reimport and route remount never silently replace an edited session.
  if (previous && (sourceDraftDirty(previous.draft) || previous.importRevision === importRevision)) return previous;
  const normalized = normalizeSourceText(rawText);
  return {
    draft: { filePath, ...normalized, savedText: normalized.text, initialText: normalized.text,
      version: previous ? previous.draft.version + 1 : 0, loadVersion: (previous?.draft.loadVersion ?? 0) + 1 },
    importRevision, past: [], future: [],
  };
}

function bounded(history: string[]): string[] {
  let bytes = history.reduce((total, text) => total + text.length * 2, 0);
  let start = 0;
  while (start < history.length && (history.length - start > DOCUMENT_HISTORY_STEPS || bytes > DOCUMENT_HISTORY_BYTES)) {
    bytes -= history[start++].length * 2;
  }
  return history.slice(start);
}

/** One accepted source or field edit is one transaction; stale edits are rejected. */
export function editDocument(session: DocumentSession, text: string, expectedRevision: number): DocumentSession {
  if (session.draft.version !== expectedRevision) throw new Error("stale-document-revision");
  if (text === session.draft.text) return session;
  return { ...session, draft: { ...session.draft, text, version: session.draft.version + 1 },
    past: bounded([...session.past, session.draft.text]), future: [] };
}

export function travelDocument(session: DocumentSession, direction: "undo" | "redo"): DocumentSession {
  const from = direction === "undo" ? session.past : session.future;
  if (!from.length) return session;
  const text = from[from.length - 1];
  return { ...session, draft: { ...session.draft, text, version: session.draft.version + 1 },
    past: direction === "undo" ? session.past.slice(0, -1) : bounded([...session.past, session.draft.text]),
    future: direction === "redo" ? session.future.slice(0, -1) : bounded([...session.future, session.draft.text]) };
}

/** The acknowledgement advances only the baseline actually written, never the current text. */
export function acknowledgeDocumentSave(session: DocumentSession, saved: SourceCodeDraft): DocumentSession {
  if (saved.filePath !== session.draft.filePath || saved.loadVersion !== session.draft.loadVersion) return session;
  return { ...session, draft: { ...session.draft, savedText: saved.text } };
}
