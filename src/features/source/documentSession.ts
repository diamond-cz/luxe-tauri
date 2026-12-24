/** Main-WebView document state. No React, IPC, filesystem or persistent configuration. */
let nextSessionId = 0;

export interface SourceCodeDraft {
  sessionId: number;
  filePath: string;
  text: string;
  savedText: string;
  initialText: string;
  lineEnding: "\n" | "\r\n";
  version: number;
  loadVersion: number;
}

export interface DocumentFileBaseline {
  canonical_path: string;
  disk_token: string;
  encoding: string;
  newline: "lf" | "crlf" | "mixed";
}

export interface DocumentSession {
  baseline?: DocumentFileBaseline;
  draft: SourceCodeDraft;
  importRevision: number;
  past: string[];
  future: string[];
}

export const DOCUMENT_HISTORY_BYTES = 8 * 1024 * 1024;
export const DOCUMENT_HISTORY_STEPS = 100;
// Logical UTF-16 payload, not a hard JS/WebView heap bound. Equal primitive
// string values are charged once; JS does not expose their allocation identity.
export const DOCUMENT_TEXT_BYTES = 64 * 1024 * 1024;
export const DOCUMENT_SINGLE_TEXT_BYTES = 32 * 1024 * 1024;
export class DocumentCapacityError extends Error {
  readonly code = "capacity";
  constructor(detail = "document-text-capacity") { super(detail); }
}
export function documentSessionTexts(session: DocumentSession): string[] {
  return [session.draft.text, session.draft.savedText, session.draft.initialText, ...session.past, ...session.future];
}
export function retainedDocumentTextBytes(sessions: Iterable<DocumentSession>, reservations: Iterable<readonly string[]> = []): number {
  const unique = new Set<string>();
  for (const session of sessions) for (const text of documentSessionTexts(session)) unique.add(text);
  for (const texts of reservations) for (const text of texts) unique.add(text);
  let bytes = 0;
  for (const text of unique) bytes += text.length * 2;
  return bytes;
}
export function assertDocumentTextSize(text: string): void {
  if (text.length * 2 > DOCUMENT_SINGLE_TEXT_BYTES) throw new DocumentCapacityError();
}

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

export function openDocument(filePath: string, rawText: string, importRevision: number, previous?: DocumentSession, baseline?: DocumentFileBaseline): DocumentSession {
  // Reimport and route remount never silently replace an edited session.
  if (previous && (sourceDraftDirty(previous.draft) || previous.importRevision === importRevision)) return previous;
  const normalized = normalizeSourceText(rawText);
  return {
    draft: { sessionId: previous?.draft.sessionId ?? ++nextSessionId, filePath, ...normalized, savedText: normalized.text, initialText: normalized.text,
      version: previous ? previous.draft.version + 1 : 0, loadVersion: (previous?.draft.loadVersion ?? 0) + 1 },
    importRevision, baseline, past: [], future: [],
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
export function acknowledgeDocumentSave(session: DocumentSession, saved: SourceCodeDraft, diskToken?: string): DocumentSession {
  if (saved.sessionId !== session.draft.sessionId || saved.filePath !== session.draft.filePath || saved.loadVersion !== session.draft.loadVersion) return session;
  return { ...session, baseline: session.baseline && diskToken ? { ...session.baseline, disk_token: diskToken } : session.baseline,
    draft: { ...session.draft, savedText: saved.text } };
}
