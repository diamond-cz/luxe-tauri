import { useMemo } from "react";
import { useSourceDraft } from "@/hooks/useSourceDraft";
import type { Isp7sSchemaRoot } from "@/types/isp7s";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { ParaCheckMode } from "./ParaCheckMode";

/** bcompare owns an AE reader, never borrows the active LTM/TNC editor binding. */
export function AeParameterCompare({ filePath, importRevision, schema, tomlData, onSourceJump }: {
  filePath: string; importRevision: number; schema: Isp7sSchemaRoot; tomlData: Record<string, string>;
  onSourceJump: Isp7sSourceEditorBinding["onSourceJump"];
}) {
  const source = useSourceDraft(filePath, importRevision);
  const binding = useMemo<Isp7sSourceEditorBinding | null>(() => source.draft && source.displayPath === filePath ? {
    filePath, importRevision, sessionId: source.draft.sessionId, revision: source.draft.version,
    resolveFilePath: source.dirty && !source.tempReady ? null : source.resolvePath,
    text: source.draft.text, savedText: source.draft.savedText, getText: source.getText,
    onPatch: source.onPatch, onTextChange: source.onTextChange, onSave: source.onSave, onSourceJump,
  } : null, [filePath, importRevision, source.draft, source.displayPath, source.dirty, source.tempReady, source.resolvePath,
    source.getText, source.onPatch, source.onTextChange, source.onSave, onSourceJump]);
  return <div className="flex h-full min-h-0 flex-col">
    {source.error && <div role="alert" className="px-3 py-1 text-xs" style={{ color: "var(--colorPaletteRedForeground1)" }}>{source.error}</div>}
    <div className="min-h-0 flex-1"><ParaCheckMode filePath={filePath} schema={schema} tomlData={tomlData} sourceEditor={binding} /></div>
  </div>;
}
