import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
import type { CardSourceSpec } from "@/ipc/cppParser";

/** Local UI contracts only: no React, state, runtime imports or component ownership. */
export type PreviewMode = "para_check" | "param_map" | "chart_map";

export interface ChartSourceJumpDetails {
  selection?: { line: number; value: string; ordinal: number; columnStart?: number; columnEnd?: number };
}

export interface SourceEditorBinding {
  sessionId: number;
  revision: number;
  onPatch: (transaction: SourcePatchTransaction) => boolean;
  filePath: string;
  importRevision: number;
  resolveFilePath: string | null;
  text: string;
  savedText: string;
  getText: () => string;
  onTextChange: (text: string) => boolean;
  onSave: () => Promise<void>;
  onSourceJump: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}

export interface SourceOverride {
  label: string;
  spec: CardSourceSpec;
  details?: ChartSourceJumpDetails;
}

export interface ChartPreviewTarget {
  label: string;
}
