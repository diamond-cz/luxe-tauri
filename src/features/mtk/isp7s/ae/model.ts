import type { FieldEntry } from "@/types/cpp_parser";

export type HsTargetTermId = "BT" | "MT" | "DT";

export type NsTargetTermId = "NorT" | "BT" | "DT";

export type HsWeightToneId = "target" | "dark" | "middle" | "bright";

export interface HsWeightSource {
  bvPath: string;
  drB2dPath: string;
  midPath: string;
  matrixPath: string;
  bvAxis: number[];
  bvAxisFields: Array<FieldEntry | null>;
  drB2dRows: number[][];
  drB2dFields: Array<Array<FieldEntry | null>>;
  midAxis: number[];
  midAxisFields: Array<FieldEntry | null>;
  values: number[][][][];
  valueFields: Array<Array<Array<Array<FieldEntry | null>>>>;
  fields: FieldEntry[];
}

export interface HsAreaSource {
  rowHeaderPath: string;
  columnHeaderPath: string;
  valuePath: string;
  rowCountPath: string;
  columnCountPath: string;
  rowCount: number;
  columnCount: number;
  rowHeaders: number[];
  rowHeaderFields: Array<FieldEntry | null>;
  columnHeaders: number[];
  columnHeaderFields: Array<FieldEntry | null>;
  values: number[][];
  valueFields: Array<Array<FieldEntry | null>>;
  fields: FieldEntry[];
}

export interface HsAreaSourceConfig {
  rowHeaderPath: string;
  columnHeaderPath: string;
  valuePath: string;
  rowCountPath: string;
  columnCountPath: string;
}

export interface HsYSource {
  midLowField: FieldEntry | null;
  midHighField: FieldEntry | null;
  darkHighField: FieldEntry | null;
  ltmBlendField: FieldEntry | null;
  brightBvFields: Array<FieldEntry | null>;
  brightestFields: Array<FieldEntry | null>;
  pseudoBvFields: Array<FieldEntry | null>;
  pseudoClipFields: Array<FieldEntry | null>;
  pseudoDeltaFields: Array<Array<FieldEntry | null>>;
  fields: FieldEntry[];
}

export interface NsLowBndBounds {
  low: number;
  limit: number;
}

export interface NsProbabilityCurve {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  fields: Record<NsProbabilityCurveFieldId, FieldEntry | null>;
}

export type NsProbabilityCurveFieldId = "x0" | "x1" | "y0" | "y1";

export type NsNorTFlatSettingId = "nsEn" | "nsPcnt" | "flatThd";

export interface NsNorTSource {
  bvPath: string;
  thdPath: string;
  bvValues: number[];
  thdValues: number[];
  bvFields: Array<FieldEntry | null>;
  thdFields: Array<FieldEntry | null>;
  nsEvdDefinePath: string;
  nsEvdIntervalValues: number[];
  nsEvdIntervalFields: Array<FieldEntry | null>;
  nsEvdDefineValues: number[];
  nsEvdDefineFields: Array<FieldEntry | null>;
  flatSettings: Record<NsNorTFlatSettingId, {
    label: string;
    path: string;
    value: number;
    field: FieldEntry | null;
  }>;
  flatProb: NsProbabilityCurve;
  skyProb?: NsProbabilityCurve;
  skySuppressionField?: FieldEntry | null;
  fields: FieldEntry[];
}

export interface NsAreaComputation {
  interpolatedThd: number;
  flatThd: number;
  interpolatedProb: number;
  flatMixedThd: number;
  interpolatedSkyProb: number;
  finalThd: number;
}

export interface FaceBvDrTableSource {
  title: string;
  valuePath: string;
  columnHeaderPath: string;
  rowHeaderPath: string;
  rowHeaders: number[];
  rowHeaderFields: Array<FieldEntry | null>;
  columnHeaders: number[];
  columnHeaderFields: Array<FieldEntry | null>;
  values: number[][];
  valueFields: Array<Array<FieldEntry | null>>;
  fields: FieldEntry[];
}

export interface FaceProbTableRow {
  label: string;
  path: string;
  values: string[];
  fields: Array<FieldEntry | null>;
}

export interface FaceProbSource {
  rows: FaceProbTableRow[];
  fields: FieldEntry[];
}

export interface FaceProbabilityAxis {
  x0: number;
  x1: number;
  fields: FieldEntry[];
}

export interface FaceCwrBounds {
  low: number;
  high: number;
  fields: FieldEntry[];
}

export interface FaceFbtSource {
  cwrBounds: FaceCwrBounds | null;
  fdTh: FaceBvDrTableSource;
  nsFdTh: FaceBvDrTableSource;
  fdMinTh: FaceBvDrTableSource;
  nsFdMinTh: FaceBvDrTableSource;
  oeth: FaceBvDrTableSource;
  nsOeth: FaceBvDrTableSource;
  faceProb: FaceProbSource;
  fddrRa: FaceProbSource;
  fdszRa: FaceProbSource;
  faceStsSize: FaceProbabilityAxis;
  faceStsLoc: FaceProbabilityAxis;
  fields: FieldEntry[];
}

export interface NormalTargetFormulaSource {
  mainTarget: string | null;
  mainWeight: string | null;
  hsTargets: Array<string | null>;
  hsWeights: Array<string | null>;
  hsTarget?: string | null;
  hsWeight?: string | null;
  nsTarget: string | null;
  nsProb: string | null;
  nsTargetSource?: string;
}

export interface NormalTargetParameterValues {
  mainTarget: number;
  mainWeight: number;
  hsTargets: number[];
  hsWeights: number[];
  nsTarget: number;
  nsProb: number;
}

export interface FaceTargetInputs {
  bv: number;
  dr: number;
  cwv: number;
  fdy: number;
  faceProb: number;
  faceStsSize: number;
  faceStsLoc: number;
  nsProb: number;
  exifNormalTarget: number;
  parameterNormalTarget: number;
  aeTarget: number;
  exifCwrLowBound: number;
  exifCwrHighBound: number;
  oeSys: number;
  fddr: number;
  fdsz: number;
  exifFdszRa: number;
  useParameterFdszRaForExif: boolean;
  exifThreshold: number;
  fltMode: boolean;
}

export interface HsYFinalYComparison {
  exifBtFinalY: number;
  greenSuppressDelta: number;
  parameterCorrectedY: number;
  parameterBtFinalY: number;
}
