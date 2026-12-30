import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
import type { CardSourceSpec } from "@/ipc/cppParser";

/** Local UI contracts only: no React, state, runtime imports or component ownership. */
export type Isp7sPreviewMode = "para_check" | "param_map" | "chart_map";

export interface Isp7sChartSourceJumpDetails {
  selection?: { line: number; value: string; ordinal: number; columnStart?: number; columnEnd?: number };
}

export interface Isp7sSourceEditorBinding {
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
  onSourceJump: (label: string, spec: CardSourceSpec, details?: Isp7sChartSourceJumpDetails) => void;
}

export interface Isp7sSourceOverride {
  label: string;
  spec: CardSourceSpec;
  details?: Isp7sChartSourceJumpDetails;
}

export interface Isp7sSourceJumpRequest extends Isp7sSourceOverride {
  filePath: string;
  key: number;
}

export interface Isp7sChartPreviewTarget {
  label: string;
}
