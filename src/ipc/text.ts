import { call } from "./client";
import { i18n } from "@/locales/i18n";
import type { DocumentFileResponse, DocumentFileRefresh, DocumentFileIdentity, DocumentFileSnapshot, DocumentFileSaved, DocumentCopyTarget } from "@/types/ipc";

export class DocumentFileError extends Error {
  constructor(readonly code: string, readonly detail: string, readonly nativeCode?: number | null, readonly recovery: string[] = []) {
    const key = ["input_pending", "conflict", "encoding", "capacity", "mixed_newlines", "stale_projection", "missing_baseline", "same_source", "target_open", "parse_busy", "recovery_required"].includes(code) ? code : "io";
    super(String(i18n.t(`document.error.${key}`, { detail, paths: recovery.join("\n"), code: nativeCode ?? "unknown" })));
  }
}
function documentValue<T>(result: DocumentFileResponse<T>): T {
  if (result.status === "error") throw new DocumentFileError(result.code, result.message, result.native_code, result.recovery);
  return result.value;
}
export const resolveDocumentFile = async (path: string) =>
  documentValue(await call<DocumentFileResponse<DocumentFileIdentity>>("resolve_document_file", { path }));
export const openDocumentFile = async (path: string) =>
  documentValue(await call<DocumentFileResponse<DocumentFileSnapshot>>("open_document_file", { path }));
export const refreshDocumentFile = async (diskToken: string) =>
  documentValue(await call<DocumentFileResponse<DocumentFileRefresh>>("refresh_document_file", { diskToken }));
export const releaseDocumentFile = (diskToken: string) =>
  call<void>("release_document_file", { diskToken });
export const saveDocumentFile = async (path: string, expectedDiskToken: string, contents: string) =>
  documentValue(await call<DocumentFileResponse<DocumentFileSaved>>("save_document_file", { path, expectedDiskToken, contents }));

export const prepareDocumentCopy = async (path: string) =>
  documentValue(await call<DocumentFileResponse<DocumentCopyTarget>>("prepare_document_copy", { path }));
export const saveDocumentCopy = async (sourceToken: string, targetToken: string, contents: string) =>
  documentValue(await call<DocumentFileResponse<null>>("save_document_copy", { sourceToken, targetToken, contents }));

export const readTextFile = (path: string) => call<string>("read_text_file", { path });

export const writeTextFile = (path: string, contents: string) =>
  call<void>("write_text_file", { path, contents });

export const writeTempTextFile = (nameHint: string, contents: string) =>
  call<string>("write_temp_text_file", { nameHint, contents });
