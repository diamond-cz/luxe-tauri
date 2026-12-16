import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { tabButtonStyle, tabStripWrapStyle } from "./chartMapTabStyles";
import {
  DndContext, closestCenter, PointerSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, rectSortingStrategy, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowSync24Regular, ChevronDown24Regular, ChevronUp24Regular, Code24Regular, DataHistogram24Regular, DataScatter24Regular, LayoutColumnThree24Regular, LayoutRowThree24Regular, LayoutRowTwoSplitTop24Regular, Save24Regular, TableLink24Regular } from "@fluentui/react-icons";
import { Panel, PanelGroup } from "react-resizable-panels";
import { useTranslation } from "react-i18next";
import { Button } from "@fluentui/react-components";

import {
  cppGetFieldsAtPath,
  cppGetFieldsInRange,
  cppResolveCardSource,
  type CardSourceSpec,
  type Isp6sSchemaRoot,
} from "@/ipc/cppParser";
import { HoverTooltip } from "@/components/common/HoverTooltip";
import { ResizeHandle } from "@/components/common/ResizeHandle";
import { useIsp6sVisualStore } from "@/stores/isp6sVisualStore";
import { loadImageTomlFieldsBatchShared, type ImageEntry } from "@/ipc/imageScan";
import type { FieldEntry } from "@/types/cpp_parser";
import { FaceLinkFormula } from "./FaceLinkFormula";
import { BackSceneTargetFormula, FaceTargetFormula, NormalTargetFormula } from "./DerivedTargetFormula";
import { FormulaHelpPopover } from "./FormulaHeader";
import { NsAreaFormulaDetails } from "./NsAreaFormulaDetails";
import { NsProbabilityFormulaDetails } from "./NsProbabilityFormulaDetails";

type ChartTabId = "MainT" | "HS" | "NS" | "ABL" | "Face" | "Face_FLT" | "Touch";
type StepperDirection = "up" | "down";
type MidChartMode = "thd" | "corr_mid" | "b2d_ori" | "b2d_corr";
type MidChartSource = "mid" | "mid_value" | "corr_dr_midratio" | "dr_midratio_ori" | "b2d";
type BindingPanelKind = "bv" | "mid";
type MainTMetricCardId = "mainThd" | "mtwv" | "mainTarget";
type HsMetricCardId = "hsTarget" | "hsY" | "hsWeight" | "hsBright" | "hsMiddle" | "hsDark";
type HsAreaLayoutMode = "auto" | "horizontal" | "vertical";
type HsAreaLayoutColumns = 1 | 2 | 3;
const HS_AREA_CARD_MIN_WIDTH = 360;
const HS_AREA_CARD_GAP = 12;
const HS_AREA_TWO_COLUMN_MIN_WIDTH = HS_AREA_CARD_MIN_WIDTH * 2 + HS_AREA_CARD_GAP;
const HS_AREA_THREE_COLUMN_MIN_WIDTH = HS_AREA_CARD_MIN_WIDTH * 3 + HS_AREA_CARD_GAP * 2;
type HsTargetTermId = "BT" | "MT" | "DT";
const MAIN_T_BV_HEATMAP_KEY = "MainT_base_exp_tbl";
const HS_AREA_HEATMAP_KEYS: Record<HsTargetTermId, string> = {
  BT: "HS_BrightArea",
  MT: "HS_MiddleArea",
  DT: "HS_DarkArea",
};
type HsTargetFormulaMode = "full" | "compact";
type NsMetricCardId = "nsTarget" | "nsProb" | "nsNorT" | "nsBT" | "nsDT";
type NsTargetTermId = "NorT" | "BT" | "DT";
type NsAreaToneId = "NorT" | "BT";
type HsWeightToneId = "target" | "dark" | "middle" | "bright";
type HsWeightCellTarget =
  | { kind: "bv"; bvIndex: number }
  | { kind: "dr"; bvIndex: number; drIndex: number }
  | { kind: "mid"; midIndex: number }
  | { kind: "value"; bvIndex: number; drIndex: number; midIndex: number; channelIndex: number };
type HsAreaCellTarget =
  | { kind: "rowHeader"; rowIndex: number }
  | { kind: "columnHeader"; columnIndex: number }
  | { kind: "value"; rowIndex: number; columnIndex: number };

interface Props {
  filePath: string;
  sourceBasePath: string;
  schema:   Isp6sSchemaRoot;
  entries: ImageEntry[];
  imageDataRevision?: number;
  currentImagePath?: string;
  visibleHeatmapPaths?: string[] | null;
  selectedHeatmapPaths?: string[];
  tomlData: Record<string, string>;
  active?: boolean;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  activeCard?: string;
  activeCardKey?: number;
  focusTarget?: ChartFocusTarget | null;
  onFocusHandled?: (key: number) => void;
  sourceRevision?: number;
  sourceDraftText?: string | null;
  sourceInitialText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}

export interface ChartSourceJumpDetails {
  selection?: { line: number; value: string; ordinal: number; columnStart?: number; columnEnd?: number };
}

interface ChartFocusTarget {
  label: string;
  key:   number;
}

interface ChartSection {
  id:    string;
  title: string;
  subtitle?: string;
  rows:  ChartRow[];
}

interface ChartRow {
  id:     string;
  line:   number;
  label:  string;
  path:   string;
  values: string[];
}

interface MainTargetThresholdRow {
  label:  "BV" | "Base" | "Exp";
  path:   string;
  values: string[];
  fields: FieldEntry[];
}

interface MtwvTableRow {
  id:     string;
  line:   number;
  path:   string;
  values: string[];
  fields: FieldEntry[];
}

interface MtwvSource {
  path: string;
  rows: MtwvTableRow[];
}

interface HsWeightSource {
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

interface HsAreaSource {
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

interface HsAreaSourceConfig {
  rowHeaderPath: string;
  columnHeaderPath: string;
  valuePath: string;
  rowCountPath: string;
  columnCountPath: string;
}

interface HsYSource {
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

interface HsYTableEditing {
  source: HsYSource | null;
  editable: boolean;
  onPreview: (field: FieldEntry, value: string) => void;
  onCommit: (field: FieldEntry, value: string) => boolean;
  onSourceJump?: (field: FieldEntry, value: string) => void;
}

interface MidCurveSource {
  x1: string[];
  y1: string[];
  x2: string[];
  y2: string[];
}

interface B2dCurveSource {
  x: string[];
  y: string[];
}

interface B2dCorrCurveSource {
  value: string[];
  x1: string[];
  y1: string[];
  x2: string[];
  y2: string[];
}

interface BindingEntry {
  id: string;
  label: string;
  path: string;
  values: string[];
}

interface NsLowBndBounds {
  low: number;
  limit: number;
}

type NsDtCellId = "darkY" | "thd" | "limit";

interface NsDtSource {
  darkYPath: string;
  thdPath: string;
  limitPath: string;
  darkYValue: number;
  thdValue: number;
  limitValue: number;
  darkYField: FieldEntry | null;
  thdField: FieldEntry | null;
  limitField: FieldEntry | null;
  fields: FieldEntry[];
}

interface NsProbabilityCurveSource {
  bv: NsProbabilityCurve;
  cdf: NsProbabilityCurve;
  fields: FieldEntry[];
}

interface NsProbabilityCurve {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  fields: Record<NsProbabilityCurveFieldId, FieldEntry | null>;
}

type NsProbabilityCurveId = "bv" | "cdf";
type NsProbabilityCurveFieldId = "x0" | "x1" | "y0" | "y1";
type NsProbabilityCurveCellTarget = {
  curveId: NsProbabilityCurveId;
  fieldId: NsProbabilityCurveFieldId;
};

type NsNorTCellTarget =
  | { kind: "thdTable"; row: "bv" | "thd"; index: number }
  | { kind: "evdDefine"; row: "interval" | "pcnt"; index: number }
  | { kind: "flatSetting"; id: NsNorTFlatSettingId }
  | { kind: "flatProb" | "skyProb"; fieldId: NsProbabilityCurveFieldId };
type NsNorTFlatSettingId = "nsEn" | "nsPcnt" | "flatThd";
interface NsAreaCellPreview { field: FieldEntry; value: string }

interface NsNorTSource {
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

interface NsAreaComputation {
  interpolatedThd: number;
  flatThd: number;
  interpolatedProb: number;
  flatMixedThd: number;
  interpolatedSkyProb: number;
  finalThd: number;
}

interface TouchSourceValue {
  path: string;
  value: number;
  field: FieldEntry | null;
}

interface TouchTargetSource {
  cwrLowBound: TouchSourceValue;
  cwrHighBound: TouchSourceValue;
  meterWeight: TouchSourceValue;
  meterYLowBound: TouchSourceValue;
  meterYHighBound: TouchSourceValue;
  meterStableMax: TouchSourceValue;
  meterStableMin: TouchSourceValue;
  fields: FieldEntry[];
}

type TouchMeterParamId = "meterWeight" | "yLow" | "yHigh";
type TouchMeterParamDrafts = Record<TouchMeterParamId, string>;
type FaceMetricCardId = "backSceneTargetFormula" | "faceLinkTargetFormula" | "fbtTarget" | "normalTarget" | "fbtTh" | "fdThGroup" | "fdMinThGroup" | "oethGroup";
type FaceFbtTableKey = "fdTh" | "nsFdTh" | "fdMinTh" | "nsFdMinTh" | "oeth" | "nsOeth";

function faceSyncPartner(tableKey: FaceFbtTableKey): FaceFbtTableKey | null {
  switch (tableKey) {
    case "fdTh": return "fdMinTh";
    case "fdMinTh": return "fdTh";
    case "nsFdTh": return "nsFdMinTh";
    case "nsFdMinTh": return "nsFdTh";
    default: return null;
  }
}

function faceSyncModeKey(faceTab: "Face" | "Face_FLT", tableKey: FaceFbtTableKey): string | null {
  if (!faceSyncPartner(tableKey)) return null;
  return `${faceTab}_${tableKey.startsWith("ns") ? "nsFd" : "fd"}`;
}

type FaceBvDrCellTarget =
  | { kind: "rowHeader"; rowIndex: number }
  | { kind: "columnHeader"; columnIndex: number }
  | { kind: "value"; rowIndex: number; columnIndex: number };

type FaceProbCellTarget = { rowIndex: number; columnIndex: number };

interface FaceBvDrTableSource {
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

interface FaceFbtTableItem {
  tableKey: FaceFbtTableKey;
  title: string;
  source: FaceBvDrTableSource | null;
  result: number;
}

interface BvHeatmapPoint {
  path: string;
  bv: number;
}

interface FaceHeatmapPoint extends BvHeatmapPoint {
  dr: number;
  nsProb: number;
  faceProb: number;
  faceSz: number;
  fddr: number;
  selected: boolean;
}

interface FaceScatterPoint {
  path: string;
  x: number;
  y: number;
  bv: number;
  dr: number;
  selected: boolean;
  current: boolean;
}

interface FaceAxisHeatmapPoint {
  path: string;
  value: number;
}

interface HsAreaHeatmapPoint {
  path: string;
  bv: number;
  axis: number;
}

interface HsYPseudoPoint {
  path: string;
  bv: number;
  clip: number;
  deltaY: number;
  selected: boolean;
}

interface FaceProbTableRow {
  label: string;
  path: string;
  values: string[];
  fields: Array<FieldEntry | null>;
}

interface FaceProbSource {
  rows: FaceProbTableRow[];
  fields: FieldEntry[];
}

interface FaceProbabilityAxis {
  x0: number;
  x1: number;
  fields: FieldEntry[];
}

interface FaceCwrBounds {
  low: number;
  high: number;
  fields: FieldEntry[];
}

interface FaceFbtSource {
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

interface NormalTargetFormulaSource {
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

interface NormalTargetParameterValues {
  mainTarget: number;
  mainWeight: number;
  hsTargets: number[];
  hsWeights: number[];
  nsTarget: number;
  nsProb: number;
}

const CHART_TABS: ChartTabId[] = ["MainT", "HS", "NS", "ABL", "Face", "Face_FLT", "Touch"];
const SOURCE_NUMBER_RE = /[-+]?(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g;
const MAIN_T_METRIC_CARD_ORDER: MainTMetricCardId[] = ["mainThd", "mtwv", "mainTarget"];
const HS_METRIC_CARD_ORDER: HsMetricCardId[] = ["hsTarget", "hsY", "hsWeight", "hsBright", "hsMiddle", "hsDark"];
const HS_Y_DYNAMIC_RANGE_PATH = "[0][3][1][34]" as const;
const HS_Y_MID_LOW_PATH = `${HS_Y_DYNAMIC_RANGE_PATH}.0` as const;
const HS_Y_MID_HIGH_PATH = `${HS_Y_DYNAMIC_RANGE_PATH}.1` as const;
const HS_Y_DARK_LIMIT_PATH = "[0][3][1].102" as const;
const HS_Y_BRIGHT_BV_PATH = "[0][3][1][25]" as const;
const HS_Y_BRIGHTEST_PATH = "[0][3][1][26]" as const;
const HS_Y_BRIGHT_NODE_COUNT = 7;
const HS_Y_PSEUDO_BV_PATH = "[0][3][1][29]" as const;
const HS_Y_PSEUDO_CLIP_PATH = "[0][3][1][31]" as const;
const HS_Y_PSEUDO_DELTA_PATH = "[0][3][1][32]" as const;
const HS_Y_PSEUDO_HEATMAP_KEY = "HS_Y_Pseudo_Y";
const HS_Y_PSEUDO_ROW_COUNT = 3;
const HS_Y_PSEUDO_COLUMN_COUNT = 8;
const HS_Y_LTM_BLEND_PATH = "[0][3][1].97" as const;
const HS_Y_EXIF_KEYS = {
  DT: "AE_TAG_HSV6_DT_FINAL_Y",
  MT: "AE_TAG_HSV6_MT_FINAL_Y",
  BT: "AE_TAG_HSV6_BT_FINAL_Y",
  CLIP: "AE_TAG_OEV6_Final_OE",
  LE_OE: "AE_TAG_OEV6_RGBMax_OE",
  LTM_OE: "AE_TAG_OEV6_LTM_OE",
  BT_ORIG: "AE_TAG_HSV6_BT_ORIG_Y",
  BT_OECORR: "AE_TAG_HSV6_BT_OECORR_Y",
  BT_FINAL: "AE_TAG_HSV6_BT_FINAL_Y",
} as const;
const NS_METRIC_CARD_ORDER: NsMetricCardId[] = ["nsTarget", "nsProb", "nsNorT", "nsBT", "nsDT"];
const HS_TARGET_TERM_ORDER: HsTargetTermId[] = ["BT", "MT", "DT"];
const NS_TARGET_TERM_ORDER: NsTargetTermId[] = ["NorT", "BT", "DT"];
const HS_TARGET_AREA_CARD_BY_ID: Record<string, HsMetricCardId> = {
  BT: "hsBright",
  MT: "hsMiddle",
  DT: "hsDark",
};
const NS_TARGET_AREA_CARD_BY_ID: Record<NsTargetTermId, NsMetricCardId> = {
  NorT: "nsNorT",
  BT: "nsBT",
  DT: "nsDT",
};
const HS_TARGET_WEIGHT_TONE_BY_ID: Record<HsTargetTermId, HsWeightToneId> = {
  BT: "bright",
  MT: "middle",
  DT: "dark",
};
const HS_TARGET_AREA_LABEL_BY_ID: Record<string, string> = {
  BT: "HS Bright Area 卡片",
  MT: "HS Middle Area 卡片",
  DT: "HS Dark Area 卡片",
};
const MAIN_TARGET_CWV_KEY = "AE_TAG_FACE_20_CWV";
const HS_TARGET_CWV_KEY = "AE_TAG_CWV";
const NS_PROB_KEY = "AE_TAG_NS_PROB";
const NS_STS_CDF_KEY = "AE_TAG_NS_STS_CDF";
const NS_STS_BV_PROB_KEY = "AE_TAG_NS_STS_BVPROB";
const NS_STS_CDF_PROB_KEY = "AE_TAG_NS_STS_CDFPROB";
const NS_EVD_KEY = "AE_TAG_NS_EVD";
const NS_LOWBND_THD_PATH = "[0][3][1].30" as const;
const NS_LOWBND_THD_LIMIT_PATH = "[0][3][1].31" as const;
const NS_DT_DARK_Y_PATH = "[0][3][1].29" as const;
const NS_NORT_EVD_DARKEST_PATH = "[0][3][1].33" as const;
const NS_NORT_EVD_BRIGHTEST_PATH = "[0][3][1].32" as const;
const NS_NORT_NS_EN_PATH = "[0][3][1].23" as const;
const NS_NORT_NS_PCNT_PATH = "[0][3][1].24" as const;
const NS_NORT_FLAT_THD_PATH = "[0][3][1].26" as const;
const NS_NORT_FLAT_PROB_X0_PATH = "[0][3][1].34" as const;
const NS_NORT_FLAT_PROB_Y0_PATH = "[0][3][1].35" as const;
const NS_NORT_FLAT_PROB_X1_PATH = "[0][3][1].36" as const;
const NS_NORT_FLAT_PROB_Y1_PATH = "[0][3][1].37" as const;
const NS_NORT_BV_PATH = "[0][3][1][54]" as const;
const NS_NORT_THD_PATH = "[0][3][1][56]" as const;
const NS_BT_THD_PATH = "[0][3][1][55]" as const;
const NS_BT_NS_PCNT_PATH = "[0][3][1].27" as const;
const NS_BT_SKYSUP_EN_PATH = "[0][3][1].42" as const;
const NS_BT_SKY_PROB_X0_PATH = "[0][3][1].43" as const;
const NS_BT_SKY_PROB_Y0_PATH = "[0][3][1].44" as const;
const NS_BT_SKY_PROB_X1_PATH = "[0][3][1].45" as const;
const NS_BT_SKY_PROB_Y1_PATH = "[0][3][1].46" as const;
const NS_BV_PROB_X0_PATH = "[0][3][1].38" as const;
const NS_BV_PROB_Y0_PATH = "[0][3][1].39" as const;
const NS_BV_PROB_X1_PATH = "[0][3][1].40" as const;
const NS_BV_PROB_Y1_PATH = "[0][3][1].41" as const;
const NS_CDF_PROB_X0_PATH = "[0][3][1][12].0" as const;
const NS_CDF_PROB_X1_PATH = "[0][3][1][12].1" as const;
const NS_CDF_PROB_Y0_PATH = "[0][3][1][13].0" as const;
const NS_CDF_PROB_Y1_PATH = "[0][3][1][13].1" as const;
const NS_PROBABILITY_SOURCE_PATHS = [
  NS_BV_PROB_X0_PATH,
  NS_BV_PROB_Y0_PATH,
  NS_BV_PROB_X1_PATH,
  NS_BV_PROB_Y1_PATH,
  NS_CDF_PROB_X0_PATH,
  NS_CDF_PROB_X1_PATH,
  NS_CDF_PROB_Y0_PATH,
  NS_CDF_PROB_Y1_PATH,
] as const;
const NS_PROBABILITY_SOURCE_KEYWORDS = [
  NS_PROB_KEY,
  NS_STS_BV_PROB_KEY,
  NS_STS_CDF_PROB_KEY,
  NS_STS_CDF_KEY,
] as const;
const NS_PROBABILITY_CURVE_FIELD_ORDER: NsProbabilityCurveFieldId[] = ["x0", "x1", "y0", "y1"];
const MTWV_VALUE_KEY = "AE_TAG_MTV6_MAINT_Y";
const MTWV_WEIGHT_TABLE_PATH = "[0][3][1][20]" as const;
const FACE_CWV_KEYS = ["AE_TAG_FACE_20_CWV", "AE_TAG_CWV"] as const;
const FACE_FBT_FDY_KEY = "AE_TAG_FBT_FDY";
const FACE_PROB_KEYS = ["AE_TAG_FACE_PROB", "AE_TAG_PROB_FACE"] as const;
const FACE_STS_SIZE_KEY = "AE_TAG_FACE_STS_SIZE";
const FACE_STS_LOC_KEY = "AE_TAG_FACE_STS_LOC";
const FACE_NORMAL_TARGET_KEY = "AE_TAG_FACE_20_NORMAL_TARGET";
const FACE_AE_TARGET_KEY = "AE_TAG_AE_TARGET";
const FACE_CWR_LOW_BOUND_KEY = "AE_TAG_FACE_LOW_BOUND";
const FACE_CWR_HIGH_BOUND_KEY = "AE_TAG_FACE_HIGH_BOUND";
const FACE_CWR_LOW_BOUND_PATH = "[0][4][1].19";
const FACE_CWR_HIGH_BOUND_PATH = "[0][4][1].20";
const FACE_FBT_OE_SYS_KEY = "AE_TAG_FBT_OE_SYS";
const FACE_FBT_TARGET_KEY = "AE_TAG_FBT_TARGET";
const FACE_FBT_FDDR_KEY = "AE_TAG_FBT_FDDR";
const FACE_FBT_FDDR_RA_KEY = "AE_TAG_FBT_FDDR_RA";
const FACE_FBT_DR_KEY = "AE_TAG_FBT_DR";
const FACE_FBT_FDTH_KEY = "AE_TAG_FBT_FDTH";
const FACE_FBT_FDMINTH_KEY = "AE_TAG_FBT_FDMINTH";
const FACE_FBT_OETH_KEY = "AE_TAG_FBT_OETH";
const FACE_FLT_TARGET_KEY = "AE_TAG_FLT_TARGET";
const FACE_FLT_FDDR_KEY = "AE_TAG_FLT_FDDR";
const FACE_FLT_FDDR_RA_KEY = "AE_TAG_FLT_FDDR_RA";
const FACE_FLT_FDY_KEY = "AE_TAG_FLT_FDY";
const FACE_FLT_FDSZ_KEY = "AE_TAG_FLT_FDSZ";
const FACE_FLT_FDSZ_RA_KEY = "AE_TAG_FLT_FDSZ_RA";
const FACE_FLT_OE_SYS_KEY = "AE_TAG_FLT_OE_SYS";
const FACE_FLT_DR_KEY = "AE_TAG_FLT_DR";
const FACE_FLT_FDTH_KEY = "AE_TAG_FLT_FDTH";
const FACE_FLT_FDMINTH_KEY = "AE_TAG_FLT_FDMINTH";
const FACE_FLT_OETH_KEY = "AE_TAG_FLT_OETH";
const FACE_FBT_FD_ROW_HEADER_PATH = "[0][4][1][17]" as const;
const FACE_FBT_FD_DR_HEADER_PATH = "[0][4][1][20]" as const;
const FACE_FBT_FDTH_TABLE_PATH = "[0][4][1][22]" as const;
const FACE_FBT_FDMINTH_TABLE_PATH = "[0][4][1][23]" as const;
const FACE_FBT_OETH_TABLE_PATH = "[0][4][1][21]" as const;
const FACE_FBT_NS_FD_ROW_HEADER_PATH = "[0][4][1][24]" as const;
const FACE_FBT_NS_DR_HEADER_PATH = "[0][4][1][27]" as const;
const FACE_FBT_NS_OETH_TABLE_PATH = "[0][4][1][28]" as const;
const FACE_FBT_NS_FDTH_TABLE_PATH = "[0][4][1][29]" as const;
const FACE_FBT_NS_FDMINTH_TABLE_PATH = "[0][4][1][30]" as const;
const FACE_FLT_BV_HEADER_PATH = "[0][4][1][31]" as const;
const FACE_FLT_DR_HEADER_PATH = "[0][4][1][34]" as const;
const FACE_FLT_OETH_TABLE_PATH = "[0][4][1][35]" as const;
const FACE_FLT_FDTH_TABLE_PATH = "[0][4][1][36]" as const;
const FACE_FLT_FDMINTH_TABLE_PATH = "[0][4][1][37]" as const;
const FACE_FLT_NS_BV_HEADER_PATH = "[0][4][1][38]" as const;
const FACE_FLT_NS_DR_HEADER_PATH = "[0][4][1][41]" as const;
const FACE_FLT_NS_OETH_TABLE_PATH = "[0][4][1][42]" as const;
const FACE_FLT_NS_FDTH_TABLE_PATH = "[0][4][1][43]" as const;
const FACE_FLT_NS_FDMINTH_TABLE_PATH = "[0][4][1][44]" as const;
const FACE_PROB_TABLE_ROWS = [
  { label: "BV", path: "[0][4][1][7]" },
  { label: "sz_small", path: "[0][4][1][8]" },
  { label: "sz_big", path: "[0][4][1][9]" },
  { label: "loc_near", path: "[0][4][1][10]" },
  { label: "loc_far", path: "[0][4][1][11]" },
] as const;
const FACE_FDDR_TABLE_ROWS = [
  { label: "face_dr", path: "[0][4][1][45]" },
  { label: "face_dr_ra", path: "[0][4][1][46]" },
] as const;
const FACE_FLT_FDDR_TABLE_ROWS = [
  { label: "face_dr", path: "[0][4][2].84" },
  { label: "face_dr_ra", path: "[0][4][2].100" },
] as const;
const FACE_FLT_FDSZ_TABLE_ROWS = [
  { label: "face_sz", path: "[0][4][1][47]" },
  { label: "face_sz_ra", path: "[0][4][1][48]" },
] as const;
const FACE_FLT_FDSZ_SOURCE = `AE.cpp · ${FACE_FLT_FDSZ_TABLE_ROWS.map(({ label, path }) => `${label}: ${path}`).join(" -> ")}`;
const FACE_METRIC_CARD_ORDER: FaceMetricCardId[] = [
  "backSceneTargetFormula",
  "faceLinkTargetFormula",
  "fbtTarget",
  "normalTarget",
  "fbtTh",
  "fdThGroup",
  "fdMinThGroup",
  "oethGroup",
];
const NS_TARGET_INPUTS: Array<{
  id: NsTargetTermId;
  label: string;
  targetLabel: string;
  targetValueKey?: string;
  thdLabel: string;
  yLabel: string;
  thdKeys: string[];
  yKeys: string[];
  recordedThdKey?: string;
}> = [
  {
    id: "NorT",
    label: "NorT",
    targetLabel: "Normal_target",
    thdLabel: "NS_OE_THD",
    yLabel: "NS_Y",
    thdKeys: ["NS_OE_THD", "AE_TAG_NS_NORMAL_FINAL_THD"],
    recordedThdKey: "AE_TAG_NS_NORMAL_FINAL_THD",
    yKeys: ["NS_Y", "AE_TAG_NS_NORMAL_Y"],
  },
  {
    id: "BT",
    label: "BT",
    targetLabel: "Bright_Tone_target",
    targetValueKey: "AE_TAG_NS_BT_TARGET",
    thdLabel: "NS_BrightTone_THD",
    yLabel: "NS_BrightTone_Y",
    thdKeys: ["NS_BrightTone_THD", "AE_TAG_NS_BT_FINAL_THD"],
    recordedThdKey: "AE_TAG_NS_BT_FINAL_THD",
    yKeys: ["NS_BrightTone_Y", "AE_TAG_NS_BT_Y"],
  },
  {
    id: "DT",
    label: "DT",
    targetLabel: "LOWBND_target",
    targetValueKey: "AE_TAG_NS_DT_TARGET",
    thdLabel: "NS_LOWBND_THD",
    yLabel: "NS_LOWBND_Y",
    thdKeys: ["NS_LOWBND_THD", "AE_TAG_NS_DT_THD"],
    yKeys: ["NS_LOWBND_Y", "AE_TAG_NS_DT_Y"],
  },
];
const HS_WEIGHT_CHANNELS: Array<{ id: HsWeightToneId }> = [
  { id: "target" },
  { id: "dark" },
  { id: "middle" },
  { id: "bright" },
];
const HS_WEIGHT_RESULT_ITEMS: Array<{ id: HsWeightToneId; label: string; wetKey: string }> = [
  { id: "target", label: "MT%",     wetKey: "AE_TAG_HSV6_MAINT_WET" },
  { id: "dark",   label: "Dark%",   wetKey: "AE_TAG_HSV6_DT_WET" },
  { id: "middle", label: "Middle%", wetKey: "AE_TAG_HSV6_MT_WET" },
  { id: "bright", label: "Bright%", wetKey: "AE_TAG_HSV6_BT_WET" },
];
const HS_WEIGHT_BV_COLUMN_WIDTH = 42;
const HS_WEIGHT_DR_COLUMN_WIDTH = 52;
const HS_WEIGHT_MID_COLUMN_WIDTH = 150;
const HS_WEIGHT_MINI_TABLE_WIDTH = 120;
const HS_WEIGHT_MID_COLUMN_GAP = (HS_WEIGHT_MID_COLUMN_WIDTH - HS_WEIGHT_MINI_TABLE_WIDTH) / 2;
const HS_WEIGHT_BV_PATH = "[0][3][1][40]" as const;
const HS_WEIGHT_DR_B2D_PATH = "[0][3][1][41]" as const;
const HS_WEIGHT_MID_PATH = "[0][3][1][42]" as const;
const HS_WEIGHT_VALUE_PATH = "[0][3][1][43]" as const;
const HS_BRIGHT_EVD_KEY = "AE_TAG_HS_EVD";
const HS_BRIGHT_AREA_ROW_HEADER_PATH = "[0][3][1][25]" as const;
const HS_BRIGHT_AREA_COLUMN_HEADER_PATH = "[0][3][1][27]" as const;
const HS_BRIGHT_AREA_VALUE_PATH = "[0][3][1][28]" as const;
const HS_BRIGHT_AREA_ROW_COUNT_PATH = "[0][3][1].93" as const;
const HS_BRIGHT_AREA_COLUMN_COUNT_PATH = "[0][3][1].94" as const;
const HS_BRIGHT_AREA_SOURCE_PATHS = [
  HS_BRIGHT_AREA_ROW_HEADER_PATH,
  HS_BRIGHT_AREA_COLUMN_HEADER_PATH,
  HS_BRIGHT_AREA_VALUE_PATH,
  HS_BRIGHT_AREA_ROW_COUNT_PATH,
  HS_BRIGHT_AREA_COLUMN_COUNT_PATH,
] as const;
const HS_BRIGHT_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_BRIGHT_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_BRIGHT_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_BRIGHT_AREA_VALUE_PATH,
  rowCountPath: HS_BRIGHT_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_BRIGHT_AREA_COLUMN_COUNT_PATH,
};
const HS_MIDDLE_CORR_B2M_KEY = "AE_TAG_DRV6_CORR_B2M";
const HS_MIDDLE_AREA_ROW_HEADER_PATH = "[0][3][1][33]" as const;
const HS_MIDDLE_AREA_COLUMN_HEADER_PATH = "[0][3][1][35]" as const;
const HS_MIDDLE_AREA_VALUE_PATH = "[0][3][1][36]" as const;
const HS_MIDDLE_AREA_ROW_COUNT_PATH = "[0][3][1].98" as const;
const HS_MIDDLE_AREA_COLUMN_COUNT_PATH = "[0][3][1].99" as const;
const HS_MIDDLE_AREA_SOURCE_PATHS = [
  HS_MIDDLE_AREA_ROW_HEADER_PATH,
  HS_MIDDLE_AREA_COLUMN_HEADER_PATH,
  HS_MIDDLE_AREA_VALUE_PATH,
  HS_MIDDLE_AREA_ROW_COUNT_PATH,
  HS_MIDDLE_AREA_COLUMN_COUNT_PATH,
] as const;
const HS_MIDDLE_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_MIDDLE_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_MIDDLE_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_MIDDLE_AREA_VALUE_PATH,
  rowCountPath: HS_MIDDLE_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_MIDDLE_AREA_COLUMN_COUNT_PATH,
};
const HS_DARK_AREA_ROW_HEADER_PATH = "[0][3][1][37]" as const;
const HS_DARK_AREA_COLUMN_HEADER_PATH = "[0][3][1][38]" as const;
const HS_DARK_AREA_VALUE_PATH = "[0][3][1][39]" as const;
const HS_DARK_AREA_ROW_COUNT_PATH = "[0][3][1].100" as const;
const HS_DARK_AREA_COLUMN_COUNT_PATH = "[0][3][1].101" as const;
const HS_DARK_AREA_SOURCE_PATHS = [
  HS_DARK_AREA_ROW_HEADER_PATH,
  HS_DARK_AREA_COLUMN_HEADER_PATH,
  HS_DARK_AREA_VALUE_PATH,
  HS_DARK_AREA_ROW_COUNT_PATH,
  HS_DARK_AREA_COLUMN_COUNT_PATH,
] as const;
const HS_DARK_AREA_SOURCE_CONFIG: HsAreaSourceConfig = {
  rowHeaderPath: HS_DARK_AREA_ROW_HEADER_PATH,
  columnHeaderPath: HS_DARK_AREA_COLUMN_HEADER_PATH,
  valuePath: HS_DARK_AREA_VALUE_PATH,
  rowCountPath: HS_DARK_AREA_ROW_COUNT_PATH,
  columnCountPath: HS_DARK_AREA_COLUMN_COUNT_PATH,
};
const HS_TARGET_INPUTS = [
  {
    id: "BT",
    label: "BT",
    thdKey: "AE_TAG_HSV6_BT_THD",
    yKey: "AE_TAG_HSV6_BT_Final_Y",
    wetKey: "AE_TAG_HSV6_BT_WET",
    targetKey: "AE_TAG_HSV6_BT_TARGET",
  },
  {
    id: "MT",
    label: "MT",
    thdKey: "AE_TAG_HSV6_MT_THD",
    yKey: "AE_TAG_HSV6_MT_Final_Y",
    wetKey: "AE_TAG_HSV6_MT_WET",
    targetKey: "AE_TAG_HSV6_MT_TARGET",
  },
  {
    id: "DT",
    label: "DT",
    thdKey: "AE_TAG_HSV6_DT_THD",
    yKey: "AE_TAG_HSV6_DT_Final_Y",
    wetKey: "AE_TAG_HSV6_DT_WET",
    targetKey: "AE_TAG_HSV6_DT_TARGET",
  },
] as const;
const MAIN_TARGET_THRESHOLD_PATHS = ["[0][3][1][22]", "[0][3][1][23]", "[0][3][1][24]"] as const;
const MID_CURVE_PATHS = {
  x1: "[0][3][1].65",
  y1: "[0][3][1].66",
  x2: "[0][3][1].67",
  y2: "[0][3][1].68",
} as const;
const MID_CURVE_SOURCE_PATHS = [MID_CURVE_PATHS.x1, MID_CURVE_PATHS.y1, MID_CURVE_PATHS.x2, MID_CURVE_PATHS.y2] as const;
const B2D_CURVE_PATHS = {
  x: "[0][3][1][45]",
  y: "[0][3][1][46]",
} as const;
const B2D_CURVE_SOURCE_PATHS = [B2D_CURVE_PATHS.x, B2D_CURVE_PATHS.y] as const;
const B2D_CORR_CURVE_PATHS = {
  value: "[0][3][1].73",
  x1: "[0][3][1].74",
  y1: "[0][3][1].75",
  x2: "[0][3][1].76",
  y2: "[0][3][1].77",
} as const;
const B2D_CORR_CURVE_SOURCE_PATHS = [
  B2D_CORR_CURVE_PATHS.value,
  B2D_CORR_CURVE_PATHS.x1,
  B2D_CORR_CURVE_PATHS.y1,
  B2D_CORR_CURVE_PATHS.x2,
  B2D_CORR_CURVE_PATHS.y2,
] as const;
const MID_CONTROL_SOURCE_PATHS = [
  ...MID_CURVE_SOURCE_PATHS,
  ...B2D_CORR_CURVE_SOURCE_PATHS,
  ...B2D_CURVE_SOURCE_PATHS,
] as const;
const MAIN_T_SOURCE_GROUPS: Array<{ id: string; title: string; paths: readonly string[] }> = [
  { id: "mtwv", title: "MTWV", paths: [MTWV_WEIGHT_TABLE_PATH] },
  { id: "threshold", title: "Main Target Threshold", paths: MAIN_TARGET_THRESHOLD_PATHS },
  { id: "mid", title: "Mid 曲线", paths: MID_CURVE_SOURCE_PATHS },
  { id: "b2dOri", title: "B2D ori", paths: B2D_CURVE_SOURCE_PATHS },
  { id: "b2dCorr", title: "B2D corr", paths: B2D_CORR_CURVE_SOURCE_PATHS },
];
const MAIN_TARGET_THRESHOLD_SOURCE_SPEC: CardSourceSpec = {
  paths: [...MAIN_TARGET_THRESHOLD_PATHS],
  jump_to: "first",
  highlight: "ranges",
};
const MID_CONTROL_SOURCE_SPEC: CardSourceSpec = {
  paths: [...MID_CONTROL_SOURCE_PATHS],
  jump_to: "first",
  highlight: "ranges",
};
const MTWV_SOURCE_SPEC: CardSourceSpec = {
  paths: [MTWV_WEIGHT_TABLE_PATH],
  jump_to: "first",
  highlight: "ranges",
};
const TOUCH_CWR_LOW_BOUND_PATH = "[0][2][1].21" as const;
const TOUCH_CWR_HIGH_BOUND_PATH = "[0][2][1].22" as const;
const TOUCH_METER_WEIGHT_PATH = "[0][2][1].23" as const;
const TOUCH_METER_TARGET_LOW_PATH = "[0][2][1].24" as const;
const TOUCH_METER_TARGET_HIGH_PATH = "[0][2][1].25" as const;
const TOUCH_METER_STABLE_MAX_PATH = "[0][2][1].26" as const;
const TOUCH_METER_STABLE_MIN_PATH = "[0][2][1].27" as const;
const TOUCH_FINAL_TARGET_SOURCE_PATHS = [
  TOUCH_CWR_LOW_BOUND_PATH,
  TOUCH_CWR_HIGH_BOUND_PATH,
  TOUCH_METER_WEIGHT_PATH,
  TOUCH_METER_TARGET_LOW_PATH,
  TOUCH_METER_TARGET_HIGH_PATH,
] as const;
const TOUCH_STABLE_SOURCE_PATHS = [
  TOUCH_METER_STABLE_MAX_PATH,
  TOUCH_METER_STABLE_MIN_PATH,
] as const;
const ABL_SOURCE_SEGMENT_1_PATHS = [
  "[0][3][1].7",
  "[0][3][1].8",
  "[0][3][1].9",
  "[0][3][1].10",
  "[0][3][1].11",
  "[0][3][1].12",
  "[0][3][1].13",
  "[0][3][1].14",
  "[0][3][1].15",
  "[0][3][1].16",
  "[0][3][1].17",
  "[0][3][1].18",
  "[0][3][1].19",
  "[0][3][1].20",
  "[0][3][1].21",
  "[0][3][1].22",
  "[0][3][1][1]",
  "[0][3][1][2]",
] as const;
const ABL_SOURCE_SEGMENT_2_PATHS = [
  "[0][3][1].56",
  "[0][3][1][16]",
  "[0][3][1][17]",
  "[0][3][1][18]",
  "[0][3][1][19]",
] as const;
const ABL_SOURCE_SEGMENTS = [
  {
    id: "segment1",
    title: "ABL 源码段 1",
    subtitle: "paths [0][3][1].7~.22 / [1] / [2]",
    paths: ABL_SOURCE_SEGMENT_1_PATHS,
  },
  {
    id: "segment2",
    title: "ABL 源码段 2",
    subtitle: "paths [0][3][1].56 / [16]~[19]",
    paths: ABL_SOURCE_SEGMENT_2_PATHS,
  },
] as const;
const TOUCH_METER_TARGET_BV_LOW = 0;
const TOUCH_METER_TARGET_BV_HIGH = 4000;
const TOUCH_METERING_Y_KEY = "AE_TAG_METERING_Y";
const TOUCH_AE_TARGET_KEY = "AE_TAG_AE_TARGET";
const TOUCH_NORMAL_TARGET_KEY = "AE_TAG_FACE_20_NORMAL_TARGET";
const MAIN_TARGET_THRESHOLD_ROWS: Array<{ label: MainTargetThresholdRow["label"]; path: string }> = [
  { label: "BV",   path: MAIN_TARGET_THRESHOLD_PATHS[0] },
  { label: "Base", path: MAIN_TARGET_THRESHOLD_PATHS[1] },
  { label: "Exp",  path: MAIN_TARGET_THRESHOLD_PATHS[2] },
];

export function ChartMapMode({
  onFocusHandled,
  filePath,
  sourceBasePath,
  schema,
  entries,
  imageDataRevision = 0,
  currentImagePath,
  visibleHeatmapPaths,
  selectedHeatmapPaths = [],
  tomlData,
  active = true,
  onSelectHeatmapImages,
  activeCard,
  activeCardKey,
  focusTarget,
  sourceRevision,
  sourceDraftText,
  sourceInitialText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
}: Props) {
  const visual = useIsp6sVisualStore((state) => state.visual);
  const patchVis = useIsp6sVisualStore((state) => state.patch);
  const [tab, setTabState] = useState<ChartTabId>(() => coerceTab(activeCard) ?? coerceTab(visual.chart_map_tab) ?? "MainT");
  const [sections, setSections] = useState<ChartSection[]>([]);
  const [mainTargetThreshold, setMainTargetThreshold] = useState<MainTargetThresholdRow[] | null>(null);
  const [mainTargetMtwv, setMainTargetMtwv] = useState<MtwvSource | null>(null);
  const [mainTargetMidCurve, setMainTargetMidCurve] = useState<MidCurveSource | null>(null);
  const [mainTargetB2dCurve, setMainTargetB2dCurve] = useState<B2dCurveSource | null>(null);
  const [mainTargetB2dCorrCurve, setMainTargetB2dCorrCurve] = useState<B2dCorrCurveSource | null>(null);
  const [touchTargetSource, setTouchTargetSource] = useState<{ identity: string | null; source: TouchTargetSource | null }>({
    identity: null,
    source: null,
  });
  const [nsLowBndBounds, setNsLowBndBounds] = useState<{ identity: string | null; bounds: NsLowBndBounds | null }>({
    identity: null,
    bounds: null,
  });
  const [nsDtSource, setNsDtSource] = useState<{ identity: string | null; source: NsDtSource | null }>({
    identity: null,
    source: null,
  });
  const [nsProbabilitySource, setNsProbabilitySource] = useState<{
    identity: string | null;
    source: NsProbabilityCurveSource | null;
  }>({
    identity: null,
    source: null,
  });
  const [nsNorTSource, setNsNorTSource] = useState<{
    identity: string | null;
    source: NsNorTSource | null;
  }>({
    identity: null,
    source: null,
  });
  const [nsBTSource, setNsBTSource] = useState<{
    identity: string | null;
    source: NsNorTSource | null;
  }>({
    identity: null,
    source: null,
  });
  const [faceFbtSource, setFaceFbtSource] = useState<{
    identity: string | null;
    source: FaceFbtSource | null;
  }>({
    identity: null,
    source: null,
  });
  const [heatmapRequested, setHeatmapRequested] = useState(false);
  const [heatmapRetry, setHeatmapRetry] = useState(0);
  const [heatmapRows, setHeatmapRows] = useState<{
    entries: ImageEntry[];
    revision: number;
    bvKey: string;
    fieldsKey: string;
    rows: Record<string, Record<string, string>>;
    failed: boolean;
  } | null>(null);
  const [hsWeightSource, setHsWeightSource] = useState<HsWeightSource | null>(null);
  const [hsYSource, setHsYSource] = useState<HsYSource | null>(null);
  const [hsBrightAreaSource, setHsBrightAreaSource] = useState<HsAreaSource | null>(null);
  const [hsMiddleAreaSource, setHsMiddleAreaSource] = useState<HsAreaSource | null>(null);
  const [hsDarkAreaSource, setHsDarkAreaSource] = useState<HsAreaSource | null>(null);
  const [hsSourceIdentity, setHsSourceIdentity] = useState<string | null>(null);
  const [liveHsAreaThdValues, setLiveHsAreaThdValues] = useState<{
    identity: string | null;
    imageData: Record<string, string> | null;
    values: Partial<Record<HsTargetTermId, number>>;
  }>({ identity: null, imageData: null, values: {} });
  const [liveHsWeightWetValues, setLiveHsWeightWetValues] = useState<{
    identity: string | null;
    imageData: Record<string, string> | null;
    values: Partial<Record<HsWeightToneId, number>>;
  }>({ identity: null, imageData: null, values: {} });
  const [nsAreaCellPreview, setNsAreaCellPreview] = useState<{
    identity: string | null;
    preview: NsAreaCellPreview | null;
  }>({ identity: null, preview: null });
  const [liveNsProbability, setLiveNsProbability] = useState<{
    identity: string | null;
    imageData: Record<string, string> | null;
    value: number;
  }>({ identity: null, imageData: null, value: NaN });
  const [liveNsDtBounds, setLiveNsDtBounds] = useState<{
    source: NsDtSource | null; bounds: NsLowBndBounds | null;
  }>({ source: null, bounds: null });
  const [mainThdValue, setMainThdValue] = useState(NaN);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const mainTCardSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const setTab = useCallback((next: ChartTabId) => {
    setTabState(next);
    patchVis({ chart_map_tab: next });
  }, [patchVis]);

  useEffect(() => {
    const next = coerceTab(activeCard);
    if (next) setTab(next);
  }, [activeCard, activeCardKey, setTab]);

  useEffect(() => {
    const faceTarget = faceTableCellFromLabel(focusTarget?.label);
    if (faceTarget) setTab(faceTarget.tab);
    if (focusTarget?.label.startsWith("Main_Target_Threshold") || focusTarget?.label.startsWith("MTWV")) {
      setTab("MainT");
    }
    if (hsMetricCardIdForFocusLabel(focusTarget?.label)) {
      setTab("HS");
    }
  }, [focusTarget, setTab]);

  const sourceKey = useMemo(() => tab, [tab]);
  const isFaceTab = tab === "Face" || tab === "Face_FLT";
  const requestedHeatmapFields = useMemo(() => {
    const fields = new Set<string>();
    const modes = visual.chart_face_heatmap_modes ?? {};
    if (tab === "MainT" && modes[MAIN_T_BV_HEATMAP_KEY]?.enabled) fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
    if (tab === "HS") {
      for (const [term, key] of Object.entries(HS_AREA_HEATMAP_KEYS)) {
        if (!modes[key]?.enabled) continue;
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        fields.add(term === "BT" ? HS_BRIGHT_EVD_KEY : term === "MT" ? HS_MIDDLE_CORR_B2M_KEY : "AE_TAG_DRV6_B2D");
      }
      const pseudoMode = modes[HS_Y_PSEUDO_HEATMAP_KEY];
      if (pseudoMode?.enabled || pseudoMode?.show_scatter) {
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        fields.add(HS_Y_EXIF_KEYS.CLIP);
        fields.add(HS_Y_EXIF_KEYS.BT_ORIG);
        fields.add(HS_Y_EXIF_KEYS.BT_OECORR);
      }
    }
    if (isFaceTab) {
      const drKey = tab === "Face_FLT" ? FACE_FLT_DR_KEY : FACE_FBT_DR_KEY;
      const fddrKey = tab === "Face_FLT" ? FACE_FLT_FDDR_KEY : FACE_FBT_FDDR_KEY;
      for (const tableKey of Object.keys(FACE_TABLE_GROUP_BY_KEY)) {
        const mode = modes[`${tab}_${tableKey}`];
        if (!mode?.enabled && !mode?.show_scatter) continue;
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        fields.add(drKey);
        if (tableKey.startsWith("ns")) fields.add(NS_PROB_KEY);
      }
      if (modes[`${tab}_faceProb`]?.enabled) {
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        for (const key of FACE_PROB_KEYS) fields.add(key);
      }
      if (modes[`${tab}_fdszRa`]?.enabled) {
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        fields.add(FACE_FLT_FDSZ_KEY);
      }
      if (modes[`${tab}_fddrRa`]?.enabled) {
        fields.add(schema.Image?.BV ?? "AE_TAG_REALBVX1000");
        fields.add(drKey);
        fields.add(fddrKey);
      }
    }
    return [...fields];
  }, [isFaceTab, schema.Image?.BV, tab, visual.chart_face_heatmap_modes]);
  const requestedHeatmapFieldsKey = requestedHeatmapFields.join("\u0000");
  useEffect(() => {
    const heatmapKeys = tab === "MainT" ? [MAIN_T_BV_HEATMAP_KEY]
      : tab === "HS" ? [...Object.values(HS_AREA_HEATMAP_KEYS), HS_Y_PSEUDO_HEATMAP_KEY]
      : isFaceTab ? [
        ...Object.keys(FACE_TABLE_GROUP_BY_KEY).map((tableKey) => `${tab}_${tableKey}`),
        `${tab}_faceProb`, `${tab}_fdszRa`, `${tab}_fddrRa`,
      ]
      : [];
    if (heatmapKeys.some((key) => visual.chart_face_heatmap_modes?.[key]?.enabled || visual.chart_face_heatmap_modes?.[key]?.show_scatter)) {
      setHeatmapRequested(true);
    }
  }, [isFaceTab, tab, visual.chart_face_heatmap_modes]);
  const sourceIdentity = useMemo(() => {
    if (!filePath) return null;
    // Keep editable snapshots mounted for the same original parameter file
    // while a new temporary draft revision parses in the background.
    return isFaceTab || tab === "HS" || tab === "NS"
      ? `${sourceBasePath}\u0000${tab}`
      : `${filePath}\u0000${sourceRevision ?? 0}`;
  }, [filePath, isFaceTab, sourceBasePath, sourceRevision, tab]);
  const heatmapBvKey = schema.Image?.BV ?? "AE_TAG_REALBVX1000";
  useEffect(() => {
    if (!heatmapRequested || requestedHeatmapFields.length === 0 || entries.length === 0) return;
    let cancelled = false;
    loadImageTomlFieldsBatchShared(
      entries.map((entry) => entry.toml_path),
      requestedHeatmapFields,
      { entries, revision: imageDataRevision },
    ).then((rows) => {
      if (!cancelled) setHeatmapRows({ entries, revision: imageDataRevision, bvKey: heatmapBvKey, fieldsKey: requestedHeatmapFieldsKey, rows, failed: false });
    }).catch(() => {
      if (!cancelled) setHeatmapRows({ entries, revision: imageDataRevision, bvKey: heatmapBvKey, fieldsKey: requestedHeatmapFieldsKey, rows: {}, failed: true });
    });
    return () => { cancelled = true; };
  }, [entries, imageDataRevision, heatmapBvKey, heatmapRequested, heatmapRetry, requestedHeatmapFields, requestedHeatmapFieldsKey]);
  const currentHeatmapRows = heatmapRows?.entries === entries && heatmapRows.revision === imageDataRevision && heatmapRows.bvKey === heatmapBvKey
    && heatmapRows.fieldsKey === requestedHeatmapFieldsKey
    ? heatmapRows
    : null;
  const heatmapLoading = heatmapRequested && requestedHeatmapFields.length > 0 && entries.length > 0 && !currentHeatmapRows;
  const visibleHeatmapPathSet = useMemo(() => visibleHeatmapPaths === null || visibleHeatmapPaths === undefined
    ? null : new Set(visibleHeatmapPaths), [visibleHeatmapPaths]);
  const visibleHeatmapEntries = useMemo(() => visibleHeatmapPathSet
    ? entries.filter((entry) => visibleHeatmapPathSet.has(entry.toml_path)) : entries,
  [entries, visibleHeatmapPathSet]);
  const selectedHeatmapPathSet = useMemo(() => new Set(selectedHeatmapPaths), [selectedHeatmapPaths]);
  const imageHeatmapPoints = useMemo<FaceHeatmapPoint[]>(() => {
    const rows = currentHeatmapRows?.rows;
    if (!rows) return [];
    const drKey = tab === "Face_FLT" ? FACE_FLT_DR_KEY : FACE_FBT_DR_KEY;
    return visibleHeatmapEntries.flatMap((entry) => {
      const data = rows[entry.toml_path] ?? {};
      const bv = parseFiniteNumber(readTomlValue(data, heatmapBvKey));
      const dr = parseFiniteNumber(readTomlValue(data, drKey));
      const nsProb = parseFiniteNumber(readTomlValue(data, NS_PROB_KEY));
      const faceProb = parseFiniteNumber(readFirstTomlValue(data, FACE_PROB_KEYS));
      const faceSz = parseFiniteNumber(readTomlValue(data, FACE_FLT_FDSZ_KEY));
      const fddrKey = tab === "Face_FLT" ? FACE_FLT_FDDR_KEY : FACE_FBT_FDDR_KEY;
      const fddr = parseFiniteNumber(readTomlValue(data, fddrKey));
      return [bv, faceProb, faceSz, fddr].some(Number.isFinite)
        ? [{ path: entry.toml_path, bv, dr, nsProb, faceProb, faceSz, fddr, selected: selectedHeatmapPathSet.has(entry.toml_path) }]
        : [];
    });
  }, [currentHeatmapRows, visibleHeatmapEntries, heatmapBvKey, selectedHeatmapPathSet, tab]);
  const bvHeatmapPoints = useMemo<BvHeatmapPoint[]>(() => {
    const rows = currentHeatmapRows?.rows;
    if (!rows) return [];
    return visibleHeatmapEntries.flatMap((entry) => {
      const bv = parseFiniteNumber(readTomlValue(rows[entry.toml_path] ?? {}, heatmapBvKey));
      return Number.isFinite(bv) ? [{ path: entry.toml_path, bv }] : [];
    });
  }, [currentHeatmapRows, visibleHeatmapEntries, heatmapBvKey]);
  const hsAreaHeatmapPoints = useMemo(() => {
    const points: Record<HsTargetTermId, HsAreaHeatmapPoint[]> = { BT: [], MT: [], DT: [] };
    const rows = currentHeatmapRows?.rows;
    if (!rows) return points;
    for (const entry of visibleHeatmapEntries) {
      const data = rows[entry.toml_path] ?? {};
      const bv = parseFiniteNumber(readTomlValue(data, heatmapBvKey));
      if (!Number.isFinite(bv)) continue;
      for (const [tone, key] of [
        ["BT", HS_BRIGHT_EVD_KEY], ["MT", HS_MIDDLE_CORR_B2M_KEY], ["DT", "AE_TAG_DRV6_B2D"],
      ] as const) {
        const axis = parseFiniteNumber(readTomlValue(data, key));
        if (Number.isFinite(axis)) points[tone].push({ path: entry.toml_path, bv, axis });
      }
    }
    return points;
  }, [currentHeatmapRows, visibleHeatmapEntries, heatmapBvKey]);
  const hsYPseudoPoints = useMemo<HsYPseudoPoint[]>(() => {
    const rows = currentHeatmapRows?.rows;
    if (!rows) return [];
    return visibleHeatmapEntries.flatMap((entry) => {
      const data = rows[entry.toml_path] ?? {};
      const bv = parseFiniteNumber(readTomlValue(data, heatmapBvKey));
      const point = hsYPseudoImagePoint(entry.toml_path, bv, data, selectedHeatmapPathSet.has(entry.toml_path));
      return point ? [point] : [];
    });
  }, [currentHeatmapRows, visibleHeatmapEntries, heatmapBvKey, selectedHeatmapPathSet]);
  const requestImageHeatmap = () => {
    if (currentHeatmapRows?.failed) {
      setHeatmapRows(null);
      setHeatmapRetry((current) => current + 1);
    }
    setHeatmapRequested(true);
  };
  const currentHsWeightSource = useMemo(() => previewHsWeightSourceFromDraft(
    hsSourceIdentity === sourceIdentity ? hsWeightSource : null, sourceDraftText,
  ), [hsSourceIdentity, hsWeightSource, sourceIdentity, sourceDraftText]);
  const currentHsYSource = useMemo(() => previewHsYSourceFromDraft(
    hsSourceIdentity === sourceIdentity ? hsYSource : null, sourceDraftText,
  ), [hsSourceIdentity, hsYSource, sourceIdentity, sourceDraftText]);
  const currentNsDtSource = useMemo(() => previewNsDtSourceFromDraft(
    nsDtSource.identity === sourceIdentity ? nsDtSource.source : null, sourceDraftText,
  ), [nsDtSource, sourceIdentity, sourceDraftText]);
  const currentNsLowBndBounds = useMemo(() => currentNsDtSource
    ? liveNsDtBounds.source === currentNsDtSource && liveNsDtBounds.bounds
      ? liveNsDtBounds.bounds
      : { low: currentNsDtSource.thdValue, limit: currentNsDtSource.limitValue }
    : nsLowBndBounds.identity === sourceIdentity ? nsLowBndBounds.bounds : null,
  [currentNsDtSource, liveNsDtBounds, nsLowBndBounds, sourceIdentity]);
  const currentNsProbabilitySource = nsProbabilitySource.identity === sourceIdentity ? nsProbabilitySource.source : null;
  const currentNsNorTSource = useMemo(() => previewNsNorTSourceFromDraft(
    nsNorTSource.identity === sourceIdentity ? nsNorTSource.source : null, sourceDraftText,
    nsAreaCellPreview.identity === sourceIdentity ? nsAreaCellPreview.preview : null,
  ), [nsNorTSource, sourceIdentity, sourceDraftText, nsAreaCellPreview]);
  const currentNsBTSource = useMemo(() => previewNsNorTSourceFromDraft(
    nsBTSource.identity === sourceIdentity ? nsBTSource.source : null, sourceDraftText,
    nsAreaCellPreview.identity === sourceIdentity ? nsAreaCellPreview.preview : null,
  ), [nsBTSource, sourceIdentity, sourceDraftText, nsAreaCellPreview]);
  const currentFaceFbtSource = faceFbtSource.identity === sourceIdentity ? faceFbtSource.source : null;
  const currentHsBrightAreaSource = useMemo(() => previewHsAreaSourceFromDraft(
    hsSourceIdentity === sourceIdentity ? hsBrightAreaSource : null, sourceDraftText,
  ), [hsSourceIdentity, hsBrightAreaSource, sourceIdentity, sourceDraftText]);
  const currentHsMiddleAreaSource = useMemo(() => previewHsAreaSourceFromDraft(
    hsSourceIdentity === sourceIdentity ? hsMiddleAreaSource : null, sourceDraftText,
  ), [hsSourceIdentity, hsMiddleAreaSource, sourceIdentity, sourceDraftText]);
  const currentHsDarkAreaSource = useMemo(() => previewHsAreaSourceFromDraft(
    hsSourceIdentity === sourceIdentity ? hsDarkAreaSource : null, sourceDraftText,
  ), [hsSourceIdentity, hsDarkAreaSource, sourceIdentity, sourceDraftText]);
  const hsAreaMaxRowCount = Math.max(1, currentHsBrightAreaSource?.rowCount ?? 0,
    currentHsMiddleAreaSource?.rowCount ?? 0, currentHsDarkAreaSource?.rowCount ?? 0);
  const currentTouchTargetSource = touchTargetSource.identity === sourceIdentity ? touchTargetSource.source : null;
  const imageBvValue = useMemo(
    () => readTomlValue(tomlData, schema.Image?.BV ?? "AE_TAG_REALBVX1000"),
    [schema.Image, tomlData],
  );
  const imageMtwvValue = useMemo(
    () => readTomlValue(tomlData, MTWV_VALUE_KEY),
    [tomlData],
  );
  const imageCwvValue = useMemo(
    () => readTomlValue(tomlData, MAIN_TARGET_CWV_KEY),
    [tomlData],
  );
  const touchCwvValue = useMemo(
    () => readTomlValue(tomlData, HS_TARGET_CWV_KEY) ?? imageCwvValue,
    [imageCwvValue, tomlData],
  );
  const touchMeterYValue = useMemo(
    () => readTomlValue(tomlData, TOUCH_METERING_Y_KEY),
    [tomlData],
  );
  const touchAeTargetValue = useMemo(
    () => readTomlValue(tomlData, TOUCH_AE_TARGET_KEY),
    [tomlData],
  );
  const touchNormalTargetValue = useMemo(
    () => readTomlValue(tomlData, TOUCH_NORMAL_TARGET_KEY),
    [tomlData],
  );
  const faceCwvValue = useMemo(
    () => readFirstTomlValue(tomlData, FACE_CWV_KEYS),
    [tomlData],
  );
  const faceFbtFdyValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_FDY_KEY),
    [tomlData],
  );
  const faceExifProbValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_FACE_PROB"),
    [tomlData],
  );
  const normalTargetFormulaSource = useMemo(() => readNormalTargetFormulaSource(tomlData), [tomlData]);
  const faceFbtOeSysValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_OE_SYS_KEY),
    [tomlData],
  );
  const faceFbtTargetValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_TARGET_KEY),
    [tomlData],
  );
  const faceFltTargetValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_TARGET_KEY),
    [tomlData],
  );
  const faceFbtFddrRaValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_FDDR_RA_KEY),
    [tomlData],
  );
  const faceFbtFddrValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_FDDR_KEY),
    [tomlData],
  );
  const faceFltFddrValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDDR_KEY),
    [tomlData],
  );
  const faceFltFddrRaValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDDR_RA_KEY),
    [tomlData],
  );
  const faceFbtDrValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_DR_KEY),
    [tomlData],
  );
  const faceFbtFdThValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_FDTH_KEY),
    [tomlData],
  );
  const faceFbtFdMinThValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_FDMINTH_KEY),
    [tomlData],
  );
  const faceFbtOethValue = useMemo(
    () => readTomlValue(tomlData, FACE_FBT_OETH_KEY),
    [tomlData],
  );
  const faceFltFdyValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDY_KEY),
    [tomlData],
  );
  const faceFltFdszRaValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDSZ_RA_KEY),
    [tomlData],
  );
  const faceFltFdszValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDSZ_KEY),
    [tomlData],
  );
  const faceFltOeSysValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_OE_SYS_KEY),
    [tomlData],
  );
  const faceFltDrValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_DR_KEY),
    [tomlData],
  );
  const faceFltFdThValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDTH_KEY),
    [tomlData],
  );
  const faceFltFdMinThValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_FDMINTH_KEY),
    [tomlData],
  );
  const faceFltOethValue = useMemo(
    () => readTomlValue(tomlData, FACE_FLT_OETH_KEY),
    [tomlData],
  );
  const hsCwvValue = useMemo(
    () => readTomlValue(tomlData, HS_TARGET_CWV_KEY) ?? imageCwvValue,
    [imageCwvValue, tomlData],
  );
  const nsCwvValue = useMemo(
    () => readTomlValue(tomlData, HS_TARGET_CWV_KEY) ?? imageCwvValue,
    [imageCwvValue, tomlData],
  );
  const nsProbValue = useMemo(
    () => readTomlValue(tomlData, NS_PROB_KEY),
    [tomlData],
  );
  const nsCdfValue = useMemo(
    () => readTomlValue(tomlData, NS_STS_CDF_KEY),
    [tomlData],
  );
  const nsBvProbValue = useMemo(
    () => readTomlValue(tomlData, NS_STS_BV_PROB_KEY),
    [tomlData],
  );
  const nsCdfProbValue = useMemo(
    () => readTomlValue(tomlData, NS_STS_CDF_PROB_KEY),
    [tomlData],
  );
  const nsEvdValue = useMemo(
    () => readTomlValue(tomlData, NS_EVD_KEY),
    [tomlData],
  );
  const nsNormalFinalThdValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_NS_NORMAL_FINAL_THD"),
    [tomlData],
  );
  const nsBTFinalThdValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_NS_BT_FINAL_THD"),
    [tomlData],
  );
  const nsDtImageThdValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_NS_DT_THD"),
    [tomlData],
  );
  const nsDtImageLimitValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_NS_DT_LIMIT"),
    [tomlData],
  );
  const nsDtImageYValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_NS_DT_Y"),
    [tomlData],
  );
  const nsTargetInputs = useMemo(
    () => NS_TARGET_INPUTS.map((input) => ({
      ...input,
      thd: readFirstTomlValue(tomlData, input.thdKeys),
      recordedThd: input.recordedThdKey ? readTomlValue(tomlData, input.recordedThdKey) : null,
      y: readFirstTomlValue(tomlData, input.yKeys),
      targetValue: input.targetValueKey ? readTomlValue(tomlData, input.targetValueKey) : null,
    })),
    [tomlData],
  );
  const nsAreaComputations = useMemo<Record<NsAreaToneId, NsAreaComputation>>(() => {
    const bv = parseFiniteNumber(imageBvValue);
    return {
      NorT: calculateNsAreaComputation(currentNsNorTSource, bv, parseFiniteNumber(nsEvdValue)),
      BT: calculateNsAreaComputation(currentNsBTSource, bv, parseFiniteNumber(nsEvdValue)),
    };
  }, [currentNsBTSource, currentNsNorTSource, imageBvValue, nsEvdValue]);
  const baseNsProbability = useMemo(() => {
    const bv = parseFiniteNumber(imageBvValue);
    const cdf = parseFiniteNumber(nsCdfValue);
    const source = currentNsProbabilitySource;
    const bvProb = source ? interpolateNsProbabilityCurve(source.bv, bv) : NaN;
    const cdfProb = source ? interpolateNsProbabilityCurve(source.cdf, cdf) : NaN;
    return Number.isFinite(bvProb) && Number.isFinite(cdfProb) ? bvProb * cdfProb / 1024 : NaN;
  }, [currentNsProbabilitySource, imageBvValue, nsCdfValue]);
  const nsProbability = liveNsProbability.identity === sourceIdentity && liveNsProbability.imageData === tomlData
    ? liveNsProbability.value
    : baseNsProbability;
  const hsTargetInputs = useMemo(
    () => HS_TARGET_INPUTS.map((input) => ({
      ...input,
      thd: readTomlValue(tomlData, input.thdKey),
      y: readTomlValue(tomlData, input.yKey),
      wet: readTomlValue(tomlData, schema.card?.Normal?.wt?.[input.id] ?? input.wetKey),
      targetValue: readTomlValue(tomlData, input.targetKey),
    })),
    [schema.card, tomlData],
  );
  const hsWeightWetValues = useMemo(
    () => Object.fromEntries(
      HS_WEIGHT_RESULT_ITEMS.map((item) => [item.id, readTomlValue(tomlData, item.wetKey)]),
    ) as Record<HsWeightToneId, string | null>,
    [tomlData],
  );
  const imageMidratioValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_MTV6_MAINT_MID_INTRATIO"),
    [tomlData],
  );
  const corrDrMidratioValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_DRV6_CORR_MIDRATIO"),
    [tomlData],
  );
  const midratioOriValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_DRV6_CORR_MIDRATIO_ORI"),
    [tomlData],
  );
  const midratioValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_DRV6_MIDRATIO"),
    [tomlData],
  );
  const b2dValue = useMemo(
    () => readTomlValue(tomlData, "AE_TAG_DRV6_B2D"),
    [tomlData],
  );
  const corrB2mValue = useMemo(
    () => readTomlValue(tomlData, HS_MIDDLE_CORR_B2M_KEY),
    [tomlData],
  );
  const evdValue = useMemo(
    () => readTomlValue(tomlData, HS_BRIGHT_EVD_KEY),
    [tomlData],
  );
  const baseHsAreaThdValues = useMemo<Partial<Record<HsTargetTermId, number>>>(() => {
    const bv = parseFiniteNumber(imageBvValue);
    return {
      BT: currentHsBrightAreaSource ? interpolateHsAreaSource(currentHsBrightAreaSource, bv, parseFiniteNumber(evdValue)) : NaN,
      MT: currentHsMiddleAreaSource ? interpolateHsAreaSource(currentHsMiddleAreaSource, bv, parseFiniteNumber(corrB2mValue)) : NaN,
      DT: currentHsDarkAreaSource ? interpolateHsAreaSource(currentHsDarkAreaSource, bv, parseFiniteNumber(b2dValue)) : NaN,
    };
  }, [b2dValue, corrB2mValue, currentHsBrightAreaSource, currentHsDarkAreaSource, currentHsMiddleAreaSource, evdValue, imageBvValue]);
  const baseHsWeightWetValues = useMemo<Partial<Record<HsWeightToneId, number>>>(() => {
    const bv = parseFiniteNumber(imageBvValue);
    const b2d = parseFiniteNumber(b2dValue);
    const mid = parseFiniteNumber(midratioValue);
    return {
      target: currentHsWeightSource
        ? interpolateHsWeightSource(currentHsWeightSource, hsWeightChannelIndex("target"), bv, b2d, mid)
        : NaN,
      bright: currentHsWeightSource
        ? interpolateHsWeightSource(currentHsWeightSource, hsWeightChannelIndex("bright"), bv, b2d, mid)
        : NaN,
      middle: currentHsWeightSource
        ? interpolateHsWeightSource(currentHsWeightSource, hsWeightChannelIndex("middle"), bv, b2d, mid)
        : NaN,
      dark: currentHsWeightSource
        ? interpolateHsWeightSource(currentHsWeightSource, hsWeightChannelIndex("dark"), bv, b2d, mid)
        : NaN,
    };
  }, [b2dValue, currentHsWeightSource, imageBvValue, midratioValue]);
  const hsTargetAreaThdValues = useMemo(
    () => mergeLiveHsValues(baseHsAreaThdValues, liveHsAreaThdValues.identity === sourceIdentity
      && liveHsAreaThdValues.imageData === tomlData ? liveHsAreaThdValues.values : {}),
    [baseHsAreaThdValues, liveHsAreaThdValues, sourceIdentity, tomlData],
  );
  const hsTargetWeightWetValues = useMemo(
    () => mergeLiveHsValues(baseHsWeightWetValues, liveHsWeightWetValues.identity === sourceIdentity
      && liveHsWeightWetValues.imageData === tomlData ? liveHsWeightWetValues.values : {}),
    [baseHsWeightWetValues, liveHsWeightWetValues, sourceIdentity, tomlData],
  );
  const calculatedMainThdValue = useMemo(() => {
    const rows = mainTargetThreshold;
    const bvRow = rows?.find((row) => row.label === "BV");
    const baseRow = rows?.find((row) => row.label === "Base");
    const expRow = rows?.find((row) => row.label === "Exp");
    const bv = parseFiniteNumber(imageBvValue ?? firstNumericString(bvRow?.values));
    const baseValue = interpolateTableValue(bv, bvRow?.values, baseRow?.values);
    const expValue = interpolateTableValue(bv, bvRow?.values, expRow?.values);
    const thdMaxValue = Number.isFinite(baseValue) && Number.isFinite(expValue)
      ? baseValue * 2 ** (expValue / 1000)
      : NaN;
    const midPoints = buildSegmentedMidPoints(buildMidCurvePoints(mainTargetMidCurve));
    return computeSegmentedThd(
      parseFiniteNumber(corrDrMidratioValue),
      baseValue,
      expValue,
      thdMaxValue,
      midPoints,
      parseFiniteNumber(imageMidratioValue),
    );
  }, [corrDrMidratioValue, imageBvValue, imageMidratioValue, mainTargetMidCurve, mainTargetThreshold]);
  const resolvedMainThdValue = isFaceTab
    ? calculatedMainThdValue
    : Number.isFinite(mainThdValue) ? mainThdValue : calculatedMainThdValue;
  const normalTargetParameterValues = useMemo<NormalTargetParameterValues>(() => {
    const mainCwv = parseFiniteNumber(imageCwvValue);
    const hsCwv = parseFiniteNumber(hsCwvValue);
    const nsCwv = parseFiniteNumber(nsCwvValue);
    const mtwv = parseFiniteNumber(imageMtwvValue);
    const mainTarget = Number.isFinite(mainCwv) && Number.isFinite(resolvedMainThdValue) && Number.isFinite(mtwv) && mtwv !== 0
      ? mainCwv * resolvedMainThdValue / mtwv
      : NaN;
    const hsTerms = hsTargetInputs.map((input) => {
      const thd = hsTargetAreaThdValues[input.id as HsTargetTermId] ?? NaN;
      const y = parseFiniteNumber(input.y);
      const target = Number.isFinite(hsCwv) && Number.isFinite(thd) && Number.isFinite(y) && y !== 0
        ? hsCwv * thd / y
        : NaN;
      const wetTone = HS_TARGET_WEIGHT_TONE_BY_ID[input.id as HsTargetTermId];
      const wet = wetTone ? hsTargetWeightWetValues[wetTone] ?? NaN : NaN;
      return { target, wet };
    });
    const nsTerms = nsTargetInputs.map((input) => {
      const areaComputation = input.id === "NorT"
        ? nsAreaComputations.NorT
        : input.id === "BT"
          ? nsAreaComputations.BT
          : null;
      return calculateNsTargetTerm(nsCwv, input, currentNsLowBndBounds, areaComputation).target;
    });
    const nsTarget = nsTerms.reduce((max, value) => Number.isFinite(value) ? Math.max(max, value) : max, -Infinity);
    return {
      mainTarget,
      mainWeight: hsTargetWeightWetValues.target ?? NaN,
      hsTargets: hsTerms.map((term) => term.target),
      hsWeights: hsTerms.map((term) => term.wet),
      nsTarget,
      nsProb: nsProbability,
    };
  }, [currentNsLowBndBounds, hsCwvValue, hsTargetAreaThdValues, hsTargetInputs, hsTargetWeightWetValues, imageCwvValue, imageMtwvValue, nsAreaComputations, nsCwvValue, nsProbability, nsTargetInputs, resolvedMainThdValue]);
  const updateLiveHsAreaThdValue = useCallback((id: HsTargetTermId, value: number) => {
    setLiveHsAreaThdValues((current) => {
      const identity = sourceIdentity;
      const sameImage = current.identity === identity && current.imageData === tomlData;
      const values = sameImage ? current.values : {};
      if (sameImage && Object.is(values[id], value)) return current;
      return { identity, imageData: tomlData, values: { ...values, [id]: value } };
    });
  }, [sourceIdentity, tomlData]);
  const updateNsAreaCellPreview = useCallback((preview: NsAreaCellPreview | null) => {
    setNsAreaCellPreview({ identity: sourceIdentity, preview });
  }, [sourceIdentity]);
  const updateLiveHsWeightWetValues = useCallback((values: Partial<Record<HsWeightToneId, number>>) => {
    setLiveHsWeightWetValues((current) => {
      const identity = sourceIdentity;
      const nextValues = { ...values };
      if (current.identity === identity && current.imageData === tomlData && sameHsValueMap(current.values, nextValues)) return current;
      return { identity, imageData: tomlData, values: nextValues };
    });
  }, [sourceIdentity, tomlData]);
  const updateLiveHsBrightThdValue = useCallback((value: number) => updateLiveHsAreaThdValue("BT", value), [updateLiveHsAreaThdValue]);
  const updateLiveHsMiddleThdValue = useCallback((value: number) => updateLiveHsAreaThdValue("MT", value), [updateLiveHsAreaThdValue]);
  const updateLiveHsDarkThdValue = useCallback((value: number) => updateLiveHsAreaThdValue("DT", value), [updateLiveHsAreaThdValue]);
  const updateLiveNsProbability = useCallback((value: number) => {
    setLiveNsProbability((current) => {
      const identity = sourceIdentity;
      if (current.identity === identity && current.imageData === tomlData && Object.is(current.value, value)) return current;
      return { identity, imageData: tomlData, value };
    });
  }, [sourceIdentity, tomlData]);
  const updateLiveNsDtBounds = useCallback((bounds: NsLowBndBounds | null) => {
    setLiveNsDtBounds((current) => {
      if (current.source === currentNsDtSource && Object.is(current.bounds?.low, bounds?.low)
        && Object.is(current.bounds?.limit, bounds?.limit)) return current;
      return { source: currentNsDtSource, bounds };
    });
  }, [currentNsDtSource]);
  const mainTCardOrder = useMemo(
    () => sanitiseMainTMetricOrder(visual.chart_main_t_card_order),
    [visual.chart_main_t_card_order],
  );
  const mainTCardCollapsedIds = useMemo(
    () => sanitiseMainTMetricCollapsed(visual.chart_main_t_card_collapsed),
    [visual.chart_main_t_card_collapsed],
  );
  const hsCardOrder = useMemo(
    () => sanitiseHsMetricOrder(visual.chart_hs_card_order),
    [visual.chart_hs_card_order],
  );
  const hsCardCollapsedIds = useMemo(
    () => sanitiseHsMetricCollapsed(visual.chart_hs_card_collapsed),
    [visual.chart_hs_card_collapsed],
  );
  const hsAreaCardOrder = hsCardOrder.filter(isHsAreaCardId);
  const hsAreaGroupRef = useRef<HTMLDivElement>(null);
  const [hsAreaGroupWidth, setHsAreaGroupWidth] = useState(0);
  const hsAreaLayoutMode = coerceHsAreaLayoutMode(visual.chart_hs_area_layout);
  const hsAreaLayoutColumns = hsAreaLayoutColumnCount(hsAreaLayoutMode, hsAreaGroupWidth);
  const hsAreaPreferVertical = hsAreaLayoutMode === "vertical";
  useLayoutEffect(() => {
    const group = hsAreaGroupRef.current;
    if (tab !== "HS" || !group) return;
    const update = () => setHsAreaGroupWidth(group.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(group);
    return () => observer.disconnect();
  }, [tab]);
  const toggleHsAreaLayout = () => patchVis({
    chart_hs_area_layout: hsAreaPreferVertical ? "horizontal" : "vertical",
  });
  const resetHsAreaLayout = () => patchVis({ chart_hs_area_layout: "auto" });
  const nsCardOrder = useMemo(
    () => sanitiseNsMetricOrder(visual.chart_ns_card_order),
    [visual.chart_ns_card_order],
  );
  const nsCardCollapsedIds = useMemo(
    () => sanitiseNsMetricCollapsed(visual.chart_ns_card_collapsed),
    [visual.chart_ns_card_collapsed],
  );
  const visibleMainTCardOrder = useMemo(
    () => mainTCardOrder.filter((cardId) =>
      cardId === "mainTarget" ||
      (cardId === "mainThd" && mainTargetThreshold) ||
      (cardId === "mtwv" && mainTargetMtwv),
    ),
    [mainTCardOrder, mainTargetMtwv, mainTargetThreshold],
  );
  const persistMainTMidChartState = useCallback((state: {
    mode: MidChartMode;
    source: MidChartSource;
    readoutMode: "value" | "percent";
  }) => {
    patchVis({
      chart_main_t_mid_chart_mode: state.mode,
      chart_main_t_mid_chart_source: state.source,
      chart_main_t_mid_readout_mode: state.readoutMode,
    });
  }, [patchVis]);

  useEffect(() => {
    let cancelled = false;
    const spec = schema.card_source?.[sourceKey];
    if (!filePath) {
      setSections([]);
      setMainTargetThreshold(null);
      setMainTargetMtwv(null);
      setMainTargetMidCurve(null);
      setMainTargetB2dCurve(null);
      setMainTargetB2dCorrCurve(null);
      setTouchTargetSource({ identity: null, source: null });
      setNsLowBndBounds({ identity: null, bounds: null });
      setNsDtSource({ identity: null, source: null });
      setNsProbabilitySource({ identity: null, source: null });
      setNsNorTSource({ identity: null, source: null });
      setNsBTSource({ identity: null, source: null });
      setFaceFbtSource({ identity: null, source: null });
      setHsWeightSource(null);
      setHsYSource(null);
      setHsBrightAreaSource(null);
      setHsMiddleAreaSource(null);
      setHsDarkAreaSource(null);
      setHsSourceIdentity(null);
      setMainThdValue(NaN);
      setMessage("请先导入 AE.cpp 参数文件");
      return;
    }
    if (!spec && tab !== "ABL") {
      setSections([]);
      setMainTargetThreshold(null);
      setMainTargetMtwv(null);
      setMainTargetMidCurve(null);
      setMainTargetB2dCurve(null);
      setMainTargetB2dCorrCurve(null);
      if (tab === "Touch") {
        setTouchTargetSource({ identity: null, source: null });
      }
      if (tab === "NS") {
        setNsLowBndBounds({ identity: null, bounds: null });
        setNsDtSource({ identity: null, source: null });
        setNsProbabilitySource({ identity: null, source: null });
        setNsNorTSource({ identity: null, source: null });
        setNsBTSource({ identity: null, source: null });
      }
      if (isFaceTab) {
        setFaceFbtSource({ identity: null, source: null });
      }
      if (tab === "HS") {
        setHsWeightSource(null);
        setHsYSource(null);
        setHsBrightAreaSource(null);
        setHsMiddleAreaSource(null);
        setHsDarkAreaSource(null);
        setHsSourceIdentity(null);
      }
      setMessage(`[card_source.${sourceKey}] 未配置`);
      return;
    }

    setLoading(true);
    setMessage(null);
    (async () => {
      let threshold: MainTargetThresholdRow[] | null = null;
      let mtwv: MtwvSource | null = null;
      let midCurve: MidCurveSource | null = null;
      let b2dCurve: B2dCurveSource | null = null;
      let b2dCorrCurve: B2dCorrCurveSource | null = null;
      let touchTarget: TouchTargetSource | null = null;
      let nsBounds: NsLowBndBounds | null = null;
      let nsDt: NsDtSource | null = null;
      let nsProbability: NsProbabilityCurveSource | null = null;
      let nsNorT: NsNorTSource | null = null;
      let nsBT: NsNorTSource | null = null;
      let faceFbt: FaceFbtSource | null = null;
      let hsWeight: HsWeightSource | null = null;
      let hsY: HsYSource | null = null;
      let hsBrightArea: HsAreaSource | null = null;
      let hsMiddleArea: HsAreaSource | null = null;
      let hsDarkArea: HsAreaSource | null = null;
      if (tab === "MainT" || isFaceTab) {
        [threshold, midCurve, b2dCurve, b2dCorrCurve, mtwv] = await Promise.all([
          loadMainTargetThreshold(filePath),
          loadMainTargetMidCurve(filePath),
          loadMainTargetB2dCurve(filePath),
          loadMainTargetB2dCorrCurve(filePath),
          loadMtwvWeightTable(filePath),
        ]);
      }
      if (tab === "NS" || isFaceTab) {
        [nsBounds, nsProbability, nsNorT, nsBT] = await Promise.all([
          loadNsLowBndBounds(filePath),
          loadNsProbabilityCurveSource(filePath),
          loadNsNorTSource(filePath),
          loadNsBTSource(filePath),
        ]);
        nsDt = await loadNsDtSource(filePath);
      }
      if (tab === "HS" || isFaceTab) {
        [hsWeight, hsY, hsBrightArea, hsMiddleArea, hsDarkArea] = await Promise.all([
          loadHsWeightSource(filePath),
          loadHsYSource(filePath),
          loadHsBrightAreaSource(filePath),
          loadHsMiddleAreaSource(filePath),
          loadHsDarkAreaSource(filePath),
        ]);
      }
      if (tab === "Touch") {
        touchTarget = await loadTouchTargetSource(filePath);
      }
      if (isFaceTab) {
        faceFbt = await loadFaceFbtSource(filePath, tab === "Face_FLT");
      }
      let nextSections: ChartSection[] = [];
      if (tab === "ABL") {
        nextSections = await loadAblSections(filePath);
      } else {
        const hit = await cppResolveCardSource(filePath, spec!);
        const fields: FieldEntry[] = [];
        for (const [start, end] of hit.ranges) {
          const chunk = await cppGetFieldsInRange(filePath, start, end);
          fields.push(...chunk);
        }
        const excludedPaths = tab === "MainT" ? [...MAIN_TARGET_THRESHOLD_PATHS, MTWV_WEIGHT_TABLE_PATH] : [];
        nextSections = tab === "MainT" || tab === "Touch" ? [] : buildSections(tab, hit.ranges, dedupeFields(fields), excludedPaths);
      }
      if (!cancelled) {
        setSections(nextSections);
        setMainTargetThreshold(threshold);
        setMainTargetMtwv(mtwv);
        setMainTargetMidCurve(midCurve);
        setMainTargetB2dCurve(b2dCurve);
        setMainTargetB2dCorrCurve(b2dCorrCurve);
        if (tab === "Touch") {
          setTouchTargetSource({ identity: sourceIdentity, source: touchTarget });
        }
        if (tab === "NS" || isFaceTab) {
          setNsLowBndBounds({ identity: sourceIdentity, bounds: nsBounds });
          setNsDtSource({ identity: sourceIdentity, source: nsDt });
          setNsProbabilitySource({ identity: sourceIdentity, source: nsProbability });
          setNsNorTSource({ identity: sourceIdentity, source: nsNorT });
          setNsBTSource({ identity: sourceIdentity, source: nsBT });
        }
        if (isFaceTab) {
          setFaceFbtSource({ identity: sourceIdentity, source: faceFbt });
        }
        if (tab === "HS" || isFaceTab) {
          setHsWeightSource(hsWeight);
          setHsYSource(hsY);
          setHsBrightAreaSource(hsBrightArea);
          setHsMiddleAreaSource(hsMiddleArea);
          setHsDarkAreaSource(hsDarkArea);
          setHsSourceIdentity(sourceIdentity);
        }
        setMessage(nextSections.length === 0 && !threshold && tab !== "HS" && tab !== "Touch" ? "当前源码范围内没有可展示字段" : null);
        setLoading(false);
      }
    })().catch((err) => {
      if (!cancelled) {
        setSections([]);
        setMainTargetThreshold(null);
        setMainTargetMtwv(null);
        setMainTargetMidCurve(null);
        setMainTargetB2dCurve(null);
        setMainTargetB2dCorrCurve(null);
        if (tab === "Touch") {
          setTouchTargetSource({ identity: null, source: null });
        }
        if (tab === "NS" || isFaceTab) {
          setNsLowBndBounds({ identity: null, bounds: null });
          setNsDtSource({ identity: null, source: null });
          setNsProbabilitySource({ identity: null, source: null });
          setNsNorTSource({ identity: null, source: null });
          setNsBTSource({ identity: null, source: null });
        }
        if (isFaceTab) {
          setFaceFbtSource((current) => current.identity === sourceIdentity ? current : { identity: null, source: null });
        }
        if (tab === "HS" || isFaceTab) {
          setHsWeightSource(null);
          setHsYSource(null);
          setHsBrightAreaSource(null);
          setHsMiddleAreaSource(null);
          setHsDarkAreaSource(null);
          setHsSourceIdentity(null);
        }
        setMainThdValue(NaN);
        setMessage(err instanceof Error ? err.message : String(err));
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [filePath, isFaceTab, schema, sourceIdentity, sourceKey, sourceRevision, tab]);

  const setMainTCardExpanded = (cardId: MainTMetricCardId, expanded: boolean) => {
    const collapsed = new Set(mainTCardCollapsedIds);
    if (expanded) {
      collapsed.delete(cardId);
    } else {
      collapsed.add(cardId);
    }
    patchVis({ chart_main_t_card_collapsed: MAIN_T_METRIC_CARD_ORDER.filter((id) => collapsed.has(id)) });
  };

  const onMainTCardDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = mainTCardOrder.indexOf(String(active.id) as MainTMetricCardId);
    const newIndex = mainTCardOrder.indexOf(String(over.id) as MainTMetricCardId);
    if (oldIndex < 0 || newIndex < 0) return;
    patchVis({ chart_main_t_card_order: arrayMove(mainTCardOrder, oldIndex, newIndex) });
  };

  const setHsCardExpanded = (cardId: HsMetricCardId, expanded: boolean) => {
    const collapsed = new Set(hsCardCollapsedIds);
    if (expanded) {
      collapsed.delete(cardId);
    } else {
      collapsed.add(cardId);
    }
    patchVis({ chart_hs_card_collapsed: HS_METRIC_CARD_ORDER.filter((id) => collapsed.has(id)) });
  };

  const setHsYHistogramExpanded = (expanded: boolean) => {
    patchVis({ chart_hs_y_histogram_collapsed: !expanded });
  };

  useEffect(() => {
    const targetCardId = hsMetricCardIdForFocusLabel(focusTarget?.label);
    if (!targetCardId) return;
    setTab("HS");
    setHsCardExpanded(targetCardId, true);
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(hsMetricCardDomId(targetCardId))?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTarget]);

  const jumpToHsAreaCard = (sourceId: string) => {
    const targetCardId = HS_TARGET_AREA_CARD_BY_ID[sourceId];
    if (!targetCardId) return;
    setHsCardExpanded(targetCardId, true);
    window.requestAnimationFrame(() => {
      document.getElementById(hsMetricCardDomId(targetCardId))?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const onHsCardDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = hsCardOrder.indexOf(String(active.id) as HsMetricCardId);
    const newIndex = hsCardOrder.indexOf(String(over.id) as HsMetricCardId);
    if (oldIndex < 0 || newIndex < 0) return;
    patchVis({ chart_hs_card_order: arrayMove(hsCardOrder, oldIndex, newIndex) });
  };

  const setNsCardExpanded = (cardId: NsMetricCardId, expanded: boolean) => {
    const collapsed = new Set(nsCardCollapsedIds);
    if (expanded) {
      collapsed.delete(cardId);
    } else {
      collapsed.add(cardId);
    }
    patchVis({ chart_ns_card_collapsed: NS_METRIC_CARD_ORDER.filter((id) => collapsed.has(id)) });
  };

  const jumpToNsAreaCard = (termId: NsTargetTermId) => {
    const targetCardId = NS_TARGET_AREA_CARD_BY_ID[termId];
    setNsCardExpanded(targetCardId, true);
    window.requestAnimationFrame(() => {
      document.getElementById(nsMetricCardDomId(targetCardId))?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const onNsCardDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = nsCardOrder.indexOf(String(active.id) as NsMetricCardId);
    const newIndex = nsCardOrder.indexOf(String(over.id) as NsMetricCardId);
    if (oldIndex < 0 || newIndex < 0) return;
    patchVis({ chart_ns_card_order: arrayMove(nsCardOrder, oldIndex, newIndex) });
  };

  const renderMainTMetricCard = (cardId: MainTMetricCardId) => {
    const sortableWrapper = (children: ReactNode) => (
      <SortableMetricCard key={cardId} id={cardId} disabled={!mainTCardCollapsedIds.includes(cardId)}>
        {children}
      </SortableMetricCard>
    );

    if (cardId === "mainThd" && mainTargetThreshold) {
      return sortableWrapper(
          <MainTargetThresholdCard
            filePath={filePath}
            rows={mainTargetThreshold}
            imageBvValue={imageBvValue}
            imageMidratioValue={imageMidratioValue}
            corrDrMidratioValue={corrDrMidratioValue}
            midratioOriValue={midratioOriValue}
            midratioValue={midratioValue}
            b2dValue={b2dValue}
            midCurve={mainTargetMidCurve}
            b2dCurve={mainTargetB2dCurve}
            b2dCorrCurve={mainTargetB2dCorrCurve}
            sourceSpec={schema.card_source?.Main_Target_Threshold ?? MAIN_TARGET_THRESHOLD_SOURCE_SPEC}
            focusTarget={focusTarget}
            sourceDraftText={sourceDraftText}
            sourceSavedText={sourceSavedText}
            onSourceDraftTextChange={onSourceDraftTextChange}
            onSaveSourceDraft={onSaveSourceDraft}
            onSourceJump={onSourceJump}
            bvHeatmapPoints={bvHeatmapPoints}
            onSelectHeatmapImages={onSelectHeatmapImages}
            heatmapLoading={heatmapLoading}
            heatmapFailed={currentHeatmapRows?.failed ?? false}
            onHeatmapRequest={() => {
              if (currentHeatmapRows?.failed) {
                setHeatmapRows(null);
                setHeatmapRetry((current) => current + 1);
              }
              setHeatmapRequested(true);
            }}
            onMainThdValueChange={setMainThdValue}
            initialExpanded={!mainTCardCollapsedIds.includes(cardId)}
            onExpandedChange={(expanded) => setMainTCardExpanded(cardId, expanded)}
            initialMidChartMode={coerceMidChartMode(visual.chart_main_t_mid_chart_mode)}
            initialMidChartSource={coerceMidChartSource(visual.chart_main_t_mid_chart_source)}
            initialMidReadoutMode={coerceMidReadoutMode(visual.chart_main_t_mid_readout_mode)}
            onMidChartStateChange={persistMainTMidChartState}
          />,
      );
    }

    if (cardId === "mtwv" && mainTargetMtwv) {
      return sortableWrapper(
          <MtwvCard
            filePath={filePath}
            source={mainTargetMtwv}
            mtwvValue={imageMtwvValue}
            sourceSpec={schema.card_source?.MTWV ?? MTWV_SOURCE_SPEC}
            focusTarget={focusTarget}
            sourceDraftText={sourceDraftText}
            onSourceDraftTextChange={onSourceDraftTextChange}
            onSourceJump={onSourceJump}
            initialExpanded={!mainTCardCollapsedIds.includes(cardId)}
            onExpandedChange={(expanded) => setMainTCardExpanded(cardId, expanded)}
          />,
      );
    }

    if (cardId === "mainTarget") {
      return sortableWrapper(
          <MainTargetCard
            cwvValue={imageCwvValue}
            mainThdValue={mainThdValue}
            mtwvValue={imageMtwvValue}
            initialExpanded={!mainTCardCollapsedIds.includes(cardId)}
            onExpandedChange={(expanded) => setMainTCardExpanded(cardId, expanded)}
          />,
      );
    }

    return null;
  };

  const renderHsMetricCard = (cardId: HsMetricCardId) => {
    const collapsed = hsCardCollapsedIds.includes(cardId);
    const sortableWrapper = (children: ReactNode) => isHsAreaCardId(cardId) ? (
      <div key={cardId} style={{
        display: "flex",
        minWidth: 0,
        minHeight: 0,
        width: "100%",
        alignSelf: "stretch",
        gridColumn: hsAreaLayoutColumns === 2 && cardId === hsAreaCardOrder[2] ? "1 / -1" : undefined,
      }}>{children}</div>
    ) : (
      <SortableMetricCard key={cardId} id={cardId} disabled={!collapsed}>
        {children}
      </SortableMetricCard>
    );

    if (cardId === "hsTarget") {
      return sortableWrapper(
        <HsTargetCard
          cwvValue={hsCwvValue}
          inputs={hsTargetInputs}
          thdValues={hsTargetAreaThdValues}
          wetValues={hsTargetWeightWetValues}
          onAreaJump={jumpToHsAreaCard}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setHsCardExpanded(cardId, expanded)}
        />,
      );
    }
    if (cardId === "hsY") {
      return sortableWrapper(
        <HsYCard tomlData={tomlData} source={currentHsYSource} bvValue={imageBvValue}
          sourceDraftText={sourceDraftText} sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange} onSaveSourceDraft={onSaveSourceDraft} onSourceJump={onSourceJump}
          histogramExpanded={!visual.chart_hs_y_histogram_collapsed}
          onHistogramExpandedChange={setHsYHistogramExpanded}
          pseudoHeatmapPoints={hsYPseudoPoints}
          pseudoHeatmapLoading={heatmapLoading}
          pseudoHeatmapFailed={currentHeatmapRows?.failed ?? false}
          onPseudoHeatmapRequest={requestImageHeatmap}
          onSelectHeatmapImages={onSelectHeatmapImages}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setHsCardExpanded(cardId, expanded)} />,
      );
    }
    if (cardId === "hsWeight") {
      return sortableWrapper(
        <HsWeightCard
          domId={hsMetricCardDomId(cardId)}
          source={currentHsWeightSource}
          bvValue={imageBvValue}
          b2dValue={b2dValue}
          midValue={midratioValue}
          wetValues={hsWeightWetValues}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          onInterpolatedChange={updateLiveHsWeightWetValues}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setHsCardExpanded(cardId, expanded)}
        />,
      );
    }
    if (cardId === "hsBright") {
      const brightInput = hsTargetInputs.find((input) => input.id === "BT");
      return sortableWrapper(
        <HsAreaCard
          domId={hsMetricCardDomId(cardId)}
          title="HS Bright Area"
          heatmapKey={HS_AREA_HEATMAP_KEYS.BT}
          source={currentHsBrightAreaSource}
          bvValue={imageBvValue}
          axisValue={evdValue}
          axisLabel="EVD"
          thdLabel="BT_THD"
          thdValue={brightInput?.thd ?? null}
          cornerLabel={"BV\\EVD"}
          sourceJumpLabel="HS.Bright Area"
          sourcePaths={[...HS_BRIGHT_AREA_SOURCE_PATHS]}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          heatmapPoints={hsAreaHeatmapPoints.BT}
          onSelectHeatmapImages={onSelectHeatmapImages}
          heatmapLoading={heatmapLoading}
          heatmapFailed={currentHeatmapRows?.failed ?? false}
          onHeatmapRequest={requestImageHeatmap}
          headerExtraRows={hsAreaHeaderExtraRows(currentHsBrightAreaSource?.rowCount, hsAreaMaxRowCount)}
          onInterpolatedChange={updateLiveHsBrightThdValue}
          layoutColumns={hsAreaLayoutColumns}
          preferVerticalLayout={hsAreaPreferVertical}
          onLayoutToggle={toggleHsAreaLayout}
          onLayoutReset={resetHsAreaLayout}
        />,
      );
    }
    if (cardId === "hsMiddle") {
      const middleInput = hsTargetInputs.find((input) => input.id === "MT");
      return sortableWrapper(
        <HsAreaCard
          domId={hsMetricCardDomId(cardId)}
          title="HS Middle Area"
          heatmapKey={HS_AREA_HEATMAP_KEYS.MT}
          source={currentHsMiddleAreaSource}
          bvValue={imageBvValue}
          axisValue={corrB2mValue}
          axisLabel="Corr_B2M"
          thdLabel="MT_THD"
          thdValue={middleInput?.thd ?? null}
          cornerLabel={"BV\\Corr_B2M"}
          sourceJumpLabel="HS.Middle Area"
          sourcePaths={[...HS_MIDDLE_AREA_SOURCE_PATHS]}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          heatmapPoints={hsAreaHeatmapPoints.MT}
          onSelectHeatmapImages={onSelectHeatmapImages}
          heatmapLoading={heatmapLoading}
          heatmapFailed={currentHeatmapRows?.failed ?? false}
          onHeatmapRequest={requestImageHeatmap}
          headerExtraRows={hsAreaHeaderExtraRows(currentHsMiddleAreaSource?.rowCount, hsAreaMaxRowCount)}
          onInterpolatedChange={updateLiveHsMiddleThdValue}
          layoutColumns={hsAreaLayoutColumns}
          preferVerticalLayout={hsAreaPreferVertical}
          onLayoutToggle={toggleHsAreaLayout}
          onLayoutReset={resetHsAreaLayout}
        />,
      );
    }
    if (cardId === "hsDark") {
      const darkInput = hsTargetInputs.find((input) => input.id === "DT");
      return sortableWrapper(
        <HsAreaCard
          domId={hsMetricCardDomId(cardId)}
          title="HS Dark Area"
          heatmapKey={HS_AREA_HEATMAP_KEYS.DT}
          source={currentHsDarkAreaSource}
          bvValue={imageBvValue}
          axisValue={b2dValue}
          axisLabel="B2D"
          thdLabel="DT_THD"
          thdValue={darkInput?.thd ?? null}
          cornerLabel={"BV\\B2D"}
          sourceJumpLabel="HS.Dark Area"
          sourcePaths={[...HS_DARK_AREA_SOURCE_PATHS]}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          heatmapPoints={hsAreaHeatmapPoints.DT}
          onSelectHeatmapImages={onSelectHeatmapImages}
          heatmapLoading={heatmapLoading}
          heatmapFailed={currentHeatmapRows?.failed ?? false}
          onHeatmapRequest={requestImageHeatmap}
          headerExtraRows={hsAreaHeaderExtraRows(currentHsDarkAreaSource?.rowCount, hsAreaMaxRowCount)}
          onInterpolatedChange={updateLiveHsDarkThdValue}
          layoutColumns={hsAreaLayoutColumns}
          preferVerticalLayout={hsAreaPreferVertical}
          onLayoutToggle={toggleHsAreaLayout}
          onLayoutReset={resetHsAreaLayout}
        />,
      );
    }
    return null;
  };

  const renderNsMetricCard = (cardId: NsMetricCardId) => {
    const collapsed = nsCardCollapsedIds.includes(cardId);
    const sortableWrapper = (children: ReactNode) => (
      <SortableMetricCard key={cardId} id={cardId} disabled={!collapsed}>
        {children}
      </SortableMetricCard>
    );

    if (cardId === "nsTarget") {
      return sortableWrapper(
        <NightSceneTargetCard
          cwvValue={nsCwvValue}
          inputs={nsTargetInputs}
          lowBndBounds={currentNsLowBndBounds}
          areaComputations={nsAreaComputations}
          onAreaJump={jumpToNsAreaCard}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setNsCardExpanded(cardId, expanded)}
        />
      );
    }
    if (cardId === "nsProb") {
      return sortableWrapper(
        <NsProbabilityCard
          probValue={nsProbValue}
          bvProbValue={nsBvProbValue}
          cdfProbValue={nsCdfProbValue}
          bvValue={imageBvValue}
          cdfValue={nsCdfValue}
          source={currentNsProbabilitySource}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          onComputedChange={updateLiveNsProbability}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setNsCardExpanded(cardId, expanded)}
        />
      );
    }
    if (cardId === "nsNorT") {
      return sortableWrapper(
        <NsNorTAreaCard
          domId={nsMetricCardDomId(cardId)}
          source={currentNsNorTSource}
          bvValue={imageBvValue}
          nsEvdValue={nsEvdValue}
          nsNormalFinalThdValue={nsNormalFinalThdValue}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          onSourcePreviewChange={updateNsAreaCellPreview}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setNsCardExpanded(cardId, expanded)}
        />
      );
    }
    if (cardId === "nsBT") {
      return sortableWrapper(
        <NsNorTAreaCard
          domId={nsMetricCardDomId(cardId)}
          tone="bt"
          source={currentNsBTSource}
          bvValue={imageBvValue}
          nsEvdValue={nsEvdValue}
          nsNormalFinalThdValue={nsBTFinalThdValue}
          sourceDraftText={sourceDraftText}
          sourceSavedText={sourceSavedText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSaveSourceDraft={onSaveSourceDraft}
          onSourceJump={onSourceJump}
          onSourcePreviewChange={updateNsAreaCellPreview}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setNsCardExpanded(cardId, expanded)}
        />
      );
    }
    if (cardId === "nsDT") {
      return sortableWrapper(
        <NsDtAreaCard
          domId={nsMetricCardDomId(cardId)}
          source={currentNsDtSource}
          imageThdValue={nsDtImageThdValue}
          imageLimitValue={nsDtImageLimitValue}
          imageYValue={nsDtImageYValue}
          onBoundsChange={updateLiveNsDtBounds}
          sourceDraftText={sourceDraftText}
          onSourceDraftTextChange={onSourceDraftTextChange}
          onSourceJump={onSourceJump}
          initialExpanded={!collapsed}
          onExpandedChange={(expanded) => setNsCardExpanded(cardId, expanded)}
        />
      );
    }
    return null;
  };

  return (
    <div className="flex h-full w-full flex-col" style={canvasStyle}>
      <style>
        {`
          .chart-map-tab-strip::-webkit-scrollbar { display: none; }
          .chart-map-content button[aria-label^="Jump to"]:not([data-abl-row="true"]),
          .chart-map-content button[aria-label^="Collapse"],
          .chart-map-content button[aria-label^="Expand"] {
            transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease;
          }
          .chart-map-content button[aria-label^="Jump to"]:not([data-abl-row="true"]):hover:not(:disabled),
          .chart-map-content button[aria-label^="Collapse"]:hover:not(:disabled),
          .chart-map-content button[aria-label^="Expand"]:hover:not(:disabled) {
            transform: translateY(-1px) scale(1.06);
            border-color: var(--colorBrandStroke1);
            background: color-mix(in srgb, var(--colorBrandBackground2) 66%, var(--colorNeutralBackground1));
            box-shadow: 0 4px 10px color-mix(in srgb, var(--colorBrandForeground1) 24%, transparent);
          }
          .chart-map-content button[aria-label^="Jump to"]:not([data-abl-row="true"]):active:not(:disabled),
          .chart-map-content button[aria-label^="Collapse"]:active:not(:disabled),
          .chart-map-content button[aria-label^="Expand"]:active:not(:disabled) {
            transform: translateY(0) scale(0.97);
          }
          .chart-map-content[data-chart-tab="HS"] button:has(> svg):not([aria-pressed="true"]) {
            transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, color 150ms ease, box-shadow 150ms ease;
            background: var(--colorNeutralBackground1) !important;
          }
          .chart-map-content[data-chart-tab="HS"] button:has(> svg):hover:not(:disabled),
          .chart-map-content[data-chart-tab="HS"] button:has(> svg):focus-visible:not(:disabled) {
            background: var(--colorBrandBackground) !important;
            color: var(--colorNeutralForegroundOnBrand) !important;
            border-color: var(--colorBrandStroke1) !important;
            box-shadow: 0 3px 8px color-mix(in srgb, var(--colorBrandForeground1) 24%, transparent);
            transform: translateY(-1px) scale(1.04);
          }
          .chart-map-content[data-chart-tab="HS"] button:has(> svg):focus-visible:not(:disabled) {
            outline: 2px solid var(--colorBrandStroke1);
            outline-offset: 2px;
          }
          .chart-map-content[data-chart-tab="HS"] button:has(> svg):active:not(:disabled) {
            transform: translateY(0) scale(0.97);
          }
          .chart-map-abl-row:hover:not(:disabled) {
            background: color-mix(in srgb, var(--colorBrandBackground2) 22%, var(--colorNeutralBackground1));
            box-shadow: inset 3px 0 0 var(--colorBrandForeground1);
          }
          .chart-map-target-term-card {
            transition: transform 160ms ease, filter 160ms ease;
          }
          .chart-map-target-term-card:hover {
            transform: translateY(-3px);
            filter: drop-shadow(0 8px 12px color-mix(in srgb, var(--colorNeutralForeground1) 18%, transparent));
          }
          .chart-map-ns-probability-grid {
            grid-template-columns: minmax(210px, 0.8fr) repeat(2, minmax(0, 1fr));
          }
          .chart-map-ns-probability-grid > div + div {
            border-left: 1px solid var(--colorNeutralStroke2);
          }
          @container ns-probability (max-width: 740px) {
            .chart-map-ns-probability-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .chart-map-ns-probability-parameters { grid-column: 1 / -1; }
            .chart-map-ns-probability-tables { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .chart-map-ns-probability-grid > div:nth-child(2) { border-left: none; }
            .chart-map-ns-probability-grid > div + div { border-top: 1px solid var(--colorNeutralStroke2); }
          }
          @container ns-probability (max-width: 440px) {
            .chart-map-ns-probability-grid,
            .chart-map-ns-probability-tables { grid-template-columns: minmax(0, 1fr); }
            .chart-map-ns-probability-grid > div + div { border-left: none; }
          }
          .face-probability-curve-grid {
            grid-template-columns: minmax(175px, 0.7fr) repeat(2, minmax(0, 1fr));
          }
          .face-probability-axis-tables-body {
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: auto auto;
            align-content: space-between;
            row-gap: 12px;
            padding: 14% 0 15%;
          }
          @container (max-width: 760px) {
            .face-probability-curve-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .face-probability-curve-grid > .face-probability-axis-tables { grid-column: 1 / -1; }
            .face-probability-axis-tables-body {
              grid-template-columns: repeat(2, minmax(0, 1fr));
              grid-template-rows: auto;
              align-content: start;
              column-gap: 12px;
              row-gap: 0;
              padding: 12px;
            }
          }
          @container (max-width: 520px) {
            .face-probability-curve-grid { grid-template-columns: minmax(0, 1fr); }
            .face-probability-curve-grid > .face-probability-axis-tables { grid-column: auto; }
            .face-probability-axis-tables-body {
              grid-template-columns: minmax(0, 1fr);
              grid-template-rows: auto auto;
              row-gap: 12px;
              padding: 12px;
            }
          }
          .chart-map-hs-y-histogram {
            min-width: 0;
            margin: -10px -12px 0;
            border-bottom: 1px solid var(--colorNeutralStroke2);
            background: var(--colorNeutralBackground1);
          }
          .chart-map-hs-y-panels {
            min-width: 0;
            margin: 0 -12px -12px;
            grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.6fr);
            align-items: stretch;
          }
          .hs-y-pseudo-scatter-grid > :not(.hs-y-pseudo-scatter-layer) {
            border-right-style: dashed !important;
            border-bottom-style: dashed !important;
          }
          .hs-y-pseudo-scatter-layer {
            z-index: 3;
          }
          @media (prefers-reduced-motion: reduce) {
            .chart-map-content[data-chart-tab="HS"] button:has(> svg) {
              transition: none;
              transform: none !important;
            }
            .chart-map-content button[aria-label^="Jump to"]:not([data-abl-row="true"]),
            .chart-map-content button[aria-label^="Collapse"],
            .chart-map-content button[aria-label^="Expand"],
            .chart-map-target-term-card { transition: none; }
          }
        `}
      </style>
      <div className="chart-map-tab-strip h-8 shrink-0 overflow-x-auto overflow-y-hidden px-3" style={tabStripWrapStyle}>
        <div className="flex h-full min-w-max items-center gap-0.5">
          {CHART_TABS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              style={tabButtonStyle(item === tab)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="chart-map-content min-h-0 flex-1 overflow-x-auto overflow-y-scroll px-3 pb-3 pt-2" data-isp6s-chart-scroll="true" data-chart-tab={tab}>
        <div style={innerCanvasStyle}>
          {loading && (!isFaceTab || !currentFaceFbtSource) && !(tab === "HS" && currentHsWeightSource)
            && !(tab === "NS" && (currentNsProbabilitySource || currentNsNorTSource || currentNsBTSource || currentNsDtSource)) && (
            <div className="mb-2 text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>
              loading...
            </div>
          )}

          {tab === "MainT" && (
            <DndContext
              sensors={mainTCardSensors}
              collisionDetection={closestCenter}
              onDragEnd={onMainTCardDragEnd}
            >
              <SortableContext items={visibleMainTCardOrder} strategy={verticalListSortingStrategy}>
                {visibleMainTCardOrder.map(renderMainTMetricCard)}
              </SortableContext>
            </DndContext>
          )}

          {tab === "HS" && (
            <DndContext
              sensors={mainTCardSensors}
              collisionDetection={closestCenter}
              onDragEnd={onHsCardDragEnd}
            >
              <SortableContext items={hsCardOrder.filter((id) => !isHsAreaCardId(id))} strategy={verticalListSortingStrategy}>
                {hsCardOrder.map((cardId) => {
                  if (!isHsAreaCardId(cardId)) return renderHsMetricCard(cardId);
                  if (cardId !== hsAreaCardOrder[0]) return null;
                  return (
                    <div
                      key="hsAreaGroup"
                      ref={hsAreaGroupRef}
                      style={{ minWidth: 0, width: "100%", marginBottom: 12 }}
                    >
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: `repeat(${hsAreaLayoutColumns}, minmax(0, 1fr))`,
                        minWidth: 0,
                        gap: HS_AREA_CARD_GAP,
                        alignItems: "stretch",
                      }}>
                        {hsAreaCardOrder.map(renderHsMetricCard)}
                      </div>
                    </div>
                  );
                })}
              </SortableContext>
            </DndContext>
          )}

          {tab === "NS" && (
            <DndContext
              sensors={mainTCardSensors}
              collisionDetection={closestCenter}
              onDragEnd={onNsCardDragEnd}
            >
              <SortableContext items={nsCardOrder} strategy={verticalListSortingStrategy}>
                {nsCardOrder.map(renderNsMetricCard)}
              </SortableContext>
            </DndContext>
          )}

          {tab === "Touch" && (
            <TouchTabContent
              source={currentTouchTargetSource}
              bvValue={imageBvValue}
              cwvValue={touchCwvValue}
              meterYValue={touchMeterYValue}
              aeTargetValue={touchAeTargetValue}
              normalTargetValue={touchNormalTargetValue}
              onSourceJump={onSourceJump}
            />
          )}

          {tab === "ABL" && (
            <AblTabContent
              sections={sections}
              onSourceJump={onSourceJump}
            />
          )}

          {isFaceTab && (
            <FaceTabContent
              source={currentFaceFbtSource}
              active={active}
              focusTarget={focusTarget}
              onFocusHandled={onFocusHandled}
              imageHeatmapPoints={imageHeatmapPoints}
              currentImagePath={currentImagePath}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={currentHeatmapRows?.failed ?? false}
              onHeatmapRequest={() => {
                if (currentHeatmapRows?.failed) {
                  setHeatmapRows(null);
                  setHeatmapRetry((current) => current + 1);
                }
                setHeatmapRequested(true);
              }}
              fltMode={tab === "Face_FLT"}
              bvValue={imageBvValue}
              cwvValue={faceCwvValue}
              cwvSourceKey={FACE_CWV_KEYS.find((key) => readTomlValue(tomlData, key) !== null)}
              fdyValue={tab === "Face_FLT" ? faceFltFdyValue : faceFbtFdyValue}
              faceProbValue={faceExifProbValue}
              faceStsSizeValue={readTomlValue(tomlData, FACE_STS_SIZE_KEY)}
              faceStsLocValue={readTomlValue(tomlData, FACE_STS_LOC_KEY)}
              faceProbExifValue={faceExifProbValue}
              fdszValue={faceFltFdszValue}
              fdszRaValue={faceFltFdszRaValue}
              useParameterFdszRaForExif={visual.chart_face_flt_exif_use_parameter_fdsz_ra}
              onToggleFdszRaExifSource={() => patchVis({
                chart_face_flt_exif_use_parameter_fdsz_ra: !visual.chart_face_flt_exif_use_parameter_fdsz_ra,
              })}
              nsProbValue={nsProbValue}
              aeTargetValue={readTomlValue(tomlData, FACE_AE_TARGET_KEY)}
              cwrLowBoundValue={readTomlValue(tomlData, FACE_CWR_LOW_BOUND_KEY)}
              cwrHighBoundValue={readTomlValue(tomlData, FACE_CWR_HIGH_BOUND_KEY)}
              normalTargetSource={normalTargetFormulaSource}
              normalTargetParameterValues={normalTargetParameterValues}
              oeSysValue={tab === "Face_FLT" ? faceFltOeSysValue : faceFbtOeSysValue}
              targetValue={tab === "Face_FLT" ? faceFltTargetValue : faceFbtTargetValue}
              fddrValue={tab === "Face_FLT" ? faceFltFddrValue : faceFbtFddrValue}
              fddrRaValue={tab === "Face_FLT" ? faceFltFddrRaValue : faceFbtFddrRaValue}
              drValue={tab === "Face_FLT" ? faceFltDrValue : faceFbtDrValue}
              fdThValue={tab === "Face_FLT" ? faceFltFdThValue : faceFbtFdThValue}
              fdMinThValue={tab === "Face_FLT" ? faceFltFdMinThValue : faceFbtFdMinThValue}
              oethValue={tab === "Face_FLT" ? faceFltOethValue : faceFbtOethValue}
              sourceDraftText={sourceDraftText}
              sourceInitialText={sourceInitialText}
              sourceSavedText={sourceSavedText}
              onSourceDraftTextChange={onSourceDraftTextChange}
              onSaveSourceDraft={onSaveSourceDraft}
              collapsedIds={visual.chart_face_card_collapsed}
              onCollapsedIdsChange={(next) => patchVis({ chart_face_card_collapsed: next })}
              onSourceJump={onSourceJump}
            />
          )}

          {tab !== "HS" && tab !== "NS" && tab !== "Touch" && tab !== "ABL" && !isFaceTab && sections.map((section) => (
            <section key={section.id} style={sourceSectionStyle}>
              <div style={sourceSectionHeaderStyle}>
                <span style={sourceSectionTitleStyle}>{section.title}</span>
                {section.subtitle && <span style={sourceSectionSubtitleStyle}>{section.subtitle}</span>}
              </div>
              <div className="flex flex-col gap-2">
                {section.rows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    title={`跳转到源码：${row.path} · L${row.line}`}
                    aria-label={`跳转到源码：${row.path} · L${row.line}`}
                    onClick={() => {
                      if (!onSourceJump || row.line <= 0) return;
                      onSourceJump(`${section.title}.${row.label}`, {
                        line_ranges: [[row.line, row.line]],
                        jump_to: "first",
                        highlight: "ranges",
                      });
                    }}
                    style={sourceRowButtonStyle(Boolean(onSourceJump && row.line > 0))}
                  >
                    <div style={labelStyle} title={`${row.path} · L${row.line}`}>
                      {row.label}
                    </div>
                    <div className="flex min-w-0 flex-wrap gap-2">
                      {row.values.map((value, idx) => (
                        <span
                          key={`${row.id}:${idx}`}
                          title={`${row.path} · L${row.line}`}
                          style={valueBoxStyle}
                        >
                          {value}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}

          {!loading && message && tab !== "NS" && (
            <div className="rounded-t-md border px-3 py-2 text-xs"
                 style={{
                   borderColor: "var(--colorNeutralStroke2)",
                   color: "var(--colorNeutralForeground3)",
                   background: "var(--colorNeutralBackground2)",
                 }}>
              {message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

async function loadMainTargetThreshold(
  filePath: string,
  rowsConfig: Array<{ label: MainTargetThresholdRow["label"]; path: string }> = MAIN_TARGET_THRESHOLD_ROWS,
): Promise<MainTargetThresholdRow[]> {
  const rows: MainTargetThresholdRow[] = [];
  for (const row of rowsConfig) {
    const fields = await loadFieldEntriesAtPath(filePath, row.path);
    rows.push({
      label: row.label,
      path: row.path,
      values: fields.length > 0 ? fields.map((field) => field.value) : ["-"],
      fields,
    });
  }
  return rows;
}

async function loadMtwvWeightTable(
  filePath: string,
  path: string = MTWV_WEIGHT_TABLE_PATH,
): Promise<MtwvSource> {
  const fields = await loadFieldEntriesAtPath(filePath, path);
  return {
    path,
    rows: buildMtwvRows(path, fields),
  };
}

async function loadNsLowBndBounds(filePath: string): Promise<NsLowBndBounds> {
  const [lowFields, limitFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_LOWBND_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_LOWBND_THD_LIMIT_PATH),
  ]);
  return {
    low: firstNumericFieldEntryValue(lowFields),
    limit: firstNumericFieldEntryValue(limitFields),
  };
}

async function loadNsDtSource(filePath: string): Promise<NsDtSource> {
  const [darkYFields, thdFields, limitFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_DT_DARK_Y_PATH),
    loadFieldEntriesAtPath(filePath, NS_LOWBND_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_LOWBND_THD_LIMIT_PATH),
  ]);
  const darkYField = firstNumericFieldEntry(darkYFields);
  const thdField = firstNumericFieldEntry(thdFields);
  const limitField = firstNumericFieldEntry(limitFields);
  return {
    darkYPath: NS_DT_DARK_Y_PATH,
    thdPath: NS_LOWBND_THD_PATH,
    limitPath: NS_LOWBND_THD_LIMIT_PATH,
    darkYValue: parseFiniteNumber(darkYField?.value),
    thdValue: parseFiniteNumber(thdField?.value),
    limitValue: parseFiniteNumber(limitField?.value),
    darkYField,
    thdField,
    limitField,
    fields: [...darkYFields, ...thdFields, ...limitFields].sort(compareFieldEntries),
  };
}

function previewNsDtSourceFromDraft(source: NsDtSource | null, draftText: string | null | undefined): NsDtSource | null {
  if (!source) return null;
  const draft = hsDraftProjection(source.fields, draftText);
  if (!draft) return source;
  return {
    ...source,
    darkYValue: draft.value(source.darkYValue, source.darkYField),
    thdValue: draft.value(source.thdValue, source.thdField),
    limitValue: draft.value(source.limitValue, source.limitField),
    darkYField: draft.field(source.darkYField),
    thdField: draft.field(source.thdField),
    limitField: draft.field(source.limitField),
    fields: draft.fields,
  };
}

async function loadTouchTargetSource(filePath: string): Promise<TouchTargetSource> {
  const [
    cwrLowBoundFields,
    cwrHighBoundFields,
    meterWeightFields,
    meterYLowBoundFields,
    meterYHighBoundFields,
    meterStableMaxFields,
    meterStableMinFields,
  ] = await Promise.all([
    loadFieldEntriesAtPath(filePath, TOUCH_CWR_LOW_BOUND_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_CWR_HIGH_BOUND_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_METER_WEIGHT_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_METER_TARGET_LOW_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_METER_TARGET_HIGH_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_METER_STABLE_MAX_PATH),
    loadFieldEntriesAtPath(filePath, TOUCH_METER_STABLE_MIN_PATH),
  ]);
  const sourceValue = (path: string, fields: FieldEntry[]): TouchSourceValue => {
    const field = firstNumericFieldEntry(fields);
    return {
      path,
      value: parseFiniteNumber(field?.value),
      field,
    };
  };
  return {
    cwrLowBound: sourceValue(TOUCH_CWR_LOW_BOUND_PATH, cwrLowBoundFields),
    cwrHighBound: sourceValue(TOUCH_CWR_HIGH_BOUND_PATH, cwrHighBoundFields),
    meterWeight: sourceValue(TOUCH_METER_WEIGHT_PATH, meterWeightFields),
    meterYLowBound: sourceValue(TOUCH_METER_TARGET_LOW_PATH, meterYLowBoundFields),
    meterYHighBound: sourceValue(TOUCH_METER_TARGET_HIGH_PATH, meterYHighBoundFields),
    meterStableMax: sourceValue(TOUCH_METER_STABLE_MAX_PATH, meterStableMaxFields),
    meterStableMin: sourceValue(TOUCH_METER_STABLE_MIN_PATH, meterStableMinFields),
    fields: [
      ...cwrLowBoundFields,
      ...cwrHighBoundFields,
      ...meterWeightFields,
      ...meterYLowBoundFields,
      ...meterYHighBoundFields,
      ...meterStableMaxFields,
      ...meterStableMinFields,
    ].sort(compareFieldEntries),
  };
}

async function loadNsProbabilityCurveSource(filePath: string): Promise<NsProbabilityCurveSource> {
  const [
    bvX0Fields,
    bvY0Fields,
    bvX1Fields,
    bvY1Fields,
    cdfX0Fields,
    cdfX1Fields,
    cdfY0Fields,
    cdfY1Fields,
  ] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_BV_PROB_Y1_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_CDF_PROB_Y1_PATH),
  ]);
  const bvX0Field = firstNumericFieldEntry(bvX0Fields);
  const bvY0Field = firstNumericFieldEntry(bvY0Fields);
  const bvX1Field = firstNumericFieldEntry(bvX1Fields);
  const bvY1Field = firstNumericFieldEntry(bvY1Fields);
  const cdfX0Field = firstNumericFieldEntry(cdfX0Fields);
  const cdfX1Field = firstNumericFieldEntry(cdfX1Fields);
  const cdfY0Field = firstNumericFieldEntry(cdfY0Fields);
  const cdfY1Field = firstNumericFieldEntry(cdfY1Fields);
  return {
    bv: {
      x0: parseFiniteNumber(bvX0Field?.value),
      x1: parseFiniteNumber(bvX1Field?.value),
      y0: parseFiniteNumber(bvY0Field?.value),
      y1: parseFiniteNumber(bvY1Field?.value),
      fields: {
        x0: bvX0Field,
        x1: bvX1Field,
        y0: bvY0Field,
        y1: bvY1Field,
      },
    },
    cdf: {
      x0: parseFiniteNumber(cdfX0Field?.value),
      x1: parseFiniteNumber(cdfX1Field?.value),
      y0: parseFiniteNumber(cdfY0Field?.value),
      y1: parseFiniteNumber(cdfY1Field?.value),
      fields: {
        x0: cdfX0Field,
        x1: cdfX1Field,
        y0: cdfY0Field,
        y1: cdfY1Field,
      },
    },
    fields: [
      bvX0Field,
      bvY0Field,
      bvX1Field,
      bvY1Field,
      cdfX0Field,
      cdfX1Field,
      cdfY0Field,
      cdfY1Field,
    ].filter((field): field is FieldEntry => Boolean(field)),
  };
}

async function loadNsNorTSource(filePath: string): Promise<NsNorTSource> {
  const [
    bvFields,
    thdFields,
    evdDarkestFields,
    evdBrightestFields,
    nsEnFields,
    nsPcntFields,
    flatThdFields,
    flatProbX0Fields,
    flatProbY0Fields,
    flatProbX1Fields,
    flatProbY1Fields,
  ] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_NORT_BV_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_EVD_DARKEST_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_EVD_BRIGHTEST_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_NS_EN_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_NS_PCNT_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_Y1_PATH),
  ]);
  const numericBvFields = numericFieldEntries(bvFields);
  const numericThdFields = numericFieldEntries(thdFields);
  const columnCount = Math.max(numericBvFields.length, numericThdFields.length, 1);
  const flatProbX0Field = firstNumericFieldEntry(flatProbX0Fields);
  const flatProbY0Field = firstNumericFieldEntry(flatProbY0Fields);
  const flatProbX1Field = firstNumericFieldEntry(flatProbX1Fields);
  const flatProbY1Field = firstNumericFieldEntry(flatProbY1Fields);
  const evdDarkestField = firstNumericFieldEntry(evdDarkestFields);
  const evdBrightestField = firstNumericFieldEntry(evdBrightestFields);
  const numericNsEnFields = numericFieldEntries(nsEnFields);
  const nsEnField = numericNsEnFields[0] ?? null;
  const nsPcntField = firstNumericFieldEntry(nsPcntFields);
  const flatThdField = firstNumericFieldEntry(flatThdFields);

  return {
    bvPath: NS_NORT_BV_PATH,
    thdPath: NS_NORT_THD_PATH,
    bvValues: Array.from({ length: columnCount }, (_, index) => parseFiniteNumber(numericBvFields[index]?.value)),
    thdValues: Array.from({ length: columnCount }, (_, index) => parseFiniteNumber(numericThdFields[index]?.value)),
    bvFields: Array.from({ length: columnCount }, (_, index) => numericBvFields[index] ?? null),
    thdFields: Array.from({ length: columnCount }, (_, index) => numericThdFields[index] ?? null),
    nsEvdDefinePath: NS_NORT_NS_EN_PATH,
    nsEvdIntervalValues: [
      parseFiniteNumber(evdDarkestField?.value),
      parseFiniteNumber(evdBrightestField?.value),
    ],
    nsEvdIntervalFields: [evdDarkestField, evdBrightestField],
    nsEvdDefineValues: Array.from({ length: 2 }, (_, index) => parseFiniteNumber(numericNsEnFields[index]?.value)),
    nsEvdDefineFields: Array.from({ length: 2 }, (_, index) => numericNsEnFields[index] ?? null),
    flatSettings: {
      nsEn: {
        label: "ns_en",
        path: NS_NORT_NS_EN_PATH,
        value: parseFiniteNumber(nsEnField?.value),
        field: nsEnField,
      },
      nsPcnt: {
        label: "ns_pcnt",
        path: NS_NORT_NS_PCNT_PATH,
        value: parseFiniteNumber(nsPcntField?.value),
        field: nsPcntField,
      },
      flatThd: {
        label: "ns_flat_thd",
        path: NS_NORT_FLAT_THD_PATH,
        value: parseFiniteNumber(flatThdField?.value),
        field: flatThdField,
      },
    },
    flatProb: {
      x0: parseFiniteNumber(flatProbX0Field?.value),
      x1: parseFiniteNumber(flatProbX1Field?.value),
      y0: parseFiniteNumber(flatProbY0Field?.value),
      y1: parseFiniteNumber(flatProbY1Field?.value),
      fields: {
        x0: flatProbX0Field,
        x1: flatProbX1Field,
        y0: flatProbY0Field,
        y1: flatProbY1Field,
      },
    },
    fields: [
      ...bvFields,
      ...thdFields,
      evdDarkestField,
      evdBrightestField,
      ...numericNsEnFields,
      nsPcntField,
      flatThdField,
      flatProbX0Field,
      flatProbY0Field,
      flatProbX1Field,
      flatProbY1Field,
    ].filter((field): field is FieldEntry => Boolean(field)).sort(compareFieldEntries),
  };
}

async function loadNsBTSource(filePath: string): Promise<NsNorTSource> {
  const [
    bvFields,
    thdFields,
    nsPcntFields,
    flatThdFields,
    flatProbX0Fields,
    flatProbY0Fields,
    flatProbX1Fields,
    flatProbY1Fields,
    skySuppressionFields,
    skyProbX0Fields,
    skyProbY0Fields,
    skyProbX1Fields,
    skyProbY1Fields,
  ] = await Promise.all([
    loadFieldEntriesAtPath(filePath, NS_NORT_BV_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_NS_PCNT_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_THD_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_NORT_FLAT_PROB_Y1_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_SKYSUP_EN_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_SKY_PROB_X0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_SKY_PROB_Y0_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_SKY_PROB_X1_PATH),
    loadFieldEntriesAtPath(filePath, NS_BT_SKY_PROB_Y1_PATH),
  ]);
  const numericBvFields = numericFieldEntries(bvFields);
  const numericThdFields = numericFieldEntries(thdFields);
  const columnCount = Math.max(numericBvFields.length, numericThdFields.length, 1);
  const nsPcntField = firstNumericFieldEntry(nsPcntFields);
  const flatThdField = firstNumericFieldEntry(flatThdFields);
  const flatProbX0Field = firstNumericFieldEntry(flatProbX0Fields);
  const flatProbY0Field = firstNumericFieldEntry(flatProbY0Fields);
  const flatProbX1Field = firstNumericFieldEntry(flatProbX1Fields);
  const flatProbY1Field = firstNumericFieldEntry(flatProbY1Fields);
  const skyProbX0Field = firstNumericFieldEntry(skyProbX0Fields);
  const skyProbY0Field = firstNumericFieldEntry(skyProbY0Fields);
  const skyProbX1Field = firstNumericFieldEntry(skyProbX1Fields);
  const skyProbY1Field = firstNumericFieldEntry(skyProbY1Fields);

  return {
    bvPath: NS_NORT_BV_PATH,
    thdPath: NS_BT_THD_PATH,
    // This display field may be a macro, boolean or string literal. Keep its
    // exact text separate from the numeric table's token projection/editing.
    skySuppressionField: skySuppressionFields.find((field) => field.path === NS_BT_SKYSUP_EN_PATH) ?? null,
    bvValues: Array.from({ length: columnCount }, (_, index) => parseFiniteNumber(numericBvFields[index]?.value)),
    thdValues: Array.from({ length: columnCount }, (_, index) => parseFiniteNumber(numericThdFields[index]?.value)),
    bvFields: Array.from({ length: columnCount }, (_, index) => numericBvFields[index] ?? null),
    thdFields: Array.from({ length: columnCount }, (_, index) => numericThdFields[index] ?? null),
    nsEvdDefinePath: "",
    nsEvdIntervalValues: [],
    nsEvdIntervalFields: [],
    nsEvdDefineValues: [],
    nsEvdDefineFields: [],
    flatSettings: {
      nsEn: {
        label: "ns_en",
        path: "",
        value: NaN,
        field: null,
      },
      nsPcnt: {
        label: "ns_pcnt",
        path: NS_BT_NS_PCNT_PATH,
        value: parseFiniteNumber(nsPcntField?.value),
        field: nsPcntField,
      },
      flatThd: {
        label: "ns_flat_thd",
        path: NS_NORT_FLAT_THD_PATH,
        value: parseFiniteNumber(flatThdField?.value),
        field: flatThdField,
      },
    },
    flatProb: {
      x0: parseFiniteNumber(flatProbX0Field?.value),
      x1: parseFiniteNumber(flatProbX1Field?.value),
      y0: parseFiniteNumber(flatProbY0Field?.value),
      y1: parseFiniteNumber(flatProbY1Field?.value),
      fields: { x0: flatProbX0Field, x1: flatProbX1Field, y0: flatProbY0Field, y1: flatProbY1Field },
    },
    skyProb: {
      x0: parseFiniteNumber(skyProbX0Field?.value),
      x1: parseFiniteNumber(skyProbX1Field?.value),
      y0: parseFiniteNumber(skyProbY0Field?.value),
      y1: parseFiniteNumber(skyProbY1Field?.value),
      fields: {
        x0: skyProbX0Field,
        x1: skyProbX1Field,
        y0: skyProbY0Field,
        y1: skyProbY1Field,
      },
    },
    fields: [
      ...bvFields,
      ...thdFields,
      nsPcntField,
      flatThdField,
      flatProbX0Field,
      flatProbY0Field,
      flatProbX1Field,
      flatProbY1Field,
      skyProbX0Field,
      skyProbY0Field,
      skyProbX1Field,
      skyProbY1Field,
    ].filter((field): field is FieldEntry => Boolean(field)).sort(compareFieldEntries),
  };
}

async function loadHsWeightSource(filePath: string): Promise<HsWeightSource> {
  const [bvFields, drFields, midFields, valueFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, HS_WEIGHT_BV_PATH),
    loadFieldEntriesAtPath(filePath, HS_WEIGHT_DR_B2D_PATH),
    loadFieldEntriesAtPath(filePath, HS_WEIGHT_MID_PATH),
    loadFieldEntriesAtPath(filePath, HS_WEIGHT_VALUE_PATH),
  ]);
  const bvAxisFields = numericFieldEntries(bvFields);
  const midAxisFields = numericFieldEntries(midFields);
  const bvAxis = bvAxisFields.map((field) => parseFiniteNumber(field.value));
  const midAxis = midAxisFields.map((field) => parseFiniteNumber(field.value));
  const bvCount = Math.max(1, bvAxis.length);
  const midCount = Math.max(1, midAxis.length);
  const matrix = buildHsWeightValues(valueFields, bvCount, midCount);
  const drB2d = buildHsDrB2dRows(drFields, matrix.values);

  return {
    bvPath: HS_WEIGHT_BV_PATH,
    drB2dPath: HS_WEIGHT_DR_B2D_PATH,
    midPath: HS_WEIGHT_MID_PATH,
    matrixPath: HS_WEIGHT_VALUE_PATH,
    bvAxis,
    bvAxisFields,
    drB2dRows: drB2d.rows,
    drB2dFields: drB2d.fields,
    midAxis,
    midAxisFields,
    values: matrix.values,
    valueFields: matrix.fields,
    fields: [...bvFields, ...drFields, ...midFields, ...valueFields].sort(compareFieldEntries),
  };
}

async function loadHsYSource(filePath: string): Promise<HsYSource> {
  const [midLowFields, midHighFields, darkHighFields, ltmBlendFields, brightBvFields, brightestFields,
    pseudoBvFields, pseudoClipFields, pseudoDeltaFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, HS_Y_MID_LOW_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_MID_HIGH_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_DARK_LIMIT_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_LTM_BLEND_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_BRIGHT_BV_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_BRIGHTEST_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_PSEUDO_BV_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_PSEUDO_CLIP_PATH),
    loadFieldEntriesAtPath(filePath, HS_Y_PSEUDO_DELTA_PATH),
  ]);
  const fields = [...midLowFields, ...midHighFields, ...darkHighFields, ...ltmBlendFields, ...brightBvFields, ...brightestFields,
    ...pseudoBvFields, ...pseudoClipFields, ...pseudoDeltaFields]
    .sort(compareFieldEntries);
  return {
    midLowField: firstNumericFieldEntry(midLowFields),
    midHighField: firstNumericFieldEntry(midHighFields),
    darkHighField: firstNumericFieldEntry(darkHighFields),
    ltmBlendField: firstNumericFieldEntry(ltmBlendFields),
    // Keep exact path positions so a missing node cannot shift BV/value pairs.
    brightBvFields: Array.from({ length: HS_Y_BRIGHT_NODE_COUNT }, (_, index) =>
      brightBvFields.find((field) => field.path === `${HS_Y_BRIGHT_BV_PATH}.${index}`) ?? null),
    brightestFields: Array.from({ length: HS_Y_BRIGHT_NODE_COUNT }, (_, index) =>
      brightestFields.find((field) => field.path === `${HS_Y_BRIGHTEST_PATH}.${index}`) ?? null),
    pseudoBvFields: Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) =>
      pseudoBvFields.find((field) => field.path === `${HS_Y_PSEUDO_BV_PATH}.${index}`) ?? null),
    pseudoClipFields: Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) =>
      pseudoClipFields.find((field) => field.path === `${HS_Y_PSEUDO_CLIP_PATH}.${index}`) ?? null),
    pseudoDeltaFields: Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, rowIndex) =>
      Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, columnIndex) =>
        pseudoDeltaFields.find((field) => field.path === `${HS_Y_PSEUDO_DELTA_PATH}.${rowIndex * HS_Y_PSEUDO_COLUMN_COUNT + columnIndex}`) ?? null)),
    fields,
  };
}

function previewHsYSourceFromDraft(source: HsYSource | null, draftText: string | null | undefined): HsYSource | null {
  if (!source) return null;
  const draft = hsDraftProjection(source.fields, draftText);
  return draft ? mapHsYSourceFields(source, draft.field) : source;
}

function mapHsYSourceFields(source: HsYSource, project: (field: FieldEntry | null) => FieldEntry | null): HsYSource {
  return {
    midLowField: project(source.midLowField),
    midHighField: project(source.midHighField),
    darkHighField: project(source.darkHighField),
    ltmBlendField: project(source.ltmBlendField),
    brightBvFields: source.brightBvFields.map(project),
    brightestFields: source.brightestFields.map(project),
    pseudoBvFields: source.pseudoBvFields.map(project),
    pseudoClipFields: source.pseudoClipFields.map(project),
    pseudoDeltaFields: source.pseudoDeltaFields.map((row) => row.map(project)),
    fields: source.fields.map((field) => project(field)!),
  };
}

function updateHsYSourceField(source: HsYSource, field: FieldEntry, value: string): HsYSource {
  return mapHsYSourceFields(source, (candidate) => sameFieldEntry(candidate, field) ? { ...candidate!, value } : candidate);
}

async function loadHsBrightAreaSource(filePath: string): Promise<HsAreaSource> {
  return loadHsAreaSource(filePath, HS_BRIGHT_AREA_SOURCE_CONFIG);
}

async function loadHsMiddleAreaSource(filePath: string): Promise<HsAreaSource> {
  return loadHsAreaSource(filePath, HS_MIDDLE_AREA_SOURCE_CONFIG);
}

async function loadHsDarkAreaSource(filePath: string): Promise<HsAreaSource> {
  return loadHsAreaSource(filePath, HS_DARK_AREA_SOURCE_CONFIG);
}

async function loadHsAreaSource(filePath: string, config: HsAreaSourceConfig): Promise<HsAreaSource> {
  const [rowHeaderFields, columnHeaderFields, valueFields, rowCountFields, columnCountFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, config.rowHeaderPath),
    loadFieldEntriesAtPath(filePath, config.columnHeaderPath),
    loadFieldEntriesAtPath(filePath, config.valuePath),
    loadFieldEntriesAtPath(filePath, config.rowCountPath),
    loadFieldEntriesAtPath(filePath, config.columnCountPath),
  ]);
  const numericRowHeaderFields = numericFieldEntries(rowHeaderFields);
  const numericColumnHeaderFields = numericFieldEntries(columnHeaderFields);
  const numericValueFields = numericFieldEntries(valueFields);
  const specifiedRowCount = positiveIntegerFieldValue(rowCountFields);
  const specifiedColumnCount = positiveIntegerFieldValue(columnCountFields);
  const inferredShape = inferHsAreaMatrixShape(numericValueFields, config.valuePath);
  const rowCount = specifiedRowCount
    ?? positiveLength(numericRowHeaderFields.length)
    ?? inferredShape.rowCount
    ?? (specifiedColumnCount ? positiveLength(Math.ceil(numericValueFields.length / specifiedColumnCount)) : null)
    ?? 1;
  const columnCount = specifiedColumnCount
    ?? positiveLength(numericColumnHeaderFields.length)
    ?? inferredShape.columnCount
    ?? positiveLength(Math.ceil(numericValueFields.length / rowCount))
    ?? 1;
  const rowAxis = buildHsAreaAxis(numericRowHeaderFields, rowCount);
  const columnAxis = buildHsAreaAxis(numericColumnHeaderFields, columnCount);
  const matrix = buildHsAreaMatrix(numericValueFields, rowCount, columnCount, config.valuePath);

  return {
    rowHeaderPath: config.rowHeaderPath,
    columnHeaderPath: config.columnHeaderPath,
    valuePath: config.valuePath,
    rowCountPath: config.rowCountPath,
    columnCountPath: config.columnCountPath,
    rowCount,
    columnCount,
    rowHeaders: rowAxis.values,
    rowHeaderFields: rowAxis.fields,
    columnHeaders: columnAxis.values,
    columnHeaderFields: columnAxis.fields,
    values: matrix.values,
    valueFields: matrix.fields,
    fields: [...rowHeaderFields, ...columnHeaderFields, ...valueFields, ...rowCountFields, ...columnCountFields]
      .sort(compareFieldEntries),
  };
}

async function loadFaceFbtSource(filePath: string, fltMode = false): Promise<FaceFbtSource> {
  // Face_FLT stores BV on the row axis and DR on the column axis; keep the
  // Face table's axis convention (row = BV, column = DR) when loading it.
  const fdColumnHeaderPath = fltMode ? FACE_FLT_DR_HEADER_PATH : FACE_FBT_FD_DR_HEADER_PATH;
  const fdRowHeaderPath = fltMode ? FACE_FLT_BV_HEADER_PATH : FACE_FBT_FD_ROW_HEADER_PATH;
  const nsColumnHeaderPath = fltMode ? FACE_FLT_NS_DR_HEADER_PATH : FACE_FBT_NS_DR_HEADER_PATH;
  const nsRowHeaderPath = fltMode ? FACE_FLT_NS_BV_HEADER_PATH : FACE_FBT_NS_FD_ROW_HEADER_PATH;
  const [fdTh, nsFdTh, fdMinTh, nsFdMinTh, oeth, nsOeth, faceProb, fddrRa, fdszRa, faceStsSize, faceStsLoc, cwrBounds] = await Promise.all([
    loadFaceBvDrTableSource(filePath, "fd_th_tbl", fltMode ? FACE_FLT_FDTH_TABLE_PATH : FACE_FBT_FDTH_TABLE_PATH, fdColumnHeaderPath, fdRowHeaderPath),
    loadFaceBvDrTableSource(filePath, "ns_fd_th_tbl", fltMode ? FACE_FLT_NS_FDTH_TABLE_PATH : FACE_FBT_NS_FDTH_TABLE_PATH, nsColumnHeaderPath, nsRowHeaderPath),
    loadFaceBvDrTableSource(filePath, "fd_minth_tbl", fltMode ? FACE_FLT_FDMINTH_TABLE_PATH : FACE_FBT_FDMINTH_TABLE_PATH, fdColumnHeaderPath, fdRowHeaderPath),
    loadFaceBvDrTableSource(filePath, "ns_fd_minth_tbl", fltMode ? FACE_FLT_NS_FDMINTH_TABLE_PATH : FACE_FBT_NS_FDMINTH_TABLE_PATH, nsColumnHeaderPath, nsRowHeaderPath),
    loadFaceBvDrTableSource(filePath, "fd_oeth_tbl", fltMode ? FACE_FLT_OETH_TABLE_PATH : FACE_FBT_OETH_TABLE_PATH, fdColumnHeaderPath, fdRowHeaderPath),
    loadFaceBvDrTableSource(filePath, "ns_fd_oeth_tbl", fltMode ? FACE_FLT_NS_OETH_TABLE_PATH : FACE_FBT_NS_OETH_TABLE_PATH, nsColumnHeaderPath, fltMode ? FACE_FLT_NS_BV_HEADER_PATH : FACE_FBT_NS_FD_ROW_HEADER_PATH),
    loadFaceProbSource(filePath),
    loadFaceFddrSource(filePath, fltMode),
    fltMode ? loadFaceAxisRows(filePath, FACE_FLT_FDSZ_TABLE_ROWS) : Promise.resolve({ rows: [], fields: [] }),
    loadFaceProbabilityAxis(filePath, "[0][4][1][3]"),
    loadFaceProbabilityAxis(filePath, "[0][4][1][5]"),
    fltMode ? loadFaceCwrBounds(filePath) : Promise.resolve(null),
  ]);
  return {
    cwrBounds,
    fdTh,
    nsFdTh,
    fdMinTh,
    nsFdMinTh,
    oeth,
    nsOeth,
    faceProb,
    fddrRa,
    fdszRa,
    faceStsSize,
    faceStsLoc,
    fields: [
      ...fdTh.fields,
      ...nsFdTh.fields,
      ...fdMinTh.fields,
      ...nsFdMinTh.fields,
      ...oeth.fields,
      ...nsOeth.fields,
      ...faceProb.fields,
      ...fddrRa.fields,
      ...fdszRa.fields,
      ...faceStsSize.fields,
      ...faceStsLoc.fields,
      ...(cwrBounds?.fields ?? []),
    ].sort(compareFieldEntries),
  };
}

async function loadFaceCwrBounds(filePath: string): Promise<FaceCwrBounds> {
  const [lowFields, highFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, FACE_CWR_LOW_BOUND_PATH),
    loadFieldEntriesAtPath(filePath, FACE_CWR_HIGH_BOUND_PATH),
  ]);
  // Scalar .19/.20 are not the similarly numbered BV/DR array paths [19]/[20].
  const low = lowFields.find((field) => field.path === FACE_CWR_LOW_BOUND_PATH);
  const high = highFields.find((field) => field.path === FACE_CWR_HIGH_BOUND_PATH);
  return {
    low: parseFiniteNumber(low?.value), high: parseFiniteNumber(high?.value),
    fields: [low, high].filter((field): field is FieldEntry => Boolean(field)),
  };
}

function previewFaceCwrBoundsFromDraft(source: FaceFbtSource, sourceText: string): FaceFbtSource {
  const bounds = source.cwrBounds;
  if (!bounds) return source;
  const value = (path: string, fallback: number) => parseFiniteNumber(sourceFieldToken(
    sourceText, bounds.fields.find((field) => field.path === path), source.fields,
  ) ?? String(fallback));
  return { ...source, cwrBounds: { ...bounds,
    low: value(FACE_CWR_LOW_BOUND_PATH, bounds.low), high: value(FACE_CWR_HIGH_BOUND_PATH, bounds.high),
  } };
}

function jumpToFaceCwrBoundSource(
  onSourceJump: ((label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void) | undefined,
  source: FaceFbtSource | null, path: string, sourceText: string,
) {
  if (!onSourceJump || !source) return;
  const field = source.cwrBounds?.fields.find((entry) => entry.path === path);
  if (!field || field.line <= 0) return;
  const value = sourceFieldToken(sourceText, field, source.fields) ?? field.value;
  onSourceJump(`Face_FLT.FaceLinkTarget.${path === FACE_CWR_LOW_BOUND_PATH ? "low" : "high"}`, {
    paths: [field.path], jump_to: "first", highlight: "ranges",
  }, sourceJumpDetails(source.fields, field, value));
}

async function loadFaceProbabilityAxis(filePath: string, path: string): Promise<FaceProbabilityAxis> {
  const [x0Fields, x1Fields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, `${path}.0`),
    loadFieldEntriesAtPath(filePath, `${path}.1`),
  ]);
  const x0 = firstNumericFieldEntry(x0Fields);
  const x1 = firstNumericFieldEntry(x1Fields);
  return { x0: parseFiniteNumber(x0?.value), x1: parseFiniteNumber(x1?.value), fields: [x0, x1].filter((field): field is FieldEntry => Boolean(field)) };
}

export async function loadFaceLinkTargetCalculator(filePath: string | null) {
  const [faceSource, linkSource, mainThreshold, mainMidCurve, hsWeight, hsBright, hsMiddle, hsDark, nsBounds, nsProbability, nsNorT, nsBT] = filePath
    ? await Promise.all([
        loadFaceFbtSource(filePath).catch(() => null),
        loadFaceFbtSource(filePath, true).catch(() => null),
        loadMainTargetThreshold(filePath).catch(() => null),
        loadMainTargetMidCurve(filePath).catch(() => null),
        loadHsWeightSource(filePath).catch(() => null),
        loadHsBrightAreaSource(filePath).catch(() => null),
        loadHsMiddleAreaSource(filePath).catch(() => null),
        loadHsDarkAreaSource(filePath).catch(() => null),
        loadNsLowBndBounds(filePath).catch(() => null),
        loadNsProbabilityCurveSource(filePath).catch(() => null),
        loadNsNorTSource(filePath).catch(() => null),
        loadNsBTSource(filePath).catch(() => null),
      ])
    : [null, null, null, null, null, null, null, null, null, null, null, null];
  return (tomlData: Record<string, string>, bvKey: string, useParameterFdszRaForExif = false) => {
    const value = (key: string) => parseFiniteNumber(readTomlValue(tomlData, key));
    const cwv = parseFiniteNumber(readFirstTomlValue(tomlData, FACE_CWV_KEYS));
    const bv = value(bvKey);
    const normalExif = calculateNormalTargetFormula(readNormalTargetFormulaSource(tomlData)).finalTarget;
    const bvRow = mainThreshold?.find((row) => row.label === "BV");
    const baseRow = mainThreshold?.find((row) => row.label === "Base");
    const expRow = mainThreshold?.find((row) => row.label === "Exp");
    const thresholdBv = Number.isFinite(bv) ? bv : parseFiniteNumber(firstNumericString(bvRow?.values));
    const base = interpolateTableValue(thresholdBv, bvRow?.values, baseRow?.values);
    const exp = interpolateTableValue(thresholdBv, bvRow?.values, expRow?.values);
    const maxThd = Number.isFinite(base) && Number.isFinite(exp) ? base * 2 ** (exp / 1000) : NaN;
    const mainThd = computeSegmentedThd(value("AE_TAG_DRV6_CORR_MIDRATIO"), base, exp, maxThd,
      buildSegmentedMidPoints(buildMidCurvePoints(mainMidCurve)), value("AE_TAG_MTV6_MAINT_MID_INTRATIO"));
    const mainY = value(MTWV_VALUE_KEY);
    const mainCwv = value(MAIN_TARGET_CWV_KEY);
    const mainTarget = Number.isFinite(mainCwv) && Number.isFinite(mainThd) && Number.isFinite(mainY) && mainY !== 0
      ? mainCwv * mainThd / mainY : NaN;
    const hsCwv = parseFiniteNumber(readTomlValue(tomlData, HS_TARGET_CWV_KEY) ?? readTomlValue(tomlData, MAIN_TARGET_CWV_KEY));
    const b2d = value("AE_TAG_DRV6_B2D");
    const mid = value("AE_TAG_DRV6_MIDRATIO");
    const wet = (tone: HsWeightToneId) => hsWeight
      ? interpolateHsWeightSource(hsWeight, hsWeightChannelIndex(tone), bv, b2d, mid) : NaN;
    const hsTerms = HS_TARGET_INPUTS.map((input) => {
      const source = input.id === "BT" ? hsBright : input.id === "MT" ? hsMiddle : hsDark;
      const axis = input.id === "BT" ? value(HS_BRIGHT_EVD_KEY)
        : input.id === "MT" ? value(HS_MIDDLE_CORR_B2M_KEY) : b2d;
      const thd = source ? interpolateHsAreaSource(source, bv, axis) : NaN;
      const y = value(input.yKey);
      const target = Number.isFinite(hsCwv) && Number.isFinite(thd) && Number.isFinite(y) && y !== 0
        ? hsCwv * thd / y : NaN;
      return { target, wet: wet(HS_TARGET_WEIGHT_TONE_BY_ID[input.id]) };
    });
    const nsCwv = hsCwv;
    const nsTerms = NS_TARGET_INPUTS.map((input) => {
      const computation = input.id === "NorT" ? calculateNsAreaComputation(nsNorT, bv, value(NS_EVD_KEY))
        : input.id === "BT" ? calculateNsAreaComputation(nsBT, bv, value(NS_EVD_KEY)) : null;
      return calculateNsTargetTerm(nsCwv, {
        id: input.id,
        thd: readFirstTomlValue(tomlData, input.thdKeys),
        y: readFirstTomlValue(tomlData, input.yKeys),
      }, nsBounds, computation).target;
    });
    const nsTarget = nsTerms.reduce((max, target) => Number.isFinite(target) ? Math.max(max, target) : max, -Infinity);
    const cdf = value(NS_STS_CDF_KEY);
    const bvProb = nsProbability ? interpolateNsProbabilityCurve(nsProbability.bv, bv) : NaN;
    const cdfProb = nsProbability ? interpolateNsProbabilityCurve(nsProbability.cdf, cdf) : NaN;
    const nsProb = Number.isFinite(bvProb) && Number.isFinite(cdfProb) ? bvProb * cdfProb / 1024 : NaN;
    const normalCalculated = calculateParameterNormalTargetFormula({
      mainTarget, mainWeight: wet("target"),
      hsTargets: hsTerms.map((term) => term.target), hsWeights: hsTerms.map((term) => term.wet),
      nsTarget, nsProb,
    }).finalTarget;
    const common = {
      bv,
      cwv,
      aeTarget: value(FACE_AE_TARGET_KEY),
      exifCwrLowBound: value(FACE_CWR_LOW_BOUND_KEY),
      exifCwrHighBound: value(FACE_CWR_HIGH_BOUND_KEY),
      nsProb: value(NS_PROB_KEY),
      exifNormalTarget: normalExif,
      parameterNormalTarget: normalCalculated,
    };
    const face = calculateFaceTargetMetrics(faceSource, {
      ...common,
      dr: value(FACE_FBT_DR_KEY),
      fdy: value(FACE_FBT_FDY_KEY),
      faceProb: parseFiniteNumber(readTomlValue(tomlData, "AE_TAG_FACE_PROB")),
      faceStsSize: value(FACE_STS_SIZE_KEY),
      faceStsLoc: value(FACE_STS_LOC_KEY),
      oeSys: value(FACE_FBT_OE_SYS_KEY),
      fddr: value(FACE_FBT_FDDR_KEY),
      fdsz: NaN,
      exifFdszRa: NaN,
      useParameterFdszRaForExif: false,
      exifThreshold: value(FACE_FBT_TARGET_KEY),
      fltMode: false,
    });
    const link = calculateFaceTargetMetrics(linkSource, {
      ...common,
      dr: value(FACE_FLT_DR_KEY),
      fdy: value(FACE_FLT_FDY_KEY),
      faceProb: NaN,
      faceStsSize: NaN,
      faceStsLoc: NaN,
      oeSys: value(FACE_FLT_OE_SYS_KEY),
      fddr: value(FACE_FLT_FDDR_KEY),
      fdsz: value(FACE_FLT_FDSZ_KEY),
      exifFdszRa: value(FACE_FLT_FDSZ_RA_KEY),
      useParameterFdszRaForExif,
      exifThreshold: value(FACE_FLT_TARGET_KEY),
      fltMode: true,
    });
    return {
      normal: { exif: normalExif, calculated: normalCalculated },
      backScene: { exif: face.exifBackSceneTarget, calculated: face.backSceneTarget },
      faceLink: { exif: link.exifBackSceneTarget, calculated: link.backSceneTarget },
    };
  };
}

async function loadFaceProbSource(filePath: string): Promise<FaceProbSource> {
  const fieldGroups = await Promise.all(
    FACE_PROB_TABLE_ROWS.map(({ path }) => loadFieldEntriesAtPath(filePath, path)),
  );
  const rows = FACE_PROB_TABLE_ROWS.map(({ label, path }, index) => {
    const fields = numericFieldEntries(fieldGroups[index] ?? []);
    return {
      label,
      path,
      values: fields.map((field) => field.value),
      fields,
    };
  });
  return {
    rows,
    fields: fieldGroups.flat().sort(compareFieldEntries),
  };
}

async function loadFaceAxisRows(
  filePath: string,
  definitions: readonly { label: string; path: string }[],
): Promise<FaceProbSource> {
  const rows = await Promise.all(definitions.map(async ({ label, path }) => {
    const fields = numericFieldEntries(await loadFieldEntriesAtPath(filePath, path));
    return { label, path, values: fields.map((field) => field.value), fields };
  }));
  return { rows, fields: rows.flatMap((row) => row.fields).sort(compareFieldEntries) };
}

async function loadFaceFddrSource(filePath: string, fltMode: boolean): Promise<FaceProbSource> {
  let rows: FaceProbTableRow[];
  if (fltMode) {
    const fields = numericFieldEntries(await loadFieldEntriesAtPath(filePath, "[0][4][2]"));
    const fieldByPath = new Map(fields.map((field) => [field.path, field]));
    rows = FACE_FLT_FDDR_TABLE_ROWS.map(({ label, path }, rowIndex) => {
      const startIndex = rowIndex === 0 ? 84 : 100;
      const rowFields = Array.from({ length: 16 }, (_, index) =>
        fieldByPath.get(`[0][4][2].${startIndex + index}`) ?? null,
      );
      return { label, path, values: rowFields.map((field) => field?.value ?? "-"), fields: rowFields };
    });
  } else {
    rows = await Promise.all(FACE_FDDR_TABLE_ROWS.map(async ({ label, path }) => {
        const fields = numericFieldEntries(await loadFieldEntriesAtPath(filePath, path));
        return { label, path, values: fields.map((field) => field.value), fields };
    }));
  }
  const fields = rows.flatMap((row) => row.fields).filter((field): field is FieldEntry => field !== null);
  return { rows, fields: fields.sort(compareFieldEntries) };
}

async function loadFaceBvDrTableSource(
  filePath: string,
  title: string,
  valuePath: string,
  columnHeaderPath: string,
  rowHeaderPath: string,
): Promise<FaceBvDrTableSource> {
  const [valueFields, columnHeaderFields, rowHeaderFields] = await Promise.all([
    loadFieldEntriesAtPath(filePath, valuePath),
    loadFieldEntriesAtPath(filePath, columnHeaderPath),
    loadFieldEntriesAtPath(filePath, rowHeaderPath),
  ]);
  const numericValueFields = numericFieldEntries(valueFields);
  const numericRowHeaderFields = numericFieldEntries(rowHeaderFields);
  const numericColumnHeaderFields = numericFieldEntries(columnHeaderFields);
  const inferredShape = inferHsAreaMatrixShape(numericValueFields, valuePath);
  const rowCount = Math.max(1, numericRowHeaderFields.length || inferredShape.rowCount || 1);
  const columnCount = Math.max(1, numericColumnHeaderFields.length || inferredShape.columnCount || 1);
  const rowAxis = buildHsAreaAxis(numericRowHeaderFields, rowCount);
  const columnAxis = buildHsAreaAxis(numericColumnHeaderFields, columnCount);
  const matrix = buildHsAreaMatrix(numericValueFields, rowCount, columnCount, valuePath);
  return {
    title,
    valuePath,
    columnHeaderPath,
    rowHeaderPath,
    rowHeaders: numericRowHeaderFields.length > 0
      ? rowAxis.values.map((value, index) => Number.isFinite(value) ? value : index)
      : Array.from({ length: rowCount }, (_, index) => index),
    rowHeaderFields: numericRowHeaderFields.length > 0
      ? rowAxis.fields
      : Array.from({ length: rowCount }, (): FieldEntry | null => null),
    columnHeaders: numericColumnHeaderFields.length > 0
      ? columnAxis.values.map((value, index) => Number.isFinite(value) ? value : index)
      : Array.from({ length: columnCount }, (_, index) => index),
    columnHeaderFields: numericColumnHeaderFields.length > 0
      ? columnAxis.fields
      : Array.from({ length: columnCount }, (): FieldEntry | null => null),
    values: matrix.values,
    valueFields: matrix.fields,
    fields: [...valueFields, ...columnHeaderFields, ...rowHeaderFields].sort(compareFieldEntries),
  };
}

function rebuildFaceFbtFields(source: FaceFbtSource): FieldEntry[] {
  return [
    ...source.fdTh.fields,
    ...source.nsFdTh.fields,
    ...source.fdMinTh.fields,
    ...source.nsFdMinTh.fields,
    ...source.oeth.fields,
    ...source.nsOeth.fields,
    ...source.faceProb.fields,
    ...source.fddrRa.fields,
    ...source.fdszRa.fields,
    ...source.faceStsSize.fields,
    ...source.faceStsLoc.fields,
  ].sort(compareFieldEntries);
}

function getFaceBvDrTargetField(source: FaceBvDrTableSource, target: FaceBvDrCellTarget): FieldEntry | null {
  if (target.kind === "rowHeader") return source.rowHeaderFields[target.rowIndex] ?? null;
  if (target.kind === "columnHeader") return source.columnHeaderFields[target.columnIndex] ?? null;
  return source.valueFields[target.rowIndex]?.[target.columnIndex] ?? null;
}

function previewFaceBvDrTableSourceTarget(
  source: FaceBvDrTableSource,
  target: FaceBvDrCellTarget,
  value: string,
): FaceBvDrTableSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  if (target.kind === "rowHeader") {
    return {
      ...source,
      rowHeaders: source.rowHeaders.map((item, index) => index === target.rowIndex ? numericValue : item),
    };
  }
  if (target.kind === "columnHeader") {
    return {
      ...source,
      columnHeaders: source.columnHeaders.map((item, index) => index === target.columnIndex ? numericValue : item),
    };
  }
  return {
    ...source,
    values: source.values.map((row, rowIndex) =>
      rowIndex === target.rowIndex
        ? row.map((item, columnIndex) => columnIndex === target.columnIndex ? numericValue : item)
        : row,
    ),
  };
}

function updateFaceBvDrTableSourceField(source: FaceBvDrTableSource, field: FieldEntry, value: string): FaceBvDrTableSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateValue = (candidate: number, candidateField: FieldEntry | null): number =>
    candidateField && sameFieldEntry(candidateField, field) && Number.isFinite(numericValue) ? numericValue : candidate;

  return {
    ...source,
    rowHeaders: source.rowHeaders.map((item, index) => updateValue(item, source.rowHeaderFields[index] ?? null)),
    rowHeaderFields: source.rowHeaderFields.map(updateField),
    columnHeaders: source.columnHeaders.map((item, index) => updateValue(item, source.columnHeaderFields[index] ?? null)),
    columnHeaderFields: source.columnHeaderFields.map(updateField),
    values: source.values.map((row, rowIndex) =>
      row.map((item, columnIndex) => updateValue(item, source.valueFields[rowIndex]?.[columnIndex] ?? null)),
    ),
    valueFields: source.valueFields.map((row) => row.map(updateField)),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function getFaceProbTargetField(source: FaceProbSource, target: FaceProbCellTarget): FieldEntry | null {
  return source.rows[target.rowIndex]?.fields[target.columnIndex] ?? null;
}

function previewFaceProbSourceTarget(
  source: FaceProbSource,
  target: FaceProbCellTarget,
  value: string,
): FaceProbSource {
  const row = source.rows[target.rowIndex];
  if (!row || target.columnIndex < 0 || target.columnIndex >= row.values.length) return source;
  return {
    ...source,
    rows: source.rows.map((currentRow, rowIndex) => {
      if (rowIndex !== target.rowIndex) return currentRow;
      const values = [...currentRow.values];
      values[target.columnIndex] = value;
      return { ...currentRow, values };
    }),
  };
}

function updateFaceProbSourceField(source: FaceProbSource, field: FieldEntry, value: string): FaceProbSource {
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  return {
    ...source,
    rows: source.rows.map((row) => ({
      ...row,
      values: row.values.map((item, index) => sameFieldEntry(row.fields[index] ?? null, field) ? value : item),
      fields: row.fields.map(updateField),
    })),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function previewFaceFbtSourceTarget(
  source: FaceFbtSource,
  tableKey: FaceFbtTableKey,
  target: FaceBvDrCellTarget,
  value: string,
): FaceFbtSource {
  const nextTable = previewFaceBvDrTableSourceTarget(source[tableKey], target, value);
  if (nextTable === source[tableKey]) return source;
  const nextSource = { ...source, [tableKey]: nextTable };
  return {
    ...nextSource,
    fields: rebuildFaceFbtFields(nextSource),
  };
}

function previewFaceFbtFaceProbSourceTarget(
  source: FaceFbtSource,
  sourceKey: "faceProb" | "fddrRa" | "fdszRa",
  target: FaceProbCellTarget,
  value: string,
): FaceFbtSource {
  const nextTable = previewFaceProbSourceTarget(source[sourceKey], target, value);
  if (nextTable === source[sourceKey]) return source;
  const nextSource = { ...source, [sourceKey]: nextTable };
  return {
    ...nextSource,
    fields: rebuildFaceFbtFields(nextSource),
  };
}

function updateFaceFbtFaceProbSourceField(
  source: FaceFbtSource,
  sourceKey: "faceProb" | "fddrRa" | "fdszRa",
  field: FieldEntry,
  value: string,
): FaceFbtSource {
  const nextTable = updateFaceProbSourceField(source[sourceKey], field, value);
  if (nextTable === source[sourceKey]) return source;
  const nextSource = { ...source, [sourceKey]: nextTable };
  return {
    ...nextSource,
    fields: rebuildFaceFbtFields(nextSource),
  };
}

function updateFaceFbtProbabilityAxisField(
  source: FaceFbtSource,
  axisKey: "faceStsSize" | "faceStsLoc",
  field: FieldEntry,
  value: string,
): FaceFbtSource {
  const axis = source[axisKey];
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  const firstField = axis.fields[0] ?? null;
  const secondField = axis.fields[1] ?? null;
  const nextAxis: FaceProbabilityAxis = {
    ...axis,
    x0: firstField && sameFieldEntry(firstField, field) ? numericValue : axis.x0,
    x1: secondField && sameFieldEntry(secondField, field) ? numericValue : axis.x1,
    fields: axis.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
  if (nextAxis.x0 === axis.x0 && nextAxis.x1 === axis.x1 && !axis.fields.some((item) => sameFieldEntry(item, field))) return source;
  const nextSource = { ...source, [axisKey]: nextAxis };
  return { ...nextSource, fields: rebuildFaceFbtFields(nextSource) };
}

function updateFaceFbtSourceField(
  source: FaceFbtSource,
  tableKey: FaceFbtTableKey,
  field: FieldEntry,
  value: string,
): FaceFbtSource {
  const nextTable = updateFaceBvDrTableSourceField(source[tableKey], field, value);
  if (nextTable === source[tableKey]) return source;
  const nextSource = { ...source, [tableKey]: nextTable };
  return {
    ...nextSource,
    fields: rebuildFaceFbtFields(nextSource),
  };
}

async function loadMainTargetMidCurve(
  filePath: string,
  paths: { x1: string; y1: string; x2: string; y2: string } = MID_CURVE_PATHS,
): Promise<MidCurveSource> {
  const [x1, y1, x2, y2] = await Promise.all(
    [paths.x1, paths.y1, paths.x2, paths.y2].map((path) => loadFieldValuesAtPath(filePath, path, [])),
  );
  return { x1, y1, x2, y2 };
}

async function loadMainTargetB2dCurve(
  filePath: string,
  paths: { x: string; y: string } = B2D_CURVE_PATHS,
): Promise<B2dCurveSource> {
  const [x, y] = await Promise.all(
    [paths.x, paths.y].map((path) => loadFieldValuesAtPath(filePath, path, [])),
  );
  return { x, y };
}

async function loadMainTargetB2dCorrCurve(
  filePath: string,
  paths: { value: string; x1: string; y1: string; x2: string; y2: string } = B2D_CORR_CURVE_PATHS,
): Promise<B2dCorrCurveSource> {
  const [value, x1, y1, x2, y2] = await Promise.all(
    [paths.value, paths.x1, paths.y1, paths.x2, paths.y2].map((path) => loadFieldValuesAtPath(filePath, path, [])),
  );
  return { value, x1, y1, x2, y2 };
}

async function loadFieldEntriesAtPath(filePath: string, path: string): Promise<FieldEntry[]> {
  let fields: FieldEntry[] = [];
  try {
    fields = await cppGetFieldsAtPath(filePath, path);
  } catch {
    fields = [];
  }
  return fields
    .filter((field) => isPathUnder(field.path, path))
    .sort((a, b) => a.index - b.index || a.path.localeCompare(b.path));
}

async function loadFieldValuesAtPath(filePath: string, path: string, fallback: string[]): Promise<string[]> {
  const fields = await loadFieldEntriesAtPath(filePath, path);
  return fields.length > 0 ? fields.map((field) => field.value) : fallback;
}

async function loadAblSections(filePath: string): Promise<ChartSection[]> {
  const sections: ChartSection[] = [];
  for (const segment of ABL_SOURCE_SEGMENTS) {
    const pathEntries = await Promise.all(
      segment.paths.map(async (path) => ({
        path,
        fields: await loadFieldEntriesAtPath(filePath, path),
      })),
    );
    const rows = pathEntries.flatMap(({ path, fields }) => {
      if (fields.length > 0) {
        return groupRows(dedupeFields(fields)).map((row) => ({
          ...row,
          id: `${segment.id}:${row.id}`,
        }));
      }
      return [{
        id: `${segment.id}:missing:${path}`,
        line: 0,
        label: path,
        path,
        values: ["-"],
      }];
    });
    sections.push({
      id: `ABL:${segment.id}`,
      title: segment.title,
      subtitle: segment.subtitle,
      rows,
    });
  }
  return sections;
}

function coerceTab(value: string | undefined): ChartTabId | null {
  return CHART_TABS.includes(value as ChartTabId) ? (value as ChartTabId) : null;
}

const FACE_TABLE_GROUP_BY_KEY: Record<FaceFbtTableKey, FaceMetricCardId> = {
  fdTh: "fdThGroup", nsFdTh: "fdThGroup",
  fdMinTh: "fdMinThGroup", nsFdMinTh: "fdMinThGroup",
  oeth: "oethGroup", nsOeth: "oethGroup",
};

function faceTableCellLabel(tab: "Face" | "Face_FLT", tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget): string {
  return `${tab}.${tableKey}.${target.kind}.${target.kind === "columnHeader" ? -1 : target.rowIndex}.${target.kind === "rowHeader" ? -1 : target.columnIndex}`;
}

function faceTableCellFromLabel(label: string | undefined | null): {
  tab: "Face" | "Face_FLT";
  tableKey: FaceFbtTableKey;
  target: FaceBvDrCellTarget;
} | null {
  const match = /^(Face|Face_FLT)\.(fdTh|nsFdTh|fdMinTh|nsFdMinTh|oeth|nsOeth)\.(value|rowHeader|columnHeader)\.(-?\d+)\.(-?\d+)$/.exec(label ?? "");
  if (!match) return null;
  const [, tab, tableKey, kind, rowText, columnText] = match;
  const rowIndex = Number(rowText);
  const columnIndex = Number(columnText);
  const target: FaceBvDrCellTarget = kind === "columnHeader"
    ? { kind, columnIndex }
    : kind === "rowHeader"
      ? { kind, rowIndex }
      : { kind: "value", rowIndex, columnIndex };
  return { tab: tab as "Face" | "Face_FLT", tableKey: tableKey as FaceFbtTableKey, target };
}

function faceTableCellDomId(label: string): string {
  return `chart-${label}`;
}

function sanitiseMainTMetricOrder(order: string[] | undefined): MainTMetricCardId[] {
  const known = new Set<MainTMetricCardId>(MAIN_T_METRIC_CARD_ORDER);
  const cleaned = (order ?? [])
    .filter((id): id is MainTMetricCardId => known.has(id as MainTMetricCardId));
  for (const id of MAIN_T_METRIC_CARD_ORDER) {
    if (!cleaned.includes(id)) cleaned.push(id);
  }
  return cleaned;
}

function sanitiseMainTMetricCollapsed(collapsed: string[] | undefined): MainTMetricCardId[] {
  const known = new Set<MainTMetricCardId>(MAIN_T_METRIC_CARD_ORDER);
  return (collapsed ?? [])
    .filter((id): id is MainTMetricCardId => known.has(id as MainTMetricCardId));
}

function sanitiseHsMetricOrder(order: string[] | undefined): HsMetricCardId[] {
  const known = new Set<HsMetricCardId>(HS_METRIC_CARD_ORDER);
  const hadHsY = (order ?? []).includes("hsY");
  const cleaned = (order ?? [])
    .filter((id): id is HsMetricCardId => known.has(id as HsMetricCardId));
  for (const id of HS_METRIC_CARD_ORDER) {
    if (id === "hsY") continue;
    if (!cleaned.includes(id)) cleaned.push(id);
  }
  const targetIndex = cleaned.indexOf("hsTarget");
  if (!hadHsY && targetIndex >= 0) {
    cleaned.splice(targetIndex + 1, 0, "hsY");
  }
  return cleaned;
}

function isHsAreaCardId(cardId: HsMetricCardId): boolean {
  return cardId === "hsBright" || cardId === "hsMiddle" || cardId === "hsDark";
}

function coerceHsAreaLayoutMode(value: string | undefined): HsAreaLayoutMode {
  return value === "horizontal" || value === "vertical" ? value : "auto";
}

function hsAreaLayoutColumnCount(mode: HsAreaLayoutMode, width: number): HsAreaLayoutColumns {
  if (mode === "vertical") return 1;
  if (width >= HS_AREA_THREE_COLUMN_MIN_WIDTH) return 3;
  if (width >= HS_AREA_TWO_COLUMN_MIN_WIDTH) return 2;
  return 1;
}

function hsAreaHeaderExtraRows(rowCount: number | undefined, maxRowCount: number): number {
  return Math.max(0, Math.max(1, maxRowCount) - Math.max(1, rowCount ?? 1));
}

function sanitiseHsMetricCollapsed(collapsed: string[] | undefined): HsMetricCardId[] {
  const known = new Set<HsMetricCardId>(HS_METRIC_CARD_ORDER);
  return (collapsed ?? [])
    .filter((id): id is HsMetricCardId => known.has(id as HsMetricCardId));
}

function sanitiseNsMetricOrder(order: string[] | undefined): NsMetricCardId[] {
  const known = new Set<NsMetricCardId>(NS_METRIC_CARD_ORDER);
  const cleaned = (order ?? [])
    .filter((id): id is NsMetricCardId => known.has(id as NsMetricCardId));
  for (const id of NS_METRIC_CARD_ORDER) {
    if (!cleaned.includes(id)) cleaned.push(id);
  }
  return cleaned;
}

function sanitiseNsMetricCollapsed(collapsed: string[] | undefined): NsMetricCardId[] {
  const known = new Set<NsMetricCardId>(NS_METRIC_CARD_ORDER);
  return (collapsed ?? [])
    .filter((id): id is NsMetricCardId => known.has(id as NsMetricCardId));
}

function sanitiseFaceMetricCollapsed(collapsed: string[] | undefined): FaceMetricCardId[] {
  const known = new Set<FaceMetricCardId>(FACE_METRIC_CARD_ORDER);
  return (collapsed ?? [])
    .filter((id): id is FaceMetricCardId => known.has(id as FaceMetricCardId));
}

function hsMetricCardDomId(cardId: HsMetricCardId): string {
  return `chart-hs-card-${cardId}`;
}

function nsMetricCardDomId(cardId: NsMetricCardId): string {
  return `chart-ns-card-${cardId}`;
}

function hsMetricCardIdForFocusLabel(label: string | undefined | null): HsMetricCardId | null {
  const normalized = label?.trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "hs.weight" || normalized.startsWith("hs.weight.")) return "hsWeight";
  if (normalized === "hs.dark area" || normalized.startsWith("hs.dark area.")) return "hsDark";
  if (normalized === "hs.middle area" || normalized.startsWith("hs.middle area.")) return "hsMiddle";
  if (normalized === "hs.bright area" || normalized.startsWith("hs.bright area.")) return "hsBright";
  return null;
}

function coerceHsTargetTermId(value: string): HsTargetTermId | null {
  return HS_TARGET_TERM_ORDER.includes(value as HsTargetTermId) ? (value as HsTargetTermId) : null;
}

function hsWeightChannelIndex(id: HsWeightToneId): number {
  return HS_WEIGHT_CHANNELS.findIndex((channel) => channel.id === id);
}

function mergeLiveHsValues<T extends string>(
  baseValues: Partial<Record<T, number>>,
  liveValues: Partial<Record<T, number>>,
): Partial<Record<T, number>> {
  return { ...baseValues, ...liveValues };
}

function sameHsValueMap<T extends string>(
  left: Partial<Record<T, number>>,
  right: Partial<Record<T, number>>,
): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const typedKey = key as T;
    if (!Object.is(left[typedKey], right[typedKey])) return false;
  }
  return true;
}

function hasFiniteNsLowBndBounds(bounds: NsLowBndBounds | null): bounds is NsLowBndBounds {
  return Boolean(bounds && Number.isFinite(bounds.low) && Number.isFinite(bounds.limit));
}

function clampNsLowBndTarget(value: number, bounds: NsLowBndBounds | null): number {
  if (!Number.isFinite(value) || !hasFiniteNsLowBndBounds(bounds)) return NaN;
  const min = Math.min(bounds.low, bounds.limit);
  const max = Math.max(bounds.low, bounds.limit);
  return clamp(value, min, max);
}

function calculateNsTargetTerm(
  cwv: number,
  input: { id: NsTargetTermId; thd: string | null; y: string | null },
  bounds: NsLowBndBounds | null,
  areaComputation: NsAreaComputation | null,
) {
  // DT's parameter THD is also its lower bound; EXIF THD/target are recorded
  // comparison values and cannot substitute for the edited AE.cpp parameter.
  const thd = input.id === "DT" ? bounds?.low ?? NaN : areaComputation?.finalThd ?? parseFiniteNumber(input.thd);
  const y = parseFiniteNumber(input.y);
  const rawTarget = Number.isFinite(cwv) && Number.isFinite(thd) && Number.isFinite(y) && y > 0
    ? cwv * thd / y : NaN;
  return { thd, y, rawTarget, target: input.id === "DT" ? clampNsLowBndTarget(rawTarget, bounds) : rawTarget };
}

function isFiniteNsProbabilityCurve(curve: NsProbabilityCurve): boolean {
  return Number.isFinite(curve.x0)
    && Number.isFinite(curve.x1)
    && Number.isFinite(curve.y0)
    && Number.isFinite(curve.y1)
    && curve.x0 !== curve.x1;
}

function nsProbabilityCurveEndpoints(curve: NsProbabilityCurve): {
  left: { x: number; y: number; label: "X0" | "X1"; yLabel: "Y0" | "Y1" };
  right: { x: number; y: number; label: "X0" | "X1"; yLabel: "Y0" | "Y1" };
} {
  const point0 = { x: curve.x0, y: curve.y0, label: "X0" as const, yLabel: "Y0" as const };
  const point1 = { x: curve.x1, y: curve.y1, label: "X1" as const, yLabel: "Y1" as const };
  return point0.x <= point1.x
    ? { left: point0, right: point1 }
    : { left: point1, right: point0 };
}

function interpolateNsProbabilityCurve(curve: NsProbabilityCurve, xValue: number): number {
  if (!Number.isFinite(xValue) || !isFiniteNsProbabilityCurve(curve)) return NaN;
  const { left, right } = nsProbabilityCurveEndpoints(curve);

  if (xValue <= left.x) return left.y;
  if (xValue >= right.x) return right.y;
  const ratio = (xValue - left.x) / (right.x - left.x);
  return left.y + ratio * (right.y - left.y);
}

function calculateNsAreaComputation(
  source: NsNorTSource | null,
  bv: number,
  nsEvd: number,
): NsAreaComputation {
  const interpolatedThd = source ? interpolateNumericCurve(bv, source.bvValues, source.thdValues) : NaN;
  const flatThd = source?.flatSettings.flatThd.value ?? NaN;
  const interpolatedProb = source && isFiniteNsProbabilityCurve(source.flatProb)
    ? interpolateNsProbabilityCurve(source.flatProb, nsEvd)
    : NaN;
  const probabilityRatio = normaliseNsProbability(interpolatedProb);
  const flatMixedThd = Number.isFinite(interpolatedThd) && Number.isFinite(flatThd) && Number.isFinite(probabilityRatio)
    ? interpolatedThd - (interpolatedThd - flatThd) * probabilityRatio
    : NaN;
  const interpolatedSkyProb = source?.skyProb ? interpolateNsProbabilityCurve(source.skyProb, bv) : NaN;
  const finalThd = source?.skyProb
    ? Number.isFinite(flatMixedThd) && Number.isFinite(interpolatedSkyProb)
      ? flatMixedThd - (flatMixedThd - flatThd) * normaliseNsProbability(interpolatedSkyProb)
      : NaN
    : flatMixedThd;
  return { interpolatedThd, flatThd, interpolatedProb, flatMixedThd, interpolatedSkyProb, finalThd };
}

function cssPixelValue(value: string | null | undefined): number {
  const parsed = Number.parseFloat(value ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function coerceMidChartMode(value: string | undefined): MidChartMode {
  return value === "corr_mid" || value === "b2d_ori" || value === "b2d_corr" ? value : "thd";
}

function coerceMidChartSource(value: string | undefined): MidChartSource {
  return value === "mid_value" || value === "corr_dr_midratio" || value === "dr_midratio_ori" || value === "b2d"
    ? value
    : "mid";
}

function coerceMidReadoutMode(value: string | undefined): "value" | "percent" {
  return value === "percent" ? "percent" : "value";
}

function dedupeFields(fields: FieldEntry[]): FieldEntry[] {
  const seen = new Set<string>();
  const out: FieldEntry[] = [];
  for (const field of fields) {
    const key = `${field.path}|${field.line}|${field.index}|${field.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(field);
  }
  return out.sort((a, b) => a.line - b.line || a.index - b.index || a.path.localeCompare(b.path));
}

function buildSections(
  tab: ChartTabId,
  ranges: Array<[number, number]>,
  fields: FieldEntry[],
  excludePathPrefixes: string[] = [],
): ChartSection[] {
  const visibleFields = fields.filter((field) =>
    !excludePathPrefixes.some((prefix) => isPathUnder(field.path, prefix)),
  );
  if (visibleFields.length === 0) return [];
  if (tab === "MainT") {
    const mainTSections = buildGroupedMainTSections(visibleFields);
    if (mainTSections.length > 0) return mainTSections;
  }

  const sections: ChartSection[] = [];
  for (const [rangeIdx, [start, end]] of ranges.entries()) {
    const inRange = visibleFields.filter((field) => field.line >= start && field.line <= end);
    if (inRange.length === 0) continue;
    const rows = groupRows(inRange);
    sections.push({
      id: `${tab}:${start}-${end}:${rangeIdx}`,
      title: ranges.length === 1
        ? `${tab} 源码段`
        : `${tab} 源码段 ${rangeIdx + 1}`,
      subtitle: `L${start}-L${end}`,
      rows,
    });
  }
  return sections;
}

function buildGroupedMainTSections(fields: FieldEntry[]): ChartSection[] {
  const sections: ChartSection[] = [];
  const consumed = new Set<FieldEntry>();

  for (const group of MAIN_T_SOURCE_GROUPS) {
    const groupFields = fields.filter((field) =>
      group.paths.some((prefix) => isPathUnder(field.path, prefix)),
    );
    if (groupFields.length === 0) continue;
    groupFields.forEach((field) => consumed.add(field));
    const lineRange = fieldLineRange(groupFields);
    sections.push({
      id: `MainT:${group.id}`,
      title: `${group.title}源码段`,
      subtitle: lineRange,
      rows: groupRows(groupFields),
    });
  }

  const otherFields = fields.filter((field) => !consumed.has(field));
  if (otherFields.length > 0) {
    sections.push({
      id: "MainT:other",
      title: "MainT 其他源码段",
      subtitle: fieldLineRange(otherFields),
      rows: groupRows(otherFields),
    });
  }
  return sections;
}

function fieldLineRange(fields: FieldEntry[]): string {
  const lines = fields.map((field) => field.line).filter((line) => line > 0);
  if (lines.length === 0) return "";
  const minLine = Math.min(...lines);
  const maxLine = Math.max(...lines);
  return minLine === maxLine ? `L${minLine}` : `L${minLine}-L${maxLine}`;
}

function SortableMetricCard({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  return (
    <div
      ref={setNodeRef}
      style={{
        ...metricCardDragWrapStyle(!disabled, isDragging),
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...(!disabled ? { ...attributes, ...listeners } : {})}
    >
      {children}
    </div>
  );
}

function useChartTableHeatmapMode(heatmapKey: string, defaultShowHitCounts = false) {
  const mode = useIsp6sVisualStore((state) => state.visual.chart_face_heatmap_modes?.[heatmapKey]);
  const showHeatmap = mode?.enabled ?? false;
  const showHitCounts = mode?.show_hit_counts ?? defaultShowHitCounts;
  const showScatter = mode?.show_scatter ?? false;
  const updateHeatmapMode = useCallback((enabled: boolean, show_hit_counts: boolean) => {
    const { visual, patch } = useIsp6sVisualStore.getState();
    patch({
      chart_face_heatmap_modes: {
        ...visual.chart_face_heatmap_modes,
        [heatmapKey]: { ...visual.chart_face_heatmap_modes?.[heatmapKey], enabled, show_hit_counts },
      },
    });
  }, [heatmapKey]);
  const updateScatterMode = useCallback((show_scatter: boolean) => {
    const { visual, patch } = useIsp6sVisualStore.getState();
    patch({ chart_face_heatmap_modes: {
      ...visual.chart_face_heatmap_modes,
      [heatmapKey]: {
        enabled: visual.chart_face_heatmap_modes?.[heatmapKey]?.enabled ?? false,
        show_hit_counts: visual.chart_face_heatmap_modes?.[heatmapKey]?.show_hit_counts ?? defaultShowHitCounts,
        show_scatter,
      },
    } });
  }, [defaultShowHitCounts, heatmapKey]);
  return { showHeatmap, showHitCounts, showScatter, updateHeatmapMode, updateScatterMode };
}

function MainTargetThresholdCard({
  filePath,
  rows,
  imageBvValue,
  imageMidratioValue,
  corrDrMidratioValue,
  midratioOriValue,
  midratioValue,
  b2dValue,
  midCurve,
  b2dCurve,
  b2dCorrCurve,
  sourceSpec,
  focusTarget,
  sourceDraftText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
  bvHeatmapPoints,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  onMainThdValueChange,
  initialExpanded,
  onExpandedChange,
  initialMidChartMode,
  initialMidChartSource,
  initialMidReadoutMode,
  onMidChartStateChange,
}: {
  filePath: string;
  rows: MainTargetThresholdRow[];
  imageBvValue: string | null;
  imageMidratioValue: string | null;
  corrDrMidratioValue: string | null;
  midratioOriValue: string | null;
  midratioValue: string | null;
  b2dValue: string | null;
  midCurve: MidCurveSource | null;
  b2dCurve: B2dCurveSource | null;
  b2dCorrCurve: B2dCorrCurveSource | null;
  sourceSpec: CardSourceSpec;
  focusTarget?: ChartFocusTarget | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  bvHeatmapPoints: BvHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  onMainThdValueChange?: (value: number) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  initialMidChartMode?: MidChartMode;
  initialMidChartSource?: MidChartSource;
  initialMidReadoutMode?: "value" | "percent";
  onMidChartStateChange?: (state: {
    mode: MidChartMode;
    source: MidChartSource;
    readoutMode: "value" | "percent";
  }) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableRows, setEditableRows] = useState(rows);
  const [editableMidCurve, setEditableMidCurve] = useState<MidCurveSource | null>(midCurve);
  const [editableB2dCurve, setEditableB2dCurve] = useState<B2dCurveSource | null>(b2dCurve);
  const [editableB2dCorrCurve, setEditableB2dCorrCurve] = useState<B2dCorrCurveSource | null>(b2dCorrCurve);
  const [bindingPanel, setBindingPanel] = useState<BindingPanelKind | null>(null);
  const {
    showHeatmap: showBvHeatmap,
    showHitCounts: showBvHitCounts,
    updateHeatmapMode: updateBvHeatmapMode,
  } = useChartTableHeatmapMode(MAIN_T_BV_HEATMAP_KEY);
  const [bvBindingPaths, setBvBindingPaths] = useState<Record<MainTargetThresholdRow["label"], string>>({
    BV: MAIN_TARGET_THRESHOLD_PATHS[0],
    Base: MAIN_TARGET_THRESHOLD_PATHS[1],
    Exp: MAIN_TARGET_THRESHOLD_PATHS[2],
  });
  const [midBindingPaths, setMidBindingPaths] = useState({
    midX1: MID_CURVE_PATHS.x1,
    midY1: MID_CURVE_PATHS.y1,
    midX2: MID_CURVE_PATHS.x2,
    midY2: MID_CURVE_PATHS.y2,
    b2dX: B2D_CURVE_PATHS.x,
    b2dY: B2D_CURVE_PATHS.y,
    corrValue: B2D_CORR_CURVE_PATHS.value,
    corrX1: B2D_CORR_CURVE_PATHS.x1,
    corrY1: B2D_CORR_CURVE_PATHS.y1,
    corrX2: B2D_CORR_CURVE_PATHS.x2,
    corrY2: B2D_CORR_CURVE_PATHS.y2,
  } as Record<"midX1" | "midY1" | "midX2" | "midY2" | "b2dX" | "b2dY" | "corrValue" | "corrX1" | "corrY1" | "corrX2" | "corrY2", string>);
  const [bindingLoading, setBindingLoading] = useState(false);
  const [bindingMessage, setBindingMessage] = useState<string | null>(null);
  const bvSectionRef = useRef<HTMLElement | null>(null);
  const midSectionRef = useRef<HTMLElement | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  const bv = editableRows.find((row) => row.label === "BV");
  const base = editableRows.find((row) => row.label === "Base");
  const exp = editableRows.find((row) => row.label === "Exp");
  const orderedRows = [bv, base, exp].filter((row): row is MainTargetThresholdRow => Boolean(row));
  const defaultBv = firstNumericString(bv?.values);
  const initialBv = imageBvValue ?? defaultBv ?? "";
  const [bvInput, setBvInput] = useState(initialBv);
  const [midReadoutMode, setMidReadoutMode] = useState<"value" | "percent">(initialMidReadoutMode ?? "value");
  const [midChartMode, setMidChartMode] = useState<MidChartMode>(initialMidChartMode ?? "thd");
  const [midChartSource, setMidChartSource] = useState<MidChartSource>(initialMidChartSource ?? "mid");
  const [midChartResetKey, setMidChartResetKey] = useState(0);

  useEffect(() => {
    setEditableRows(rows);
  }, [rows]);

  useEffect(() => {
    setEditableMidCurve(midCurve);
  }, [midCurve]);

  useEffect(() => {
    setEditableB2dCurve(b2dCurve);
  }, [b2dCurve]);

  useEffect(() => {
    setEditableB2dCorrCurve(b2dCorrCurve);
  }, [b2dCorrCurve]);

  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);

  useEffect(() => {
    onMidChartStateChange?.({
      mode: midChartMode,
      source: midChartSource,
      readoutMode: midReadoutMode,
    });
  }, [midChartMode, midChartSource, midReadoutMode, onMidChartStateChange]);

  useEffect(() => {
    setBvInput(initialBv);
  }, [initialBv]);

  useEffect(() => {
    if (!focusTarget?.label.startsWith("Main_Target_Threshold")) return;
    if (!expanded) {
      setExpanded(true);
      onExpandedChange?.(true);
      return;
    }
    const target = focusTarget.label.endsWith(".mid")
      ? midSectionRef.current
      : focusTarget.label.endsWith(".bv")
        ? bvSectionRef.current
        : null;
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [expanded, focusTarget]);

  const bvNumber = parseFiniteNumber(bvInput);
  const baseValue = interpolateTableValue(bvNumber, bv?.values, base?.values);
  const expValue = interpolateTableValue(bvNumber, bv?.values, exp?.values);
  const interpolationColumns = interpolationColumnIndexes(bvNumber, bv?.values);
  const bvAxis = useMemo(() => bv?.values.map(parseFiniteNumber) ?? [], [bv]);
  const bvHeatmapHitPaths = useMemo(() => {
    const paths = bvAxis.map(() => new Set<string>());
    if (!showBvHeatmap) return paths.map(() => [] as string[]);
    for (const point of bvHeatmapPoints) {
      for (const hit of boundsForTableAxis(point.bv, bvAxis).points) paths[hit.index].add(point.path);
    }
    return paths.map((hits) => [...hits]);
  }, [bvAxis, bvHeatmapPoints, showBvHeatmap]);
  const bvHeatmapCounts = bvHeatmapHitPaths.map((paths) => paths.length);
  const maxBvHeatmapCount = Math.max(0, ...bvHeatmapCounts);
  const bvTableDirty = Boolean(sourceDraftText && sourceSavedText && orderedRows.some((row) =>
    row.fields.some((field) => {
      const draft = sourceFieldNumber(sourceDraftText, field, row.fields);
      const saved = sourceFieldNumber(sourceSavedText, field, row.fields);
      return Number.isFinite(saved) && Number.isFinite(draft) && draft !== saved;
    }),
  ));
  const thdMaxValue = Number.isFinite(baseValue) && Number.isFinite(expValue)
    ? baseValue * 2 ** (expValue / 1000)
    : NaN;
  const midCurvePoints = useMemo(() => buildMidCurvePoints(editableMidCurve), [editableMidCurve]);
  const segmentedMidPoints = useMemo(() => buildSegmentedMidPoints(midCurvePoints), [midCurvePoints]);
  const midValue = parseFiniteNumber(imageMidratioValue);
  const corrDrMidratio = parseFiniteNumber(corrDrMidratioValue);
  const midratioOri = parseFiniteNumber(midratioOriValue);
  const midratio = parseFiniteNumber(midratioValue);
  const b2d = parseFiniteNumber(b2dValue);
  const midFunctionValue = midValueAtCorr(corrDrMidratio, segmentedMidPoints, midValue);
  const effectiveMidValue = Number.isFinite(midFunctionValue) ? midFunctionValue : midValue;
  const targetValue = computeSegmentedThd(corrDrMidratio, baseValue, expValue, thdMaxValue, segmentedMidPoints, midValue);
  const mainThdValueText = formatThresholdNumber(targetValue);
  const mainThdLowerText = formatThresholdNumber(baseValue);
  const mainThdUpperText = formatThresholdNumber(thdMaxValue);
  const mainThdLowerActive = mainThdLowerText !== "-" && mainThdLowerText === mainThdValueText;
  const mainThdUpperActive = mainThdUpperText !== "-" && mainThdUpperText === mainThdValueText;
  const mainThdFormulaPrefix = `Main THD = Base(bv:${formatComputedNumber(bvNumber)}) * 2^(Exp(bv:${formatComputedNumber(bvNumber)})/1000 * Mid(corr_dr_midratio:${formatComputedNumber(corrDrMidratio)})/1024) = ${formatThresholdNumber(baseValue)} * 2^(${formatExponentCoefficient(expValue)} * ${formatMidRatioFactor(effectiveMidValue)}) = [`;
  useEffect(() => {
    onMainThdValueChange?.(targetValue);
  }, [onMainThdValueChange, targetValue]);
  const b2dCurvePoints = useMemo(() => buildB2dCurvePoints(editableB2dCurve), [editableB2dCurve]);
  const b2dCorrCurvePoints = useMemo(() => buildB2dCorrCurvePoints(editableB2dCorrCurve), [editableB2dCorrCurve]);
  const b2dCorrValue = parseFiniteNumber(firstNumericString(editableB2dCorrCurve?.value));
  const b2dOriFactor = computeRatioFromKeyPoints(b2d, b2dCurvePoints);
  const computedDrMidratioOri = Number.isFinite(midratio) && Number.isFinite(b2dOriFactor)
    ? (midratio * b2dOriFactor) / 1024
    : midratioOri;
  const restoreBvTitle = imageBvValue
    ? `恢复图片 BV 值：${imageBvValue}`
    : defaultBv
      ? `恢复默认 BV 值：${defaultBv}`
      : "无可恢复 BV 值";

  const updateThresholdCell = (rowLabel: MainTargetThresholdRow["label"], cellIndex: number, nextValue: string): boolean => {
    const currentRow = editableRows.find((row) => row.label === rowLabel);
    if (!currentRow) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const nextText = replaceThresholdCellInSourceText(sourceDraftTextRef.current, currentRow, cellIndex, trimmed);
    if (nextText === null) return false;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableRows((current) => updateThresholdRowsCell(current, rowLabel, cellIndex, trimmed));
    return true;
  };

  const bvBindingEntries: BindingEntry[] = orderedRows.map((row) => ({
    id: row.label,
    label: row.label,
    path: bvBindingPaths[row.label] ?? row.path,
    values: row.values,
  }));
  const midBindingEntries: BindingEntry[] = [
    { id: "midX1", label: "F(corr) P1 x", path: midBindingPaths.midX1, values: editableMidCurve?.x1 ?? [] },
    { id: "midY1", label: "F(corr) P1 y", path: midBindingPaths.midY1, values: editableMidCurve?.y1 ?? [] },
    { id: "midX2", label: "F(corr) P2 x", path: midBindingPaths.midX2, values: editableMidCurve?.x2 ?? [] },
    { id: "midY2", label: "F(corr) P2 y", path: midBindingPaths.midY2, values: editableMidCurve?.y2 ?? [] },
    { id: "b2dX", label: "F(B2D)_ori x", path: midBindingPaths.b2dX, values: editableB2dCurve?.x ?? [] },
    { id: "b2dY", label: "F(B2D)_ori y", path: midBindingPaths.b2dY, values: editableB2dCurve?.y ?? [] },
    { id: "corrValue", label: "corr value", path: midBindingPaths.corrValue, values: editableB2dCorrCurve?.value ?? [] },
    { id: "corrX1", label: "F(B2D)_corr P1 x", path: midBindingPaths.corrX1, values: editableB2dCorrCurve?.x1 ?? [] },
    { id: "corrY1", label: "F(B2D)_corr P1 y", path: midBindingPaths.corrY1, values: editableB2dCorrCurve?.y1 ?? [] },
    { id: "corrX2", label: "F(B2D)_corr P2 x", path: midBindingPaths.corrX2, values: editableB2dCorrCurve?.x2 ?? [] },
    { id: "corrY2", label: "F(B2D)_corr P2 y", path: midBindingPaths.corrY2, values: editableB2dCorrCurve?.y2 ?? [] },
  ];

  const applyBvBindings = async (entries: BindingEntry[]) => {
    setBindingLoading(true);
    setBindingMessage(null);
    try {
      const nextPaths = {
        BV: entries.find((entry) => entry.id === "BV")?.path.trim() || MAIN_TARGET_THRESHOLD_PATHS[0],
        Base: entries.find((entry) => entry.id === "Base")?.path.trim() || MAIN_TARGET_THRESHOLD_PATHS[1],
        Exp: entries.find((entry) => entry.id === "Exp")?.path.trim() || MAIN_TARGET_THRESHOLD_PATHS[2],
      };
      const nextRows = await loadMainTargetThreshold(filePath, [
        { label: "BV", path: nextPaths.BV },
        { label: "Base", path: nextPaths.Base },
        { label: "Exp", path: nextPaths.Exp },
      ]);
      setBvBindingPaths(nextPaths);
      setEditableRows(nextRows);
      setBindingMessage("已应用 bv 控制绑定");
    } catch (err) {
      setBindingMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBindingLoading(false);
    }
  };

  const applyMidBindings = async (entries: BindingEntry[]) => {
    setBindingLoading(true);
    setBindingMessage(null);
    try {
      const nextPaths = {
        midX1: entries.find((entry) => entry.id === "midX1")?.path.trim() || MID_CURVE_PATHS.x1,
        midY1: entries.find((entry) => entry.id === "midY1")?.path.trim() || MID_CURVE_PATHS.y1,
        midX2: entries.find((entry) => entry.id === "midX2")?.path.trim() || MID_CURVE_PATHS.x2,
        midY2: entries.find((entry) => entry.id === "midY2")?.path.trim() || MID_CURVE_PATHS.y2,
        b2dX: entries.find((entry) => entry.id === "b2dX")?.path.trim() || B2D_CURVE_PATHS.x,
        b2dY: entries.find((entry) => entry.id === "b2dY")?.path.trim() || B2D_CURVE_PATHS.y,
        corrValue: entries.find((entry) => entry.id === "corrValue")?.path.trim() || B2D_CORR_CURVE_PATHS.value,
        corrX1: entries.find((entry) => entry.id === "corrX1")?.path.trim() || B2D_CORR_CURVE_PATHS.x1,
        corrY1: entries.find((entry) => entry.id === "corrY1")?.path.trim() || B2D_CORR_CURVE_PATHS.y1,
        corrX2: entries.find((entry) => entry.id === "corrX2")?.path.trim() || B2D_CORR_CURVE_PATHS.x2,
        corrY2: entries.find((entry) => entry.id === "corrY2")?.path.trim() || B2D_CORR_CURVE_PATHS.y2,
      };
      const [nextMidCurve, nextB2dCurve, nextB2dCorrCurve] = await Promise.all([
        loadMainTargetMidCurve(filePath, {
          x1: nextPaths.midX1,
          y1: nextPaths.midY1,
          x2: nextPaths.midX2,
          y2: nextPaths.midY2,
        }),
        loadMainTargetB2dCurve(filePath, {
          x: nextPaths.b2dX,
          y: nextPaths.b2dY,
        }),
        loadMainTargetB2dCorrCurve(filePath, {
          value: nextPaths.corrValue,
          x1: nextPaths.corrX1,
          y1: nextPaths.corrY1,
          x2: nextPaths.corrX2,
          y2: nextPaths.corrY2,
        }),
      ]);
      setMidBindingPaths(nextPaths);
      setEditableMidCurve(nextMidCurve);
      setEditableB2dCurve(nextB2dCurve);
      setEditableB2dCorrCurve(nextB2dCorrCurve);
      setBindingMessage("已应用 mid 控制绑定");
    } catch (err) {
      setBindingMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBindingLoading(false);
    }
  };

  const resetBvBindings = () => {
    void applyBvBindings([
      { id: "BV", label: "BV", path: MAIN_TARGET_THRESHOLD_PATHS[0], values: [] },
      { id: "Base", label: "Base", path: MAIN_TARGET_THRESHOLD_PATHS[1], values: [] },
      { id: "Exp", label: "Exp", path: MAIN_TARGET_THRESHOLD_PATHS[2], values: [] },
    ]);
  };

  const resetMidBindings = () => {
    void applyMidBindings([
      { id: "midX1", label: "Mid x1", path: MID_CURVE_PATHS.x1, values: [] },
      { id: "midY1", label: "Mid y1", path: MID_CURVE_PATHS.y1, values: [] },
      { id: "midX2", label: "Mid x2", path: MID_CURVE_PATHS.x2, values: [] },
      { id: "midY2", label: "Mid y2", path: MID_CURVE_PATHS.y2, values: [] },
      { id: "b2dX", label: "B2D x", path: B2D_CURVE_PATHS.x, values: [] },
      { id: "b2dY", label: "F(B2D)", path: B2D_CURVE_PATHS.y, values: [] },
      { id: "corrValue", label: "corr value", path: B2D_CORR_CURVE_PATHS.value, values: [] },
      { id: "corrX1", label: "F(B2D)_corr P1 x", path: B2D_CORR_CURVE_PATHS.x1, values: [] },
      { id: "corrY1", label: "F(B2D)_corr P1 y", path: B2D_CORR_CURVE_PATHS.y1, values: [] },
      { id: "corrX2", label: "F(B2D)_corr P2 x", path: B2D_CORR_CURVE_PATHS.x2, values: [] },
      { id: "corrY2", label: "F(B2D)_corr P2 y", path: B2D_CORR_CURVE_PATHS.y2, values: [] },
    ]);
  };

  return (
    <section style={thresholdCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>Main Target Threshold</div>
        <button
          type="button"
          title={expanded ? "Collapse Main Target Threshold" : "Expand Main Target Threshold"}
          aria-label={expanded ? "Collapse Main Target Threshold" : "Expand Main Target Threshold"}
          onClick={() => setExpanded((current) => {
            const next = !current;
            onExpandedChange?.(next);
            return next;
          })}
          style={sourceButtonStyle(true)}
        >
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
      <div style={thresholdFormulaStyle}>
        <span>
          {mainThdFormulaPrefix}
          <span style={mainThdLowerActive ? thresholdInlineResultStyle : undefined}>{mainThdLowerText}</span>
          {"~"}
          <span style={mainThdUpperActive ? thresholdInlineResultStyle : undefined}>{mainThdUpperText}</span>
          {"] ="}
        </span>
        <strong style={thresholdResultStyle}>{mainThdValueText}</strong>
      </div>
      {expanded && <div style={thresholdDualControlStyle}>
        <section ref={bvSectionRef} style={thresholdGroupStyle}>
          <div style={thresholdGroupTitleStyle}>
            <span>bv控制</span>
            <div style={thresholdGroupActionsStyle}>
              <button
                type="button"
                title="跳转到 bv 对应源码"
                aria-label="跳转到 bv 对应源码"
                disabled={!onSourceJump}
                onClick={() => onSourceJump?.("Main_Target_Threshold.bv", sourceSpec)}
                style={groupSourceButtonStyle(Boolean(onSourceJump))}
              >
                <Code24Regular className="h-4 w-4" />
              </button>
              <BindingIconButton
                title="参数绑定：bv 控制"
                onClick={() => {
                  setBindingPanel("bv");
                  setBindingMessage(null);
                }}
              />
            </div>
          </div>
          <div style={bvControlRowStyle}>
            <div style={bvInputWrapStyle}>
              <ThresholdValueControl
                label="bv"
                value={bvInput}
                valueTitle="支持滚轮加减数值"
                labelButtonTitle={restoreBvTitle}
                onLabelClick={initialBv ? () => setBvInput(initialBv) : undefined}
                editable
                onChange={setBvInput}
                onWheelStep={(delta) => {
                  setBvInput((current) => formatInputNumber((parseFiniteNumber(current) || 0) + delta));
                }}
                showSteppers
              />
            </div>
            <div style={bvComputedStackStyle}>
              <ThresholdCompactReadout label="base" value={formatThresholdNumber(baseValue)} />
              <ThresholdCompactReadout label="exp" value={formatThresholdNumber(expValue)} />
            </div>
            <div style={bvThdMaxWrapStyle}>
              <ThresholdCompactReadout label="THD_MAX" value={formatThresholdNumber(thdMaxValue)} fillHeight />
            </div>
          </div>
          <div style={thresholdTableWrapStyle}>
            <div style={{ ...thresholdTableSurfaceStyle, flexDirection: "column", alignItems: "stretch", gap: 8 }}>
              <div style={faceBvDrCardHeaderStyle}>
                <strong style={faceBvDrTitleStyle}>base_exp_tbl</strong>
                <div style={thresholdGroupActionsStyle}>
                  <FaceTableSaveButton dirty={bvTableDirty} onSave={onSaveSourceDraft} />
                  <button
                    type="button"
                    style={{ ...groupSourceButtonStyle(Boolean(bv)), background: showBvHeatmap ? "var(--colorBrandBackground2)" : undefined }}
                    title={showBvHeatmap
                      ? `左键关闭热力图，右键切换${showBvHitCounts ? "参数值" : "命中数"}`
                      : "显示图片 BV 笛卡尔热力图"}
                    aria-label={showBvHeatmap ? "关闭 base_exp_tbl 笛卡尔热力图" : "显示 base_exp_tbl 笛卡尔热力图"}
                    aria-pressed={showBvHeatmap}
                    disabled={!bv}
                    onClick={() => {
                      if (!showBvHeatmap) onHeatmapRequest();
                      updateBvHeatmapMode(!showBvHeatmap, showBvHitCounts);
                    }}
                    onContextMenu={(event) => {
                      if (!showBvHeatmap) return;
                      event.preventDefault();
                      updateBvHeatmapMode(true, !showBvHitCounts);
                    }}
                  >
                    <DataHistogram24Regular className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <table style={thresholdTableStyle}>
                <tbody>
                  {orderedRows.map((row) => (
                    <tr key={row.label}>
                      <th
                        style={thresholdLabelCellStyle(row.label)}
                      >
                        {row.label}
                      </th>
                      {row.values.map((value, idx) => (
                        <ThresholdEditableCell
                          key={`${row.label}:${idx}`}
                          label={row.label}
                          value={value}
                          highlighted={interpolationColumns.has(idx)}
                          editable={Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined && row.fields[idx])}
                          heatmapCount={showBvHeatmap ? bvHeatmapCounts[idx] : undefined}
                          showHitCounts={showBvHeatmap && showBvHitCounts && row.label !== "BV"}
                          onSelectHeatmapImages={onSelectHeatmapImages
                            ? () => onSelectHeatmapImages(bvHeatmapHitPaths[idx] ?? []) : undefined}
                          maxHeatmapCount={maxBvHeatmapCount}
                          heatmapLoading={heatmapLoading}
                          heatmapFailed={heatmapFailed}
                          onCommit={(nextValue) => updateThresholdCell(row.label, idx, nextValue)}
                          onSourceJump={row.fields[idx] && onSourceJump ? (currentValue) => {
                            const field = row.fields[idx];
                            const fieldsOnLine = row.fields.filter((item) => item.line === field.line)
                              .sort((left, right) => left.index - right.index || left.path.localeCompare(right.path));
                            const ordinal = fieldsOnLine.findIndex((item) => sameFieldEntry(item, field));
                            onSourceJump(`Main_Target_Threshold.${row.label}.${idx}`, {
                              paths: [field.path], jump_to: "first", highlight: "ranges",
                            }, { selection: { line: field.line, value: currentValue, ordinal } });
                          } : undefined}
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section ref={midSectionRef} style={thresholdGroupStyle}>
          <div style={thresholdGroupTitleStyle}>
            <span>mid控制</span>
            <div style={thresholdGroupActionsStyle}>
              <button
                type="button"
                title="跳转到 mid 对应源码"
                aria-label="跳转到 mid 对应源码"
                disabled={!onSourceJump}
                onClick={() => onSourceJump?.("Main_Target_Threshold.mid", MID_CONTROL_SOURCE_SPEC)}
                style={groupSourceButtonStyle(Boolean(onSourceJump))}
              >
                <Code24Regular className="h-4 w-4" />
              </button>
              <BindingIconButton
                title="参数绑定：mid 控制"
                onClick={() => {
                  setBindingPanel("mid");
                  setBindingMessage(null);
                }}
              />
            </div>
          </div>
          <div style={midControlRowStyle}>
            <div style={midPrimaryWrapStyle}>
              <ThresholdValueControl
                label="Mid"
                value={formatMidReadout(effectiveMidValue, midReadoutMode)}
                labelActive={midChartMode === "thd"}
                valueActive={midChartMode === "corr_mid"}
                labelButtonTitle="显示 Main THD 曲线"
                onLabelClick={() => {
                  setMidChartMode((current) => current === "thd" ? current : "thd");
                  setMidChartSource("mid");
                  setMidChartResetKey((current) => current + 1);
                }}
                onValueClick={() => {
                  setMidChartMode((current) => current === "corr_mid" ? current : "corr_mid");
                  setMidChartSource("mid_value");
                }}
                onValueContextMenu={() => {
                  setMidReadoutMode((current) => current === "value" ? "percent" : "value");
                }}
                valueTitle="百分比基于 1024 计算"
              />
            </div>
            <div style={midComputedStackStyle}>
              <ThresholdMetricButton
                label="corr_dr_midratio"
                value={formatComputedNumber(corrDrMidratio)}
                tooltipPositioning="above-center"
                active={midChartMode === "b2d_corr"}
                title="显示 F(B2D)_corr 曲线"
                onClick={() => {
                  setMidChartMode((current) => current === "b2d_corr" ? current : "b2d_corr");
                  setMidChartSource("corr_dr_midratio");
                }}
              />
              <ThresholdMetricButton
                label="dr_midratio_ori"
                value={formatComputedNumber(midratioOri)}
                active={midChartMode === "b2d_ori" && midChartSource === "dr_midratio_ori"}
                title="显示 F(B2D)_ori 曲线"
                onClick={() => {
                  setMidChartMode((current) => current === "b2d_ori" ? current : "b2d_ori");
                  setMidChartSource("dr_midratio_ori");
                }}
              />
            </div>
            <div style={midComputedStackStyle}>
              <ThresholdMetricButton
                label="B2D"
                value={formatComputedNumber(b2d)}
                disabled={midChartSource === "corr_dr_midratio" || midChartSource === "dr_midratio_ori"}
                title="DR_B2D"
                tooltipPositioning="above-center"
              />
              <ThresholdMetricButton
                label="midratio"
                value={formatComputedNumber(midratio)}
                disabled={midChartSource === "dr_midratio_ori"}
                title="DR_midratio = (DR_M2D/DR_B2D)*1000"
                tooltipPositioning="below-center"
              />
            </div>
          </div>
          {midChartMode === "thd" ? (
            <MidRatioChart
              baseValue={baseValue}
              expValue={expValue}
              thdMaxValue={thdMaxValue}
              midValue={effectiveMidValue}
              corrDrMidratio={corrDrMidratio}
              midCurvePoints={midCurvePoints}
              resetKey={midChartResetKey}
            />
          ) : midChartMode === "corr_mid" ? (
            <B2dRatioChart
              points={midCurvePoints}
              b2dValue={corrDrMidratio}
              titleText="F(corr_dr_midratio)"
              formulaText={(ratio) => `F(corr_dr_midratio) = ${formatRatioTick(ratio)}`}
              maxReferenceValue={effectiveMidValue}
              xAxisLabel="corr_dr_midratio"
              xMaxFloor={1024}
              showFormula={false}
            />
          ) : midChartMode === "b2d_ori" ? (
            <B2dRatioChart
              points={b2dCurvePoints}
              b2dValue={b2d}
              titleText="F(B2D)_ori"
              formulaText={(ratio) => `dr_midratio_ori = midratio x F(B2D)_ori = ${formatThresholdNumber(Number.isFinite(midratio) && Number.isFinite(ratio) ? midratio * ratio / 1024 : NaN)}`}
              maxReferenceValue={computedDrMidratioOri}
            />
          ) : (
            <B2dRatioChart
              points={b2dCorrCurvePoints}
              b2dValue={b2d}
              titleText="F(B2D)_corr"
              formulaText={(ratio) => {
                const result = Number.isFinite(b2dCorrValue) && Number.isFinite(computedDrMidratioOri) && Number.isFinite(ratio)
                  ? (b2dCorrValue * ratio + computedDrMidratioOri * (1024 - ratio)) / 1024
                  : NaN;
                return `corr_dr_midratio = value(${formatComputedNumber(b2dCorrValue)}) x F(B2D)_corr + dr_midratio_ori(${formatThresholdNumber(computedDrMidratioOri)}) x (1024 - F(B2D)_corr) = ${formatThresholdNumber(result)}`;
              }}
              maxReferenceValue={corrDrMidratio}
            />
          )}
        </section>
      </div>}
      {bindingPanel && (
        <BindingEditorPanel
          title={bindingPanel === "bv" ? "bv 控制参数绑定" : "mid 控制参数绑定"}
          entries={bindingPanel === "bv" ? bvBindingEntries : midBindingEntries}
          loading={bindingLoading}
          message={bindingMessage}
          onClose={() => setBindingPanel(null)}
          onApply={bindingPanel === "bv" ? applyBvBindings : applyMidBindings}
          onReset={bindingPanel === "bv" ? resetBvBindings : resetMidBindings}
          onSourceJump={onSourceJump
            ? (entry) => {
                const path = entry.path.trim();
                if (!path) return;
                onSourceJump(bindingPanel === "bv" ? "Main_Target_Threshold.bv" : "Main_Target_Threshold.mid", {
                  paths: [path],
                  jump_to: "first",
                  highlight: "ranges",
                });
              }
            : undefined}
        />
      )}
    </section>
  );
}

function MtwvCard({
  filePath,
  source,
  mtwvValue,
  sourceSpec,
  focusTarget,
  sourceDraftText,
  onSourceDraftTextChange,
  onSourceJump,
  initialExpanded,
  onExpandedChange,
}: {
  filePath: string;
  source: MtwvSource;
  mtwvValue: string | null;
  sourceSpec: CardSourceSpec;
  focusTarget?: ChartFocusTarget | null;
  sourceDraftText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const [bindingOpen, setBindingOpen] = useState(false);
  const [bindingPath, setBindingPath] = useState(source.path);
  const [bindingLoading, setBindingLoading] = useState(false);
  const [bindingMessage, setBindingMessage] = useState<string | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  const maxColumns = Math.max(1, ...editableSource.rows.map((row) => row.values.length));
  const mtwvMatrix = useMemo(
    () => buildMtwvMatrix(editableSource.rows, maxColumns),
    [editableSource.rows, maxColumns],
  );
  const mtwvStats = useMemo(() => summariseMtwvMatrix(mtwvMatrix), [mtwvMatrix]);
  const sourceJumpSpec = {
    ...sourceSpec,
    paths: [editableSource.path],
    jump_to: sourceSpec.jump_to ?? "first",
    highlight: sourceSpec.highlight ?? "ranges",
  };

  useEffect(() => {
    setEditableSource(source);
    setBindingPath(source.path);
  }, [source]);

  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);

  useEffect(() => {
    if (!focusTarget?.label.startsWith("MTWV")) return;
    if (!expanded) {
      setExpanded(true);
      onExpandedChange?.(true);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [expanded, focusTarget]);

  const bindingEntries: BindingEntry[] = [{
    id: "weightTable",
    label: "Weight table",
    path: bindingPath,
    values: editableSource.rows.flatMap((row) => row.values),
  }];

  const applyBindings = async (entries: BindingEntry[]) => {
    setBindingLoading(true);
    setBindingMessage(null);
    try {
      const nextPath = entries.find((entry) => entry.id === "weightTable")?.path.trim() || MTWV_WEIGHT_TABLE_PATH;
      const nextSource = await loadMtwvWeightTable(filePath, nextPath);
      setBindingPath(nextPath);
      setEditableSource(nextSource);
      setBindingMessage("Applied Weight table binding");
    } catch (err) {
      setBindingMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBindingLoading(false);
    }
  };

  const resetBindings = () => {
    void applyBindings([{ id: "weightTable", label: "Weight table", path: MTWV_WEIGHT_TABLE_PATH, values: [] }]);
  };

  const updateWeightCell = (rowId: string, cellIndex: number, nextValue: string) => {
    const currentRow = editableSource.rows.find((row) => row.id === rowId);
    if (!currentRow) return;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    const nextText = replaceMtwvCellInSourceText(sourceDraftTextRef.current, currentRow, cellIndex, trimmed);
    if (nextText === null) return;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => ({
      ...current,
      rows: updateMtwvRowsCell(current.rows, rowId, cellIndex, trimmed),
    }));
  };

  return (
    <section ref={cardRef} style={thresholdCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>MTWV</div>
        <button
          type="button"
          title={expanded ? "Collapse MTWV" : "Expand MTWV"}
          aria-label={expanded ? "Collapse MTWV" : "Expand MTWV"}
          onClick={() => setExpanded((current) => {
            const next = !current;
            onExpandedChange?.(next);
            return next;
          })}
          style={sourceButtonStyle(true)}
        >
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
      <div style={thresholdFormulaStyle}>
        <span>MTWV = sum(Block[i] * Weight[i]) / sum(Weight[i])</span>
        <strong style={thresholdResultStyle}>{mtwvValue ?? "-"}</strong>
      </div>
      {expanded && (
        <div style={mtwvControlWrapStyle}>
          <section style={thresholdGroupStyle}>
            <div style={thresholdGroupTitleStyle}>
              <span>Weight table</span>
              <div style={thresholdGroupActionsStyle}>
                <button
                  type="button"
                  title="Jump to Weight table source"
                  aria-label="Jump to Weight table source"
                  disabled={!onSourceJump}
                  onClick={() => onSourceJump?.("MTWV.weight_table", sourceJumpSpec)}
                  style={groupSourceButtonStyle(Boolean(onSourceJump))}
                >
                  <Code24Regular className="h-4 w-4" />
                </button>
                <BindingIconButton
                  title="Bind Weight table parameter"
                  onClick={() => {
                    setBindingOpen(true);
                    setBindingMessage(null);
                  }}
                />
              </div>
            </div>
            <div style={mtwvOverviewStyle}>
              <div style={mtwvFormulaPanelStyle}>
                <div style={mtwvFormulaTitleStyle}>Weighted average model</div>
                <div style={mtwvFormulaTextStyle}>
                  <span style={mtwvFormulaAccentStyle}>MTWV</span>
                  <span>=</span>
                  <span>(B1*W1 + B2*W2 + ... + BN*WN)</span>
                  <span>/</span>
                  <span>(W1 + W2 + ... + WN)</span>
                </div>
                <div style={mtwvFlowStyle} aria-hidden="true">
                  <div style={mtwvFlowBoxStyle("block")}>Block</div>
                  <div style={mtwvFlowOperatorStyle}>x</div>
                  <div style={mtwvFlowBoxStyle("weight")}>Weight</div>
                  <div style={mtwvFlowOperatorStyle}>/</div>
                  <div style={mtwvFlowBoxStyle("sum")}>Sum(W)</div>
                </div>
              </div>
              <div style={mtwvStatsGridStyle}>
                <MtwvStat label="Result" value={mtwvValue ?? "-"} strong />
                <MtwvStat label="Shape" value={`${mtwvStats.rowCount}x${mtwvStats.columnCount}`} />
                <MtwvStat label="Sum(W)" value={formatComputedNumber(mtwvStats.sum)} />
                <MtwvStat label="Center" value={formatComputedNumber(mtwvStats.center)} />
                <MtwvStat label="Peak" value={formatComputedNumber(mtwvStats.max)} />
                <MtwvStat label="Avg(W)" value={formatComputedNumber(mtwvStats.average)} />
              </div>
            </div>
            <div style={mtwvTableWrapStyle}>
              <div style={mtwvHeatmapGridStyle(maxColumns)}>
                <div style={mtwvHeatmapCornerStyle}>
                  {editableSource.rows.length}x{maxColumns}
                </div>
                {Array.from({ length: maxColumns }, (_, index) => (
                  <div key={`c:${index}`} style={mtwvHeatmapHeaderStyle}>C{index + 1}</div>
                ))}
                {editableSource.rows.map((row, rowIndex) => (
                  <Fragment key={row.id}>
                    <div style={mtwvHeatmapRowHeaderStyle}>
                      R{rowIndex + 1}
                    </div>
                    {Array.from({ length: maxColumns }, (_, cellIndex) => {
                      const rawValue = row.values[cellIndex] ?? "";
                      const numericValue = parseFiniteNumber(rawValue);
                      const editable = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined && row.fields[cellIndex]);
                      const intensity = mtwvCellIntensity(numericValue, mtwvStats.min, mtwvStats.max);
                      return (
                        <MtwvHeatmapCell
                          key={`${row.id}:${cellIndex}`}
                          value={rawValue}
                          intensity={intensity}
                          editable={editable}
                          ariaLabel={`MTWV row ${rowIndex + 1}, column ${cellIndex + 1}`}
                          onSourceJump={editableSource.rows[rowIndex]?.fields[cellIndex] && onSourceJump
                            ? (currentValue) => {
                                const field = editableSource.rows[rowIndex].fields[cellIndex];
                                const ordinal = orderedSourceFieldsOnLine(
                                  editableSource.rows.flatMap((sourceRow) => sourceRow.fields), field.line,
                                ).findIndex((item) => sameFieldEntry(item, field));
                                onSourceJump("MTWV.weight_table.cell", {
                                  paths: [field.path], jump_to: "first", highlight: "ranges",
                                }, { selection: { line: field.line, value: currentValue, ordinal,
                                  columnStart: field.column_start, columnEnd: field.column_end } });
                              }
                            : undefined}
                          onCommit={(nextValue) => updateWeightCell(row.id, cellIndex, nextValue)}
                        />
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
      {bindingOpen && (
        <BindingEditorPanel
          title="Weight table parameter binding"
          entries={bindingEntries}
          loading={bindingLoading}
          message={bindingMessage}
          onClose={() => setBindingOpen(false)}
          onApply={applyBindings}
          onReset={resetBindings}
          onSourceJump={onSourceJump
            ? (entry) => {
                const path = entry.path.trim();
                if (!path) return;
                onSourceJump("MTWV.weight_table", {
                  paths: [path],
                  jump_to: "first",
                  highlight: "ranges",
                });
              }
            : undefined}
        />
      )}
    </section>
  );
}

function MtwvStat({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div style={mtwvStatStyle(strong)}>
      <span style={mtwvStatLabelStyle}>{label}</span>
      <strong style={mtwvStatValueStyle(strong)}>{value}</strong>
    </div>
  );
}

function MtwvHeatmapCell({
  value,
  intensity,
  editable,
  ariaLabel,
  onSourceJump,
  onCommit,
}: {
  value: string;
  intensity: number;
  editable: boolean;
  ariaLabel: string;
  onSourceJump?: (value: string) => void;
  onCommit: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draftValue, setDraftValue] = useState(value);

  useEffect(() => {
    setDraftValue(value);
  }, [value]);

  const resetDraft = () => {
    setDraftValue(value);
  };

  const commitDraft = () => {
    if (!editable) return;
    const nextValue = draftValue.trim();
    if (nextValue === value.trim()) return;
    onCommit(nextValue);
  };

  return (
    <div
      style={mtwvHeatmapCellStyle(intensity, focused, editable)}
      onContextMenu={(event) => {
        if (!onSourceJump) return;
        event.preventDefault();
        const nextValue = draftValue.trim();
        const changed = nextValue !== value.trim() && isSourceNumberText(nextValue);
        if (changed) onCommit(nextValue);
        onSourceJump(changed ? nextValue : value);
      }}
    >
      <input
        aria-label={ariaLabel}
        value={draftValue}
        readOnly={!editable}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          resetDraft();
        }}
        onChange={(event) => setDraftValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitDraft();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            resetDraft();
            event.currentTarget.blur();
          }
        }}
        inputMode="decimal"
        style={mtwvHeatmapInputStyle(editable)}
      />
    </div>
  );
}

function MainTargetCard({
  cwvValue,
  mainThdValue,
  mtwvValue,
  initialExpanded,
  onExpandedChange,
}: {
  cwvValue: string | null;
  mainThdValue: number;
  mtwvValue: string | null;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);
  const cwvNumber = parseFiniteNumber(cwvValue);
  const mtwvNumber = parseFiniteNumber(mtwvValue);
  const mainTargetValue = Number.isFinite(cwvNumber) && Number.isFinite(mainThdValue) && Number.isFinite(mtwvNumber) && mtwvNumber !== 0
    ? cwvNumber * (mainThdValue / mtwvNumber)
    : NaN;
  const mainTargetFormula = `Main Target = CWV * (Main THD / MTWV) = ${formatThresholdNumber(cwvNumber)} * (${formatThresholdNumber(mainThdValue)} / ${formatThresholdNumber(mtwvNumber)}) =`;

  return (
    <section style={thresholdCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>Main Target</div>
        <button
          type="button"
          title={expanded ? "Collapse Main Target" : "Expand Main Target"}
          aria-label={expanded ? "Collapse Main Target" : "Expand Main Target"}
          onClick={() => setExpanded((current) => {
            const next = !current;
            onExpandedChange?.(next);
            return next;
          })}
          style={sourceButtonStyle(true)}
        >
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
      <div style={thresholdFormulaStyle}>
        <span>{mainTargetFormula}</span>
        <strong style={thresholdResultStyle}>{formatThresholdNumber(mainTargetValue)}</strong>
      </div>
      {expanded && <div style={mainTargetBlankStyle} aria-hidden="true" />}
    </section>
  );
}

function NightSceneTargetCard({
  cwvValue,
  inputs,
  lowBndBounds,
  areaComputations,
  onAreaJump,
  initialExpanded,
  onExpandedChange,
}: {
  cwvValue: string | null;
  lowBndBounds: NsLowBndBounds | null;
  areaComputations: Record<NsAreaToneId, NsAreaComputation>;
  inputs: Array<(typeof NS_TARGET_INPUTS)[number] & {
    thd: string | null;
    recordedThd: string | null;
    y: string | null;
    targetValue: string | null;
  }>;
  onAreaJump?: (termId: NsTargetTermId) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [termOrder, setTermOrder] = useState<NsTargetTermId[]>(NS_TARGET_TERM_ORDER);
  const termSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);
  const cwvNumber = parseFiniteNumber(cwvValue);
  const termsById = new Map(inputs.map((input) => [input.id, input]));
  const orderedInputs = termOrder
    .map((id) => termsById.get(id))
    .filter((input): input is typeof inputs[number] => Boolean(input));
  for (const input of inputs) {
    if (!termOrder.includes(input.id)) orderedInputs.push(input);
  }
  const terms = orderedInputs.map((input) => {
    const thd = parseFiniteNumber(input.thd);
    const y = parseFiniteNumber(input.y);
    const areaComputation = input.id === "NorT"
      ? areaComputations.NorT
      : input.id === "BT"
        ? areaComputations.BT
        : null;
    const calculation = calculateNsTargetTerm(cwvNumber, input, lowBndBounds, areaComputation);
    const calculationThd = calculation.thd;
    const keywordTarget = Number.isFinite(cwvNumber) && Number.isFinite(thd) && Number.isFinite(y) && y !== 0
      ? cwvNumber * thd / y
      : NaN;
    const target = calculation.rawTarget;
    const clampedTarget = calculation.target;
    const clamped = Number.isFinite(target) && Number.isFinite(clampedTarget) && target !== clampedTarget;
    const missing = [
      Number.isFinite(cwvNumber) ? null : "CWV",
      Number.isFinite(calculationThd) ? null : input.id === "NorT" ? "NS_OE_THD" : input.id === "BT" ? "NS_BT_THD" : input.thdLabel,
      Number.isFinite(y) && y > 0 ? null : input.yLabel,
      input.id === "DT" && !hasFiniteNsLowBndBounds(lowBndBounds) ? "LOWBND_Range" : null,
    ].filter((item): item is string => Boolean(item));
    const targetLabelText = input.id === "NorT"
      ? formatRoundedNumber(keywordTarget)
      : formatComputedNumber(parseFiniteNumber(input.targetValue));
    return {
      ...input,
      thd,
      y,
      calculationThd,
      areaComputation,
      rawTarget: target,
      target: clampedTarget,
      clamped,
      missing,
      targetLabelText,
    };
  });
  const maxTarget = terms.reduce((max, term) =>
    Number.isFinite(term.target) ? Math.max(max, term.target) : max,
  -Infinity);
  const targetValue = Number.isFinite(maxTarget) ? maxTarget : NaN;
  const formula = "NS Target = max(Normal_target, Bright_Tone_target, LOWBND_target) =";
  const termIds = terms.map((term) => term.id);
  const firstTermId = terms[0]?.id ?? null;
  const onTermDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = termOrder.indexOf(String(active.id) as NsTargetTermId);
    const newIndex = termOrder.indexOf(String(over.id) as NsTargetTermId);
    if (oldIndex < 0 || newIndex < 0) return;
    setTermOrder((current) => arrayMove(current, oldIndex, newIndex));
  };

  return (
    <section style={{ ...thresholdCardStyle, borderRadius: 12 }}>
      <div style={nsSectionHeaderStyle}>
        <div style={thresholdTitleStyle}>Night Scene Target</div>
        <button
          type="button"
          aria-label={expanded ? "Collapse Night Scene Target" : "Expand Night Scene Target"}
          onClick={() => setExpanded((current) => {
            const next = !current;
            onExpandedChange?.(next);
            return next;
          })}
          style={sourceButtonStyle(true)}
        >
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
      <div style={thresholdFormulaStyle}>
        <span>{formula}</span>
        <strong style={thresholdResultStyle}>{formatOneDecimalNumber(targetValue)}</strong>
      </div>
      {expanded && <div style={hsTargetBodyStyle}>
        <DndContext
          sensors={termSensors}
          collisionDetection={closestCenter}
          onDragEnd={onTermDragEnd}
        >
          <SortableContext items={termIds} strategy={rectSortingStrategy}>
            <div style={hsTargetTermGridStyle}>
              {terms.map((term) => {
                const hasMissing = term.missing.length > 0;
                const active = Number.isFinite(term.target) && Number.isFinite(targetValue) && term.target === targetValue;
                const status = hasMissing ? `Missing ${term.missing.join("/")}` : active ? "Max" : "Inactive";
                const jumpLabel = term.id === "NorT" ? "NS NorT Area" : term.id === "BT" ? "NS BT Area" : "NS DT Area";
                const jumpHint = term.id === firstTermId ? `右键跳转到 ${jumpLabel}，按住左键拖拽调整位置` : "";
                return (
                <SortableHsTargetTermCard key={term.id} id={term.id}>
                  <div
                    title={jumpHint}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onAreaJump?.(term.id);
                    }}
                    style={nsTargetTermCardStyle(hasMissing, active)}
                  >
                <div style={hsTargetTermHeaderStyle}>
                  <span style={hsTargetTermTitleStyle}>
                    {term.label}: <span style={hsTargetTermTitleValueStyle}>{term.targetLabelText}</span>
                  </span>
                  <span style={hsTargetStatusBadgeStyle(hasMissing, active)}>{status}</span>
                </div>
                <div style={hsTargetTermEquationStyle}>
                  <span style={hsTargetTermFormulaStyle}>
                    {term.id === "DT"
                      ? `CLAMP(CWV*${term.thdLabel}/${term.yLabel})`
                      : term.id === "BT"
                        ? "CWV*NS_BT_THD/NS_BT_Y"
                        : "CWV*NS_OE_THD/NS_Y"}
                  </span>
                  <strong style={hsTargetTermValueStyle}>{formatOneDecimalNumber(term.target)}</strong>
                </div>
                {term.id === "DT" && (
                  <div style={nsLowBndRangeStyle(term.clamped)}>
                    [{formatOneDecimalNumber(lowBndBounds?.low ?? NaN)}, {formatOneDecimalNumber(lowBndBounds?.limit ?? NaN)}]
                    {term.clamped ? ` raw ${formatOneDecimalNumber(term.rawTarget)}` : ""}
                  </div>
                )}
                {term.id === "NorT" && (
                  <div
                    title=""
                    style={nsTargetDerivedThdStyle}
                  >
                    NS_OE_THD: {formatComputedNumber(parseFiniteNumber(term.recordedThd))} -&gt; {formatOneDecimalNumber(term.areaComputation?.finalThd ?? NaN)}
                  </div>
                )}
                {term.id === "BT" && (
                  <div
                    title=""
                    style={nsTargetDerivedThdStyle}
                  >
                    NS_BT_THD: {formatComputedNumber(parseFiniteNumber(term.recordedThd))} -&gt; {formatOneDecimalNumber(term.areaComputation?.finalThd ?? NaN)}
                  </div>
                )}
                <div style={nsTargetMetricRowsStyle}>
                  <div style={hsTargetMetricRowStyle("cwv", !Number.isFinite(cwvNumber), active)}>
                    <span>CWV</span>
                    <strong>{formatRoundedNumber(cwvNumber)}</strong>
                  </div>
                  <div style={hsTargetMetricRowStyle("thd", !Number.isFinite(term.calculationThd), active)}>
                    <span>THD</span>
                    <strong>{formatRoundedNumber(term.calculationThd)}</strong>
                  </div>
                  <div style={hsTargetMetricRowStyle("y", !Number.isFinite(term.y), active)}>
                    <span>Y</span>
                    <strong>{formatRoundedNumber(term.y)}</strong>
                  </div>
                </div>
                  </div>
                </SortableHsTargetTermCard>
              );
            })}
            </div>
          </SortableContext>
        </DndContext>
      </div>}
    </section>
  );
}

function NsProbabilityCard({
  probValue,
  bvProbValue,
  cdfProbValue,
  bvValue,
  cdfValue,
  source,
  sourceDraftText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
  onComputedChange,
  initialExpanded,
  onExpandedChange,
}: {
  probValue: string | null;
  bvProbValue: string | null;
  cdfProbValue: string | null;
  bvValue: string | null;
  cdfValue: string | null;
  source: NsProbabilityCurveSource | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  onComputedChange?: (value: number) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const { t } = useTranslation();
  const parameterTablesRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const cellPreviewRef = useRef<{ target: NsProbabilityCurveCellTarget; value: string } | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  useEffect(() => {
    if (!source) cellPreviewRef.current = null;
    const preview = cellPreviewRef.current;
    setEditableSource(source && preview ? previewNsProbabilitySourceTarget(source, preview.target, preview.value) : source);
  }, [source]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);
  const bv = parseFiniteNumber(bvValue);
  const cdf = parseFiniteNumber(cdfValue);
  const sourceProb = parseFiniteNumber(probValue);
  const sourceBvProb = parseFiniteNumber(bvProbValue);
  const sourceCdfProb = parseFiniteNumber(cdfProbValue);
  const bvProb = editableSource ? interpolateNsProbabilityCurve(editableSource.bv, bv) : NaN;
  const cdfProb = editableSource ? interpolateNsProbabilityCurve(editableSource.cdf, cdf) : NaN;
  const computedProb = Number.isFinite(bvProb) && Number.isFinite(cdfProb)
    ? bvProb * cdfProb / 1024
    : NaN;
  useEffect(() => {
    onComputedChange?.(computedProb);
  }, [computedProb, onComputedChange]);
  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);

  const tableDirty = useMemo(() => nsTableHasUnsavedChanges(editableSource, sourceDraftText, sourceSavedText),
    [editableSource, sourceDraftText, sourceSavedText]);

  const previewCurveCell = (target: NsProbabilityCurveCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    cellPreviewRef.current = editableSource && getNsProbabilityTargetField(editableSource, target)?.value.trim() === trimmed
      ? null : { target, value: trimmed };
    setEditableSource((current) => current ? previewNsProbabilitySourceTarget(current, target, trimmed) : current);
  };

  const updateCurveCell = (target: NsProbabilityCurveCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const field = getNsProbabilityTargetField(editableSource, target);
    if (!field) return false;
    const nextText = replaceNsProbabilityCellInSourceText(sourceDraftTextRef.current, editableSource, field, trimmed);
    if (nextText === null) return false;
    cellPreviewRef.current = null;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateNsProbabilitySourceField(current, field, trimmed) : current);
    return true;
  };

  return (
    <section style={{ ...thresholdCardStyle, borderRadius: 12 }}>
      <div style={nsSectionHeaderStyle}>
        <div style={thresholdTitleStyle}>NS Probability</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button
            type="button"
            aria-label="Jump to NS Probability source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("NS.Probability", {
              keywords: [...NS_PROBABILITY_SOURCE_KEYWORDS],
              paths: [...NS_PROBABILITY_SOURCE_PATHS],
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? "Collapse NS Probability" : "Expand NS Probability"}
            onClick={() => setExpanded((current) => {
              const next = !current;
              onExpandedChange?.(next);
              return next;
            })}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={nsNorTSummaryStyle}>
        <strong style={hsWeightSelectedPointStyle}>
          BV {formatComputedNumber(bv)} / CDF {formatComputedNumber(cdf)}
        </strong>
        <span style={nsNorTOeReadoutStyle}>
          <span>NS Prob:</span>
          <span style={hsWeightWetValueStyle}>{formatComputedNumber(sourceProb)}</span>
          <span>-&gt;</span>
          <span style={hsWeightInterpolatedValueStyle}>{formatOneDecimalNumber(computedProb)}</span>
          <FormulaHelpPopover label={`NS Probability · ${t("ns_area.details")}`} width={760}>
            <NsProbabilityFormulaDetails source={editableSource} bv={bv} cdf={cdf}
              recorded={{ bv: sourceBvProb, cdf: sourceCdfProb, probability: sourceProb }}
              calculated={{ bv: bvProb, cdf: cdfProb, probability: computedProb }} />
          </FormulaHelpPopover>
        </span>
      </div>
      {expanded && <div style={nsProbabilityBodyStyle}>
        <div className="chart-map-ns-probability-grid" style={nsProbabilityChartGridStyle}>
          <div className="chart-map-ns-probability-parameters" style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>{t("ns_probability.parameters_title")}</div>
            <div ref={parameterTablesRef} className="chart-map-ns-probability-tables" style={nsProbabilityParameterTablesStyle}>
              {(["bv", "cdf"] as const).map((curveId) => (
                <NsProbabilityInterpolationTable
                  key={curveId}
                  curveId={curveId}
                  curve={editableSource?.[curveId] ?? null}
                  currentValue={curveId === "bv" ? bv : cdf}
                  sourceFields={editableSource?.fields ?? []}
                  editable={canEdit}
                  onCellPreview={previewCurveCell}
                  onCellCommit={updateCurveCell}
                  onSourceJump={onSourceJump}
                />
              ))}
            </div>
          </div>
          <div style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>
              <span>BV Prob</span>
              <strong style={nsNestedResultStyle}>{formatOneDecimalNumber(bvProb)}</strong>
            </div>
            <NsProbabilityCurveChart
              title="BV Prob"
              axisAlignmentRef={parameterTablesRef}
              showTitle={false}
              showEditor={false}
              fitContainer
              xAxisLabel="BV"
              currentLabel="BV"
              currentValue={bv}
              curveId="bv"
              curve={editableSource?.bv ?? null}
              editable={canEdit}
              editorRowLabels={["bv", "prob"]}
              sourceFields={editableSource?.fields ?? []}
              onCellPreview={previewCurveCell}
              onCellCommit={updateCurveCell}
              onSourceJump={onSourceJump}
            />
          </div>
          <div style={nsProbabilityEmbeddedCardStyle}>
            <div style={nsProbabilityPanelHeaderStyle}>
              <span>CDF Prob</span>
              <strong style={nsNestedResultStyle}>{formatOneDecimalNumber(cdfProb)}</strong>
            </div>
            <NsProbabilityCurveChart
              title="CDF Prob"
              axisAlignmentRef={parameterTablesRef}
              showTitle={false}
              showEditor={false}
              fitContainer
              xAxisLabel="CDF"
              currentLabel="CDF"
              currentValue={cdf}
              curveId="cdf"
              curve={editableSource?.cdf ?? null}
              editable={canEdit}
              editorRowLabels={["cdf", "prob"]}
              sourceFields={editableSource?.fields ?? []}
              onCellPreview={previewCurveCell}
              onCellCommit={updateCurveCell}
              onSourceJump={onSourceJump}
            />
          </div>
        </div>
      </div>}
    </section>
  );
}

function NsProbabilityInterpolationTable({ curveId, curve, currentValue = NaN, sourceFields, editable, onCellPreview, onCellCommit, onSourceJump }: {
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve | null;
  currentValue?: number;
  sourceFields: FieldEntry[];
  editable: boolean;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: Props["onSourceJump"];
}) {
  const axis = curveId === "bv" ? "BV" : "CDF";
  const title = `${axis} Prob`;
  const activeIndexes = nsProbabilityTableActiveIndexes(curve, currentValue);
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: axis, fields: ["x0", "x1"] },
    { label: "Prob", fields: ["y0", "y1"] },
  ];
  return (
    <div role="table" aria-label={title} style={nsProbabilityInterpolationTableStyle}>
      <div style={nsProbabilityInterpolationTitleStyle}>{title}</div>
      <div role="row" style={{ display: "contents" }}>
        {["Interval", `${axis}_L`, `${axis}_H`].map((label, index) => (
          <div key={label} role="columnheader" style={{ ...nsNorTEvdDefineHeaderCellStyle,
            borderRight: index === 2 ? "none" : nsNorTGroupedTableBorder }}>{label}</div>
        ))}
      </div>
      {rows.map((row, rowIndex) => (
        <div key={row.label} role="row" style={{ display: "contents" }}>
          <div role="rowheader" style={{ ...nsNorTEvdDefineHeaderCellStyle,
            borderBottom: rowIndex === 1 ? "none" : nsNorTGroupedTableBorder }}>{row.label}</div>
          {row.fields.map((fieldId, columnIndex) => {
            const field = curve?.fields[fieldId];
            return <div key={fieldId} role="cell" style={{ display: "contents" }}>
              <NsProbabilityTableValueCell
                fieldId={fieldId} field={field} value={curve?.[fieldId] ?? NaN}
                ariaLabel={field ? `${curveId}.${fieldId}.${field.path}` : `${curveId}.${fieldId}`}
                sourceLabel={`NS.Probability.${curveId}.${fieldId}`}
                sourceFields={sourceFields} editable={editable} grouped
                plainBackground
                axisHeader={rowIndex === 0} active={activeIndexes.has(columnIndex)}
                lastColumn={columnIndex === 1} lastRow={rowIndex === 1}
                onCellPreview={(fieldId, value) => onCellPreview?.({ curveId, fieldId }, value)}
                onCellCommit={(fieldId, value) => onCellCommit?.({ curveId, fieldId }, value)}
                onSourceJump={onSourceJump}
              />
            </div>;
          })}
        </div>
      ))}
    </div>
  );
}

function NsProbabilityCurveChart({
  title,
  xAxisLabel,
  currentLabel,
  currentValue,
  curveId,
  curve,
  editable,
  editorRowLabels,
  sourceFields,
  showTitle = true,
  fitContainer = false,
  showEditor = true,
  axisAlignmentRef,
  sourceJumpLabelPrefix = "NS.Probability",
  onCellPreview,
  onCellCommit,
  onSourceJump,
}: {
  title: string;
  xAxisLabel: string;
  currentLabel: string;
  currentValue: number;
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve | null;
  editable: boolean;
  editorRowLabels: readonly [string, string];
  sourceFields: FieldEntry[];
  showTitle?: boolean;
  fitContainer?: boolean;
  showEditor?: boolean;
  axisAlignmentRef?: RefObject<HTMLDivElement>;
  sourceJumpLabelPrefix?: string;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number; alignedAxisY: number | null }>({ width: 430, height: 200, alignedAxisY: null });
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!fitContainer || !element) return;
    const update = () => {
      const width = Math.round(element.clientWidth);
      const height = Math.round(element.clientHeight);
      if (width <= 0 || height <= 0) return;
      const rect = element.getBoundingClientRect();
      const lastTable = axisAlignmentRef?.current?.lastElementChild;
      const inputs = lastTable?.querySelectorAll("input");
      const table = (inputs?.[inputs.length - 1]?.parentElement ?? lastTable)?.getBoundingClientRect();
      const tableAxisY = table ? table.bottom - rect.top : NaN;
      const alignedAxisY = table && table.right <= rect.left + 1 && tableAxisY >= 64
        ? tableAxisY : null;
      setViewport((previous) => previous.width === width && previous.height === height && previous.alignedAxisY === alignedAxisY
        ? previous : { width, height, alignedAxisY });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (axisAlignmentRef?.current) observer.observe(axisAlignmentRef.current);
    update();
    return () => observer.disconnect();
  }, [fitContainer, axisAlignmentRef]);
  const chart = fitContainer
    ? { ...viewport, left: 16, right: 28, top: 6, bottom: 32 }
    : { width: 430, height: 200, left: 56, right: 28, top: 34, bottom: 40 };
  const plotW = chart.width - chart.left - chart.right;
  const axisY = fitContainer && viewport.alignedAxisY !== null ? viewport.alignedAxisY : chart.height - chart.bottom;
  const plotH = axisY - chart.top;
  const activeCurve = curve && isFiniteNsProbabilityCurve(curve) ? curve : null;
  const endpoints = activeCurve ? nsProbabilityCurveEndpoints(activeCurve) : null;
  const currentYValue = activeCurve ? interpolateNsProbabilityCurve(activeCurve, currentValue) : NaN;
  const xValues = activeCurve ? [activeCurve.x0, activeCurve.x1, currentValue].filter(Number.isFinite) : [];
  const yValues = activeCurve ? [activeCurve.y0, activeCurve.y1, currentYValue, 1024].filter(Number.isFinite) : [1024];
  const rawXMin = xValues.length > 0 ? Math.min(...xValues) : 0;
  const rawXMax = xValues.length > 0 ? Math.max(...xValues) : 1024;
  const xPadRatio = fitContainer ? 0.14 : curveId === "cdf" ? 0.12 : 0.28;
  const xPad = Math.max(1, (rawXMax - rawXMin) * xPadRatio);
  const xMin = rawXMin === rawXMax ? rawXMin - 1 : rawXMin - xPad;
  const xMax = rawXMin === rawXMax ? rawXMax + 1 : rawXMax + xPad;
  const yMin = 0;
  const rawYMax = Math.max(1, ...yValues, yMin);
  const yMax = rawYMax * 1.2;
  const xToPx = (value: number) => chart.left + ((value - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (value: number) => chart.top + (1 - (value - yMin) / (yMax - yMin)) * plotH;
  const yPointToPx = (value: number) => yToPx(clamp(value, yMin, yMax));
  const currentY = yPointToPx(currentYValue);
  const currentX = xToPx(clamp(currentValue, xMin, xMax));
  const pointCollisionBounds = endpoints
    ? [
        { x: xToPx(endpoints.left.x), y: yPointToPx(endpoints.left.y) },
        { x: xToPx(endpoints.right.x), y: yPointToPx(endpoints.right.y) },
      ].map((point) => ({
        left: point.x - 8,
        right: point.x + 8,
        top: point.y - 8,
        bottom: point.y + 8,
      }))
    : [];
  const editorBounds = {
    left: chart.width - (fitContainer ? 8 + Math.min(166, chart.width - 16) : 4 + 108),
    right: chart.width - (fitContainer ? 8 : 4),
    top: 4,
    bottom: 4 + 44,
  };
  const pointLabel = layoutNsProbabilityPointLabel({
    width: chart.width, axisY, pointX: currentX, pointY: currentY,
    axisLabel: currentLabel, input: formatComputedNumber(currentValue), probability: formatOneDecimalNumber(currentYValue),
    obstacles: [...pointCollisionBounds, ...(showEditor && curve ? [editorBounds] : [])],
  });
  const curvePath = endpoints
    ? [
        [xMin, endpoints.left.y],
        [endpoints.left.x, endpoints.left.y],
        [endpoints.right.x, endpoints.right.y],
        [xMax, endpoints.right.y],
      ].map(([x, y], index) => `${index === 0 ? "M" : "L"} ${xToPx(x)} ${yPointToPx(y)}`).join(" ")
    : "";
  const staggerTicks = fitContainer && activeCurve
    && Math.abs(xToPx(activeCurve.x1) - xToPx(activeCurve.x0))
      < (formatComputedNumber(activeCurve.x0).length + formatComputedNumber(activeCurve.x1).length) * 3.5 + 8;

  const chartSvg = (
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={fitContainer ? nsProbabilityFitSvgStyle : chartSvgStyle} role="img" aria-label={`${title} chart`}>
        {showTitle && <text x={12} y={18} textAnchor="start" style={chartTitleTextStyle}>{title}</text>}
        <line x1={chart.left} y1={axisY} x2={chart.left} y2={chart.top + 8} style={b2dAxisLineStyle} />
        <line x1={chart.left} y1={axisY} x2={chart.left + plotW + 10} y2={axisY} style={b2dAxisLineStyle} />
        <path d={`M ${chart.left} ${chart.top + 2} L ${chart.left - 4} ${chart.top + 10} L ${chart.left + 4} ${chart.top + 10} Z`} style={b2dArrowStyle} />
        <path d={`M ${chart.left + plotW + 15} ${axisY} L ${chart.left + plotW + 7} ${axisY - 4} L ${chart.left + plotW + 7} ${axisY + 4} Z`} style={b2dArrowStyle} />
        {activeCurve && endpoints ? (
          <>
            <line x1={chart.left} y1={yPointToPx(endpoints.left.y)} x2={xToPx(endpoints.left.x)} y2={yPointToPx(endpoints.left.y)} style={nsProbabilityBoundaryLineStyle} />
            <line x1={xToPx(endpoints.left.x)} y1={yPointToPx(endpoints.left.y)} x2={xToPx(endpoints.left.x)} y2={axisY} style={nsProbabilityBoundaryLineStyle} />
            <line x1={chart.left} y1={yPointToPx(endpoints.right.y)} x2={xToPx(endpoints.right.x)} y2={yPointToPx(endpoints.right.y)} style={nsProbabilityBoundaryLineStyle} />
            <line x1={xToPx(endpoints.right.x)} y1={yPointToPx(endpoints.right.y)} x2={xToPx(endpoints.right.x)} y2={axisY} style={nsProbabilityBoundaryLineStyle} />
            <path d={curvePath} style={nsProbabilityCurveStyle} />
            <circle cx={xToPx(endpoints.left.x)} cy={yPointToPx(endpoints.left.y)} r={3.2} style={nsProbabilityEndpointPointStyle} />
            <circle cx={xToPx(endpoints.right.x)} cy={yPointToPx(endpoints.right.y)} r={3.2} style={nsProbabilityEndpointPointStyle} />
            {Number.isFinite(currentValue) && Number.isFinite(currentYValue) && (
              <>
                <line x1={chart.left} y1={currentY} x2={currentX} y2={currentY} style={nsProbabilityCurrentGuideLineStyle} />
                <line x1={currentX} y1={currentY} x2={currentX} y2={axisY} style={nsProbabilityCurrentGuideLineStyle} />
                <circle cx={currentX} cy={currentY} r={3.6} style={nsProbabilityCurrentPointStyle} />
                <g data-ns-point-label={pointLabel.mode} transform={`translate(${pointLabel.x} ${pointLabel.y})`}
                  style={{ ...nsProbabilityCurrentValueTextStyle, fill: nsCardPalette.accentForeground,
                    fontFamily: "var(--luxe-font-monospace)", fontSize: pointLabel.fontSize, fontWeight: 700 }}>
                  {pointLabel.mode === "stacked" ? [
                    { label: currentLabel, value: formatComputedNumber(currentValue) },
                    { label: "P", value: formatOneDecimalNumber(currentYValue) },
                  ].map((row, index) => <text key={row.label} y={12 + index * 16}>
                    <tspan x={pointLabel.colonX - 2} textAnchor="end">{row.label}</tspan>
                    <tspan x={pointLabel.colonX}>:</tspan>
                    <tspan x={pointLabel.colonX + 9}>{row.value}</tspan>
                  </text>) : <text x={0} y={12}>{pointLabel.text}</text>}
                </g>
              </>
            )}
            <text x={xToPx(activeCurve.x0)} y={axisY + 13} textAnchor="middle" style={chartAxisTextStyle}>{formatComputedNumber(activeCurve.x0)}</text>
            <text x={xToPx(activeCurve.x1)} y={axisY + (staggerTicks ? 26 : 13)} textAnchor="middle" style={chartAxisTextStyle}>{formatComputedNumber(activeCurve.x1)}</text>
          </>
        ) : (
          <text x={chart.left + plotW / 2} y={chart.top + plotH / 2} textAnchor="middle" style={chartAxisTextStyle}>
            Data source pending
          </text>
        )}
        <text x={chart.width - 12} y={axisY - 7} textAnchor="end" style={b2dXAxisLabelStyle}>{xAxisLabel}</text>
      </svg>
  );
  const editor = showEditor && curve && (
        <NsProbabilityCurveValueGrid
          compactOverlay={fitContainer}
          curveId={curveId}
          curve={curve}
          editable={editable}
          rowLabels={editorRowLabels}
          sourceFields={sourceFields}
          sourceJumpLabelPrefix={sourceJumpLabelPrefix}
          onCellPreview={onCellPreview}
          onCellCommit={onCellCommit}
          onSourceJump={onSourceJump}
        />
  );
  return (
    <div style={fitContainer ? nsProbabilityFitPanelStyle : nsProbabilityChartPanelStyle}>
      {fitContainer ? <>
        <div ref={viewportRef} style={{ ...nsProbabilityViewportStyle,
          minHeight: Math.max(220, Math.ceil((viewport.alignedAxisY ?? 0) + 32)) }}>{chartSvg}</div>
        {editor}
      </> : <>{chartSvg}{editor}</>}
    </div>
  );
}

function NsProbabilityCurveValueGrid({
  compactOverlay = false,
  curveId,
  curve,
  editable,
  rowLabels,
  sourceFields,
  sourceJumpLabelPrefix,
  onCellPreview,
  onCellCommit,
  onSourceJump,
}: {
  compactOverlay?: boolean;
  curveId: NsProbabilityCurveId;
  curve: NsProbabilityCurve;
  editable: boolean;
  rowLabels: readonly [string, string];
  sourceFields: FieldEntry[];
  sourceJumpLabelPrefix: string;
  onCellPreview?: (target: NsProbabilityCurveCellTarget, value: string) => void;
  onCellCommit?: (target: NsProbabilityCurveCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}) {
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: rowLabels[0], fields: ["x0", "x1"] },
    { label: rowLabels[1], fields: ["y0", "y1"] },
  ];
  return (
    <div style={compactOverlay ? { ...nsProbabilityCurveEditorStyle, ...nsProbabilityOverlayEditorStyle } : nsProbabilityCurveEditorStyle}>
      {rows.map((row) => (
        <Fragment key={row.label}>
          <div style={nsProbabilityCurveEditorLabelStyle}>{row.label}</div>
          {row.fields.map((fieldId) => {
            const field = curve.fields[fieldId];
            const value = field?.value ?? formatInputNumber(curve[fieldId]);
            return (
              <NsProbabilityEditableValueCell
                key={fieldId}
                value={value}
                editable={editable && Boolean(field)}
                ariaLabel={field ? `${curveId}.${fieldId}.${field.path}` : `${curveId}.${fieldId}`}
                onPreview={(nextValue) => onCellPreview?.({ curveId, fieldId }, nextValue)}
                onCommit={(nextValue) => onCellCommit?.({ curveId, fieldId }, nextValue)}
                onSourceJump={field && onSourceJump
                  ? (value) => onSourceJump(`${sourceJumpLabelPrefix}.${fieldId}`, {
                      paths: [field.path],
                      jump_to: "first",
                      highlight: "ranges",
                    }, sourceJumpDetails(sourceFields, field, value))
                  : undefined}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

interface EditableTableCellStyleState {
  editable: boolean;
  active: boolean;
  focused: boolean;
  draftValue: string;
}

interface EditableNumberTableCellProps {
  className?: string;
  value: string;
  editable: boolean;
  active?: boolean;
  ariaLabel: string;
  domId?: string;
  frameStyle: (state: EditableTableCellStyleState) => CSSProperties;
  inputStyle: (state: EditableTableCellStyleState) => CSSProperties;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
  commitBeforeSourceJump?: boolean;
  commitPreviewedValue?: boolean;
  validateValue?: (value: string) => boolean;
  inputMode?: "decimal" | "text";
}

function EditableNumberTableCell({
  className,
  value,
  editable,
  active = false,
  ariaLabel,
  domId,
  frameStyle,
  inputStyle,
  onPreview,
  onCommit,
  onSourceJump,
  commitBeforeSourceJump = false,
  commitPreviewedValue = false,
  validateValue = isSourceNumberText,
  inputMode = "decimal",
}: EditableNumberTableCellProps) {
  const [draftValue, setDraftValue] = useState(value);
  const [focused, setFocused] = useState(false);
  const committedDraftRef = useRef<string | null>(null);
  const discardOnBlurRef = useRef(false);
  const state = { editable, active, focused, draftValue };

  useEffect(() => {
    setDraftValue(value);
  }, [value]);

  const resetDraft = () => {
    setDraftValue(value);
    onPreview?.(value);
  };

  const commitDraft = (): boolean => {
    if (!editable) return false;
    const nextValue = draftValue.trim();
    if (nextValue === value.trim() && !commitPreviewedValue) return true;
    if (commitBeforeSourceJump && committedDraftRef.current === nextValue) return true;
    if (!validateValue(nextValue)) {
      resetDraft();
      return false;
    }
    const committed = onCommit?.(nextValue);
    if (committed === false) {
      resetDraft();
      return false;
    }
    if (commitBeforeSourceJump) committedDraftRef.current = nextValue;
    return true;
  };

  const updateDraft = (nextValue: string) => {
    committedDraftRef.current = null;
    setDraftValue(nextValue);
    onPreview?.(validateValue(nextValue.trim()) ? nextValue : value);
  };

  return (
    <div id={domId} className={className} style={frameStyle(state)}>
      <input
        aria-label={ariaLabel}
        value={draftValue}
        readOnly={!editable}
        tabIndex={editable ? 0 : -1}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          if (discardOnBlurRef.current) discardOnBlurRef.current = false;
          else commitDraft();
        }}
        onChange={(event) => updateDraft(event.target.value)}
        onContextMenu={(event) => {
          if (!onSourceJump) return;
          event.preventDefault();
          const committed = commitBeforeSourceJump && commitDraft();
          onSourceJump(committed ? draftValue.trim() : value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitDraft();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            discardOnBlurRef.current = true;
            resetDraft();
            event.currentTarget.blur();
          }
        }}
        inputMode={inputMode}
        style={inputStyle(state)}
      />
    </div>
  );
}

function NsProbabilityEditableValueCell({
  value,
  editable,
  ariaLabel,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  value: string;
  editable: boolean;
  ariaLabel: string;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  return (
    <EditableNumberTableCell
      value={value}
      editable={editable}
      ariaLabel={ariaLabel}
      frameStyle={({ editable: cellEditable, focused }) => nsProbabilityCurveEditorCellStyle(cellEditable, focused)}
      inputStyle={({ editable: cellEditable }) => nsProbabilityCurveEditorInputStyle(cellEditable)}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump={Boolean(onSourceJump)}
      commitPreviewedValue={Boolean(onSourceJump)}
    />
  );
}

function NsNorTAreaCard({
  domId,
  tone = "normal",
  source,
  bvValue,
  nsEvdValue,
  nsNormalFinalThdValue,
  sourceDraftText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
  onSourcePreviewChange,
  initialExpanded,
  onExpandedChange,
}: {
  domId?: string;
  tone?: "normal" | "bt";
  source: NsNorTSource | null;
  bvValue: string | null;
  nsEvdValue: string | null;
  nsNormalFinalThdValue: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  onSourcePreviewChange?: (preview: NsAreaCellPreview | null) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const [skySuppressionPreview, setSkySuppressionPreview] = useState<string | null>(null);
  const parameterTablesRef = useRef<HTMLDivElement>(null);
  const cellPreviewRef = useRef<{ target: NsNorTCellTarget; value: string } | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");

  useEffect(() => {
    if (!source) {
      cellPreviewRef.current = null;
      setSkySuppressionPreview(null);
    }
    const preview = cellPreviewRef.current;
    setEditableSource(source && preview ? previewNsNorTSourceTarget(source, preview.target, preview.value) : source);
  }, [source]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);

  const isBt = tone === "bt";
  const bv = parseFiniteNumber(bvValue);
  const nsEvd = parseFiniteNumber(nsEvdValue);
  const sourceFinalThd = parseFiniteNumber(nsNormalFinalThdValue);
  const computation = calculateNsAreaComputation(editableSource, bv, nsEvd);
  const {
    interpolatedThd,
    interpolatedProb,
    interpolatedSkyProb,
    finalThd: computedFinalThd,
  } = computation;
  const nsEvdDefine = editableSource && !isBt
    ? {
        intervalDarkest: {
          value: editableSource.nsEvdIntervalValues[0] ?? NaN,
          field: editableSource.nsEvdIntervalFields[0] ?? null,
        },
        intervalBrightest: {
          value: editableSource.nsEvdIntervalValues[1] ?? NaN,
          field: editableSource.nsEvdIntervalFields[1] ?? null,
        },
        darkest: {
          value: editableSource.nsEvdDefineValues[0] ?? NaN,
          field: editableSource.nsEvdDefineFields[0] ?? null,
        },
        brightest: {
          value: editableSource.nsEvdDefineValues[1] ?? NaN,
          field: editableSource.nsEvdDefineFields[1] ?? null,
        },
      }
    : null;
  const nsPcntSetting = editableSource?.flatSettings.nsPcnt ?? null;
  const flatThdSetting = editableSource?.flatSettings.flatThd ?? null;
  const skySuppressionValue = editableSource?.skySuppressionField?.value ?? "-";
  const probabilityInput = isBt ? bv : nsEvd;
  const areaTitle = isBt ? "NS BT Area" : "NS NorT Area";
  const sourceLabel = isBt ? "NS.BT" : "NS.NorT";
  const sourceJumpTitle = isBt ? "Jump to NS BT Area source" : "Jump to NS NorT Area source";
  const readoutLabel = isBt ? "NS_BT_THD" : "NS_OE_THD";
  const thdPanelTitle = isBt ? "NS_BrightTone_THD" : "NS_Normal_THD";
  const thdTableTitle = isBt ? "NS BrightTone THD" : "NS Normal THD";
  const thdSourceJumpLabel = isBt ? "NS.BT.NS_BrightTone_THD" : "NS.NorT.NS_Normal_THD";
  const meteringTitle = isBt ? "NS BT Y Metering%" : "NS Normal Y Metering%";
  const meteringSourceJumpLabel = isBt ? "NS.BT.ns_pcnt" : "NS.NorT.ns_pcnt";
  const flatThdSourceJumpLabel = isBt ? "NS.BT.ns_flat_thd" : "NS.NorT.ns_flat_thd";
  const probTitle = isBt ? "NS_SKY_BV_Prob" : "NS_Flat_Prob";
  const probXAxisLabel = isBt ? "BV" : "NS_EVD";
  const probRowLabels = isBt ? (["bv", "prob"] as const) : (["ns_evd", "prob"] as const);
  const chartProbability = isBt ? interpolatedSkyProb : interpolatedProb;
  const probabilityCurve = isBt ? editableSource?.skyProb : editableSource?.flatProb;
  const probabilityTargetKind = isBt ? "skyProb" : "flatProb";
  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);
  const activeThdIndexes = editableSource ? locateLinearInterpolationIndexes(bv, editableSource.bvValues) : new Set<number>();
  const sourcePaths = editableSource?.fields.length
    ? Array.from(new Set([...editableSource.fields.map((field) => field.path), ...(isBt ? [NS_BT_SKYSUP_EN_PATH] : [])]))
    : isBt
      ? [
          NS_NORT_BV_PATH,
          NS_BT_THD_PATH,
          NS_BT_NS_PCNT_PATH,
          NS_BT_SKYSUP_EN_PATH,
          NS_NORT_FLAT_THD_PATH,
          NS_NORT_FLAT_PROB_X0_PATH,
          NS_NORT_FLAT_PROB_Y0_PATH,
          NS_NORT_FLAT_PROB_X1_PATH,
          NS_NORT_FLAT_PROB_Y1_PATH,
          NS_BT_SKY_PROB_X0_PATH,
          NS_BT_SKY_PROB_Y0_PATH,
          NS_BT_SKY_PROB_X1_PATH,
          NS_BT_SKY_PROB_Y1_PATH,
        ]
      : [
          NS_NORT_BV_PATH,
          NS_NORT_THD_PATH,
          NS_NORT_EVD_DARKEST_PATH,
          NS_NORT_EVD_BRIGHTEST_PATH,
          NS_NORT_NS_PCNT_PATH,
          NS_NORT_FLAT_THD_PATH,
          NS_NORT_FLAT_PROB_X0_PATH,
          NS_NORT_FLAT_PROB_Y0_PATH,
          NS_NORT_FLAT_PROB_X1_PATH,
          NS_NORT_FLAT_PROB_Y1_PATH,
        ];

  const tableDirty = useMemo(() => nsTableHasUnsavedChanges(editableSource, sourceDraftText, sourceSavedText)
    || (skySuppressionPreview !== null && skySuppressionPreview !== editableSource?.skySuppressionField?.value),
    [editableSource, sourceDraftText, sourceSavedText, skySuppressionPreview]);

  const previewCell = (target: NsNorTCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    cellPreviewRef.current = editableSource && getNsNorTTargetField(editableSource, target)?.value.trim() === trimmed
      ? null : { target, value: trimmed };
    const field = editableSource && getNsNorTTargetField(editableSource, target);
    onSourcePreviewChange?.(field && cellPreviewRef.current ? { field, value: trimmed } : null);
    setEditableSource((current) => current ? previewNsNorTSourceTarget(current, target, trimmed) : current);
  };

  const updateCell = (target: NsNorTCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const field = getNsNorTTargetField(editableSource, target);
    if (!field) return false;
    const nextText = replaceNsNorTCellInSourceText(sourceDraftTextRef.current, editableSource, field, trimmed);
    if (nextText === null) return false;
    cellPreviewRef.current = null;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    onSourcePreviewChange?.(null);
    setEditableSource((current) => current ? updateNsNorTSourceTarget(current, target, field, trimmed) : current);
    return true;
  };

  const updateSkySuppression = (nextValue: string): boolean => {
    const field = editableSource?.skySuppressionField;
    if (!editableSource || !field) return false;
    const result = replaceNsSkySuppressionValue(sourceDraftTextRef.current, field, nextValue);
    if (!result) return false;
    sourceDraftTextRef.current = result.text;
    setSkySuppressionPreview(null);
    onSourceDraftTextChange?.(result.text);
    setEditableSource((current) => current ? { ...current, skySuppressionField: result.field } : current);
    return true;
  };

  return (
    <section id={domId} style={{ ...thresholdCardStyle, borderRadius: 12 }}>
      <div style={nsSectionHeaderStyle}>
        <div style={thresholdTitleStyle}>{areaTitle}</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button
            type="button"
            aria-label={sourceJumpTitle}
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.(sourceLabel, {
              paths: sourcePaths,
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? `Collapse ${areaTitle}` : `Expand ${areaTitle}`}
            onClick={() => setExpanded((current) => {
              const next = !current;
              onExpandedChange?.(next);
              return next;
            })}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={nsAreaFormulaStyle}>
        <div style={nsAreaFormulaHeaderStyle}>
          <strong style={hsWeightSelectedPointStyle}>
            BV {formatComputedNumber(bv)} / NS_EVD {formatComputedNumber(nsEvd)}
          </strong>
          <span style={nsNorTOeReadoutStyle}>
            <span>{readoutLabel}:</span>
            <span style={hsWeightWetValueStyle}>{formatComputedNumber(sourceFinalThd)}</span>
            <span>-&gt;</span>
            <span style={hsWeightInterpolatedValueStyle}>{formatOneDecimalNumber(computedFinalThd)}</span>
            <FormulaHelpPopover label={`${areaTitle} · ${t("ns_area.details")}`} width={800}>
              <NsAreaFormulaDetails source={editableSource} calculation={computation} bv={bv} nsEvd={nsEvd} recordedThd={sourceFinalThd} isBt={isBt} />
            </FormulaHelpPopover>
          </span>
        </div>
      </div>
      {expanded && (
        editableSource ? (
          <PanelGroup direction="horizontal" autoSaveId={isBt ? "isp6s-ns-bt-split-v2" : "isp6s-ns-nort-split-v2"} className="flex w-full min-w-0 items-stretch" style={{ height: "auto" }}>
            <Panel defaultSize={65} minSize={60} className="min-w-0">
              <div style={nsNorTPanelStyle}>
                <div style={nsNestedPanelHeaderStyle}>
                  <span>{thdPanelTitle}</span>
                  <strong style={nsNestedResultStyle}>{formatOneDecimalNumber(interpolatedThd)}</strong>
                </div>
                <div style={nsNorTTableWrapStyle}>
                  <div style={nsNorTCurveGridStyle(editableSource.bvValues.length)}>
                    <div style={nsNorTCurveTitleCellStyle(editableSource.bvValues.length)}>{thdTableTitle}</div>
                    <div style={nsNorTRowHeaderStyle(false)}>BV</div>
                    {editableSource.bvValues.map((value, index) => (
                      <NsNorTEditableCell
                        key={`bv:${index}`}
                        value={editableSource.bvFields[index]?.value ?? formatInputNumber(value)}
                        editable={canEdit && Boolean(editableSource.bvFields[index])}
                        active={activeThdIndexes.has(index)}
                        variant="axis"
                        ariaLabel={`${editableSource.bvPath}.${index}`}
                        onPreview={(nextValue) => previewCell({ kind: "thdTable", row: "bv", index }, nextValue)}
                        onCommit={(nextValue) => updateCell({ kind: "thdTable", row: "bv", index }, nextValue)}
                        onSourceJump={editableSource.bvFields[index] && onSourceJump
                          ? (currentValue) => onSourceJump(isBt ? "NS.BT.BV" : "NS.NorT.BV", {
                              paths: [editableSource.bvFields[index]?.path ?? editableSource.bvPath],
                              jump_to: "first",
                              highlight: "ranges",
                            }, sourceJumpDetails(nsNumericSourceFields(editableSource), editableSource.bvFields[index]!, currentValue))
                          : undefined}
                      />
                    ))}
                    <div style={nsNorTRowHeaderStyle(true)}>THD</div>
                    {editableSource.thdValues.map((value, index) => (
                      <NsNorTEditableCell
                        key={`thd:${index}`}
                        value={editableSource.thdFields[index]?.value ?? formatInputNumber(value)}
                        editable={canEdit && Boolean(editableSource.thdFields[index])}
                        active={activeThdIndexes.has(index)}
                        variant="curve"
                        ariaLabel={`${editableSource.thdPath}.${index}`}
                        onPreview={(nextValue) => previewCell({ kind: "thdTable", row: "thd", index }, nextValue)}
                        onCommit={(nextValue) => updateCell({ kind: "thdTable", row: "thd", index }, nextValue)}
                        onSourceJump={editableSource.thdFields[index] && onSourceJump
                          ? (currentValue) => onSourceJump(thdSourceJumpLabel, {
                              paths: [editableSource.thdFields[index]?.path ?? editableSource.thdPath],
                              jump_to: "first",
                              highlight: "ranges",
                            }, sourceJumpDetails(nsNumericSourceFields(editableSource), editableSource.thdFields[index]!, currentValue))
                          : undefined}
                      />
                    ))}
                  </div>
                  {(flatThdSetting || nsPcntSetting || nsEvdDefine) && (
                    <div ref={parameterTablesRef} style={nsNorTParamTablesStyle}>
                      <div style={nsNorTParamStackStyle}>
                        {flatThdSetting && (
                          <NsNorTParamTable
                            title="NS Flat THD"
                            compact
                            label="Flat THD"
                            value={flatThdSetting.field?.value ?? formatInputNumber(flatThdSetting.value)}
                            editable={canEdit && Boolean(flatThdSetting.field)}
                            valueAriaLabel={flatThdSetting.path}
                            minWidth={0}
                            onPreview={(nextValue) => previewCell({ kind: "flatSetting", id: "flatThd" }, nextValue)}
                            onCommit={(nextValue) => updateCell({ kind: "flatSetting", id: "flatThd" }, nextValue)}
                            onSourceJump={flatThdSetting.field && onSourceJump
                              ? (currentValue) => onSourceJump(flatThdSourceJumpLabel, {
                                  paths: [flatThdSetting.field?.path ?? flatThdSetting.path],
                                  jump_to: "first",
                                  highlight: "ranges",
                                }, sourceJumpDetails(nsNumericSourceFields(editableSource), flatThdSetting.field!, currentValue))
                              : undefined}
                          />
                        )}
                        {nsPcntSetting && (
                          <NsNorTParamTable
                            title={meteringTitle}
                            transparentTitle
                            compact
                            lastRow
                            label="Pcnt%"
                            value={nsPcntSetting.field?.value ?? formatInputNumber(nsPcntSetting.value)}
                            editable={canEdit && Boolean(nsPcntSetting.field)}
                            valueAriaLabel={nsPcntSetting.path}
                            minWidth={0}
                            onPreview={(nextValue) => previewCell({ kind: "flatSetting", id: "nsPcnt" }, nextValue)}
                            onCommit={(nextValue) => updateCell({ kind: "flatSetting", id: "nsPcnt" }, nextValue)}
                            onSourceJump={nsPcntSetting.field && onSourceJump
                              ? (currentValue) => onSourceJump(meteringSourceJumpLabel, {
                                  paths: [nsPcntSetting.field?.path ?? nsPcntSetting.path],
                                  jump_to: "first",
                                  highlight: "ranges",
                                }, sourceJumpDetails(nsNumericSourceFields(editableSource), nsPcntSetting.field!, currentValue))
                              : undefined}
                          />
                        )}
                      </div>
                      {nsEvdDefine && (
                        <NsNorTEvdDefineTable
                          intervalDarkestValue={nsEvdDefine.intervalDarkest.field?.value ?? formatInputNumber(nsEvdDefine.intervalDarkest.value)}
                          intervalBrightestValue={nsEvdDefine.intervalBrightest.field?.value ?? formatInputNumber(nsEvdDefine.intervalBrightest.value)}
                          intervalDarkestEditable={canEdit && Boolean(nsEvdDefine.intervalDarkest.field)}
                          intervalBrightestEditable={canEdit && Boolean(nsEvdDefine.intervalBrightest.field)}
                          intervalDarkestAriaLabel={NS_NORT_EVD_DARKEST_PATH}
                          intervalBrightestAriaLabel={NS_NORT_EVD_BRIGHTEST_PATH}
                          onIntervalDarkestPreview={(nextValue) => previewCell({ kind: "evdDefine", row: "interval", index: 0 }, nextValue)}
                          onIntervalDarkestCommit={(nextValue) => updateCell({ kind: "evdDefine", row: "interval", index: 0 }, nextValue)}
                          onIntervalBrightestPreview={(nextValue) => previewCell({ kind: "evdDefine", row: "interval", index: 1 }, nextValue)}
                          onIntervalBrightestCommit={(nextValue) => updateCell({ kind: "evdDefine", row: "interval", index: 1 }, nextValue)}
                          onIntervalDarkestSourceJump={nsEvdDefine.intervalDarkest.field && onSourceJump
                            ? (currentValue) => onSourceJump("NS.NorT.ns_evd_interval.darkest", {
                                paths: [nsEvdDefine.intervalDarkest.field?.path ?? NS_NORT_EVD_DARKEST_PATH],
                                jump_to: "first",
                                highlight: "ranges",
                              }, sourceJumpDetails(nsNumericSourceFields(editableSource), nsEvdDefine.intervalDarkest.field!, currentValue))
                            : undefined}
                          onIntervalBrightestSourceJump={nsEvdDefine.intervalBrightest.field && onSourceJump
                            ? (currentValue) => onSourceJump("NS.NorT.ns_evd_interval.brightest", {
                                paths: [nsEvdDefine.intervalBrightest.field?.path ?? NS_NORT_EVD_BRIGHTEST_PATH],
                                jump_to: "first",
                                highlight: "ranges",
                              }, sourceJumpDetails(nsNumericSourceFields(editableSource), nsEvdDefine.intervalBrightest.field!, currentValue))
                            : undefined}
                        />
                      )}
                      <NsFlatProbabilityTable
                        curve={editableSource.flatProb}
                        currentValue={nsEvd}
                        sourceFields={nsNumericSourceFields(editableSource)}
                        sourceLabel={sourceLabel}
                        lastGroup={!isBt}
                        editable={canEdit}
                        onCellPreview={(fieldId, value) => previewCell({ kind: "flatProb", fieldId }, value)}
                        onCellCommit={(fieldId, value) => updateCell({ kind: "flatProb", fieldId }, value)}
                        onSourceJump={onSourceJump}
                      />
                      {isBt && (
                        <div role="table" aria-label="NS SKY BV Prob" style={nsBtParamSideTableStyle}>
                          <div style={nsNorTGroupedTitleStyle}>NS SKY BV Prob</div>
                          <div style={{ ...nsNorTEvdDefineHeaderCellStyle, gridColumn: "span 2" }}>ns_skysup_en</div>
                          <EditableNumberTableCell
                            ariaLabel={NS_BT_SKYSUP_EN_PATH}
                            value={skySuppressionValue}
                            editable={canEdit && Boolean(editableSource.skySuppressionField)}
                            validateValue={isNsSourceScalarText}
                            inputMode="text"
                            frameStyle={({ focused }) => nsPlainParameterCellStyle(nsNorTGroupedValueCellFrameStyle(focused, true))}
                            inputStyle={({ editable }) => nsNorTParamValueCellInputStyle(editable)}
                            onPreview={(value) => setSkySuppressionPreview(value === skySuppressionValue ? null : value)}
                            onCommit={updateSkySuppression}
                            onSourceJump={editableSource.skySuppressionField && editableSource.skySuppressionField.line > 0 && onSourceJump ? (value) => {
                              const field = editableSource.skySuppressionField!;
                              const current = locateNsSkySuppressionToken(sourceDraftTextRef.current, { ...field, value });
                              onSourceJump("NS.BT.ns_skysup_en", { paths: [field.path], jump_to: "first", highlight: "ranges" }, {
                                selection: { line: field.line, value, ordinal: 0,
                                  columnStart: current?.columnStart ?? field.column_start,
                                  columnEnd: current?.columnEnd ?? field.column_end },
                              });
                            } : undefined}
                            commitBeforeSourceJump
                            commitPreviewedValue
                          />
                          <NsSkyBvTable
                            curve={editableSource.skyProb ?? null}
                            currentValue={bv}
                            sourceFields={nsNumericSourceFields(editableSource)}
                            editable={canEdit}
                            onCellPreview={(fieldId, value) => previewCell({ kind: "skyProb", fieldId }, value)}
                            onCellCommit={(fieldId, value) => updateCell({ kind: "skyProb", fieldId }, value)}
                            onSourceJump={onSourceJump}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Panel>
            <ResizeHandle direction="horizontal" size={8} />
            <Panel defaultSize={35} minSize={20} className="min-w-0">
              <div style={nsProbabilityChartCardStyle}>
                <div style={nsNestedPanelHeaderStyle}>
                  <span>{probTitle}</span>
                  <strong style={nsNestedResultStyle}>{formatNsProbabilityReadout(chartProbability)}</strong>
                </div>
                {probabilityCurve && <NsProbabilityCurveChart
                  title={probTitle}
                  axisAlignmentRef={parameterTablesRef}
                  showTitle={false}
                  showEditor={false}
                  fitContainer
                  xAxisLabel={probXAxisLabel}
                  currentLabel={probXAxisLabel}
                  currentValue={probabilityInput}
                  curveId="bv"
                  curve={probabilityCurve}
                  editable={canEdit}
                  editorRowLabels={probRowLabels}
                  sourceFields={editableSource.fields}
                  sourceJumpLabelPrefix={isBt ? "NS.BT.NS_SKY_BV_Prob" : "NS.NorT.NS_Flat_Prob"}
                  onCellPreview={(target, nextValue) => previewCell({ kind: probabilityTargetKind, fieldId: target.fieldId }, nextValue)}
                  onCellCommit={(target, nextValue) => updateCell({ kind: probabilityTargetKind, fieldId: target.fieldId }, nextValue)}
                  onSourceJump={onSourceJump}
                />}
              </div>
            </Panel>
          </PanelGroup>
        ) : (
          <div style={nsAreaPlaceholderBodyStyle} aria-hidden="true" />
        )
      )}
    </section>
  );
}

function NsNorTEditableCell({
  value,
  editable,
  active,
  variant = "flat",
  ariaLabel,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  value: string;
  editable: boolean;
  active: boolean;
  variant?: "axis" | "curve" | "flat";
  ariaLabel: string;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  return (
    <EditableNumberTableCell
      value={value}
      editable={editable}
      active={active}
      ariaLabel={ariaLabel}
      frameStyle={({ editable: cellEditable, active: cellActive, focused }) => nsNorTCellFrameStyle(cellEditable, cellActive, focused, variant)}
      inputStyle={({ editable: cellEditable, active: cellActive }) => nsNorTCellInputStyle(cellEditable, cellActive, variant)}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump={Boolean(onSourceJump)}
      commitPreviewedValue={Boolean(onSourceJump)}
    />
  );
}

function NsDtAreaCard({
  domId,
  source,
  imageThdValue,
  imageLimitValue,
  imageYValue,
  onBoundsChange,
  sourceDraftText,
  onSourceDraftTextChange,
  onSourceJump,
  initialExpanded,
  onExpandedChange,
}: {
  domId?: string;
  source: NsDtSource | null;
  imageThdValue: string | null;
  imageLimitValue: string | null;
  imageYValue: string | null;
  onBoundsChange?: (bounds: NsLowBndBounds | null) => void;
  sourceDraftText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const { t } = useTranslation();
  const tableStackRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const cellPreviewRef = useRef<{ id: NsDtCellId; value: number } | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");

  useEffect(() => {
    if (!source) cellPreviewRef.current = null;
    const preview = cellPreviewRef.current;
    const field = source && preview ? preview.id === "darkY" ? source.darkYField : preview.id === "thd" ? source.thdField : source.limitField : null;
    setEditableSource(source && preview ? updateLocalSource(source, preview.id, preview.value, field) : source);
  }, [source]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);

  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);
  const sourceValues = editableSource ?? source;
  const low = sourceValues?.thdValue ?? NaN;
  const limit = sourceValues?.limitValue ?? NaN;
  useEffect(() => {
    onBoundsChange?.(sourceValues ? { low, limit } : null);
  }, [low, limit, Boolean(sourceValues), onBoundsChange]);
  const sourcePaths = sourceValues?.fields.length
    ? Array.from(new Set(sourceValues.fields.map((field) => field.path)))
    : [NS_DT_DARK_Y_PATH, NS_LOWBND_THD_PATH, NS_LOWBND_THD_LIMIT_PATH];

  const getSourceValue = (id: NsDtCellId): number => {
    if (!sourceValues) return NaN;
    if (id === "darkY") return sourceValues.darkYValue;
    if (id === "thd") return sourceValues.thdValue;
    return sourceValues.limitValue;
  };

  const getSourceField = (id: NsDtCellId): FieldEntry | null => {
    if (!sourceValues) return null;
    if (id === "darkY") return sourceValues.darkYField;
    if (id === "thd") return sourceValues.thdField;
    return sourceValues.limitField;
  };

  const updateLocalSource = (current: NsDtSource, id: NsDtCellId, value: number, field: FieldEntry | null): NsDtSource => ({
    ...current,
    ...(id === "darkY" ? { darkYValue: value, darkYField: field } : {}),
    ...(id === "thd" ? { thdValue: value, thdField: field } : {}),
    ...(id === "limit" ? { limitValue: value, limitField: field } : {}),
    fields: current.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value: String(value) } : item),
  });

  const previewCell = (id: NsDtCellId, nextValue: string) => {
    if (!isSourceNumberText(nextValue.trim())) return;
    const value = parseFiniteNumber(nextValue);
    if (!Number.isFinite(value)) return;
    cellPreviewRef.current = parseFiniteNumber(getSourceField(id)?.value) === value ? null : { id, value };
    setEditableSource((current) => {
      const field = getSourceField(id);
      return current ? updateLocalSource(current, id, value, field) : current;
    });
  };

  const updateCell = (id: NsDtCellId, nextValue: string): boolean => {
    if (!editableSource) return false;
    if (!isSourceNumberText(nextValue.trim())) return false;
    const value = parseFiniteNumber(nextValue);
    const field = getSourceField(id);
    if (!Number.isFinite(value) || !field) return false;
    const nextText = replaceSourceFieldInSourceText(sourceDraftTextRef.current, editableSource.fields, field, nextValue.trim());
    if (nextText === null) return false;
    cellPreviewRef.current = null;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateLocalSource(current, id, value, field) : current);
    return true;
  };

  const sourceJump = (id: NsDtCellId, value: string) => {
    const field = getSourceField(id);
    const path = field?.path ?? (id === "darkY" ? NS_DT_DARK_Y_PATH : id === "thd" ? NS_LOWBND_THD_PATH : NS_LOWBND_THD_LIMIT_PATH);
    onSourceJump?.(`NS.DT.${id}`, {
      paths: [path],
      jump_to: "first",
      highlight: "ranges",
    }, field ? sourceJumpDetails(sourceValues?.fields ?? [], field, value) : undefined);
  };

  const sourceThd = formatComputedNumber(sourceValues?.thdValue ?? NaN);
  const sourceLimit = formatComputedNumber(sourceValues?.limitValue ?? NaN);
  const imageThd = formatComputedNumber(parseFiniteNumber(imageThdValue));
  const imageLimit = formatComputedNumber(parseFiniteNumber(imageLimitValue));

  return (
    <section id={domId} style={{ ...thresholdCardStyle, borderRadius: 12 }}>
      <div style={nsSectionHeaderStyle}>
        <div style={thresholdTitleStyle}>NS DT Area</div>
        <div style={thresholdGroupActionsStyle}>
          <button
            type="button"
            aria-label="Jump to NS DT Area source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("NS.DT", {
              paths: sourcePaths,
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? "Collapse NS DT Area" : "Expand NS DT Area"}
            onClick={() => setExpanded((current) => {
              const next = !current;
              onExpandedChange?.(next);
              return next;
            })}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={nsNorTSummaryStyle}>
        <span style={nsDtSummaryTextStyle}>{t("ns_dt.image_exif")}: THD {imageThd} / Limit {imageLimit}</span>
        <span style={nsDtSummaryTextStyle}>{t("ns_dt.parameter")}: THD {sourceThd} / Limit {sourceLimit}</span>
      </div>
      {expanded && (
        <PanelGroup direction="horizontal" autoSaveId="isp6s-ns-dt-split-v2" className="flex w-full min-w-0 items-stretch" style={{ height: "auto" }}>
          <Panel defaultSize={50} minSize={36} className="min-w-0">
            <div style={nsDtPanelStyle}>
              <div style={nsNestedPanelHeaderStyle}>
                <span>NS_LOWBND_THD</span>
                <strong style={nsNestedResultStyle}>{formatComputedNumber(getSourceValue("thd"))}</strong>
              </div>
              <div ref={tableStackRef} style={nsDtTableStackStyle}>
                <NsNorTParamTable
                  title="NS DarkY Metering%"
                  roundedTop
                  label="Pcnt%"
                  value={getSourceField("darkY")?.value ?? formatInputNumber(getSourceValue("darkY"))}
                  editable={canEdit && Boolean(getSourceField("darkY"))}
                  valueAriaLabel={NS_DT_DARK_Y_PATH}
                  minWidth={0}
                  onPreview={(value) => previewCell("darkY", value)}
                  onCommit={(value) => updateCell("darkY", value)}
                  onSourceJump={onSourceJump ? (value) => sourceJump("darkY", value) : undefined}
                />
                <NsNorTParamTable
                  title="NS Dark THD"
                  label="Dark THD"
                  value={getSourceField("thd")?.value ?? formatInputNumber(getSourceValue("thd"))}
                  editable={canEdit && Boolean(getSourceField("thd"))}
                  valueAriaLabel={NS_LOWBND_THD_PATH}
                  minWidth={0}
                  onPreview={(value) => previewCell("thd", value)}
                  onCommit={(value) => updateCell("thd", value)}
                  onSourceJump={onSourceJump ? (value) => sourceJump("thd", value) : undefined}
                />
                <NsNorTParamTable
                  title="NS Dark Limit"
                  roundedBottom
                  label="Up Limit"
                  value={getSourceField("limit")?.value ?? formatInputNumber(getSourceValue("limit"))}
                  editable={canEdit && Boolean(getSourceField("limit"))}
                  valueAriaLabel={NS_LOWBND_THD_LIMIT_PATH}
                  minWidth={0}
                  onPreview={(value) => previewCell("limit", value)}
                  onCommit={(value) => updateCell("limit", value)}
                  onSourceJump={onSourceJump ? (value) => sourceJump("limit", value) : undefined}
                />
              </div>
            </div>
          </Panel>
          <ResizeHandle direction="horizontal" size={8} />
          <Panel defaultSize={50} minSize={28} className="min-w-0">
            <div style={nsProbabilityChartCardStyle}>
              <div style={nsNestedPanelHeaderStyle}>
                <span>NS Y Metering%</span>
                <strong style={nsNestedResultStyle}>{formatNsDtPcntPercent(getSourceValue("darkY"))}</strong>
              </div>
              <NsDtLowBndChart
                tableStackRef={tableStackRef}
                imageY={parseFiniteNumber(imageYValue)}
                darkY={getSourceValue("darkY")}
                thd={getSourceValue("thd")}
                limit={getSourceValue("limit")}
              />
            </div>
          </Panel>
        </PanelGroup>
      )}
    </section>
  );
}

function NsDtLowBndChart({
  imageY,
  darkY,
  thd,
  limit,
  tableStackRef,
}: {
  imageY: number;
  darkY: number;
  thd: number;
  limit: number;
  tableStackRef?: RefObject<HTMLDivElement>;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const [viewport, setViewport] = useState({ width: 650, height: 176, top: 12 });
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const table = tableStackRef?.current;
    const update = () => {
      const panel = element.getBoundingClientRect();
      if (panel.width <= 0 || panel.height <= 0) return;
      const cells = table ? Array.from(table.children) as HTMLElement[] : [];
      const firstTitle = cells[0]?.firstElementChild?.getBoundingClientRect();
      const inputs = table?.querySelectorAll("input");
      const last = inputs?.[inputs.length - 1]?.parentElement?.getBoundingClientRect();
      // Use the left table only for vertical alignment. The diagram's width
      // stays inside its own card with 12px on each side; it cannot cross the
      // splitter or change either column's measured height.
      const top = firstTitle ? firstTitle.top - panel.top : 12;
      const height = firstTitle && last ? last.bottom - firstTitle.top : 176;
      const width = panel.width - 24;
      if (width <= 0 || height <= 0) return;
      setViewport((previous) => previous.width === width && previous.height === height
        && previous.top === top ? previous : { width, height, top });
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (table) {
      observer.observe(table);
      for (const child of Array.from(table.children)) observer.observe(child);
    }
    update();
    return () => observer.disconnect();
  }, [tableStackRef]);
  const chart = { width: viewport.width, height: viewport.height, left: 18, right: 22, top: 14, bottom: 36 };
  const plotW = Math.max(1, chart.width - chart.left - chart.right);
  const plotH = Math.max(1, chart.height - chart.top - chart.bottom);
  const axisY = chart.height - chart.bottom;
  const yTop = chart.top;
  const maxValue = Math.max(1, ...[darkY, thd, limit].filter(Number.isFinite));
  const darkYRatio = Number.isFinite(darkY) ? clamp(darkY / maxValue, 0, 1) : 0;
  const darkYX = chart.left + clamp(0.14 + darkYRatio * 0.28, 0.14, 0.46) * plotW;
  const greenRightX = chart.left + 0.53 * plotW;
  const x = (ratio: number) => chart.left + ratio * plotW;
  const y = (ratio: number) => axisY - ratio * plotH;
  // Shared horizontal tangents at the valley and rear peak keep the second
  // half smooth at every container width; this remains a metering schematic.
  const curvePath = [
    `M ${chart.left} ${axisY}`,
    `C ${x(0.07)} ${y(0.38)}, ${x(0.13)} ${y(0.68)}, ${x(0.20)} ${y(0.68)}`,
    `C ${x(0.27)} ${y(0.68)}, ${x(0.39)} ${y(0)}, ${x(0.53)} ${y(0)}`,
    `C ${x(0.67)} ${y(0)}, ${x(0.78)} ${y(0.20)}, ${x(0.88)} ${y(0.20)}`,
    `C ${x(0.98)} ${y(0.20)}, ${x(0.99)} ${y(0.16)}, ${x(0.99)} ${y(0.06)}`,
  ].join(" ");

  return (
    <div ref={viewportRef} style={nsDtChartPanelStyle}>
      <div style={{ position: "absolute", left: 12, top: viewport.top, width: chart.width, height: chart.height, pointerEvents: "none" }}>
        <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={{ display: "block", width: "100%", height: "100%" }} role="img" aria-label="NS LOWBND preview chart">
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--colorPaletteGreenBackground1)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--colorPaletteGreenBackground1)" stopOpacity="0.6" />
            </linearGradient>
          </defs>
          <rect x={0.6} y={0.6} width={chart.width - 1.2} height={chart.height - 1.2} rx={8} style={nsDtChartOuterFrameStyle} />
          <rect x={chart.left} y={yTop} width={greenRightX - chart.left} height={axisY - yTop} style={{ ...nsDtChartZoneStyle, fill: `url(#${gradientId})` }} />
          <line x1={chart.left} y1={axisY} x2={chart.left} y2={yTop} style={nsDtAxisLineStyle} />
          <line x1={chart.left} y1={axisY} x2={chart.left + plotW - 12} y2={axisY} style={nsDtAxisLineStyle} />
          <path d={`M ${chart.left} ${yTop - 10} L ${chart.left - 4} ${yTop} L ${chart.left + 4} ${yTop} Z`} style={nsDtAxisArrowStyle} />
          <path d={`M ${chart.left + plotW - 3} ${axisY} L ${chart.left + plotW - 15} ${axisY - 5} L ${chart.left + plotW - 15} ${axisY + 5} Z`} style={nsDtAxisArrowStyle} />
          <path d={curvePath} style={nsDtDistributionCurveStyle} />
          <line x1={darkYX} y1={yTop} x2={darkYX} y2={axisY} style={nsDtDarkYLineStyle} />
          <path d={`M ${chart.left} ${axisY + 4} L ${chart.left} ${axisY + 8} C ${chart.left + 18} ${axisY + 17}, ${greenRightX - 18} ${axisY + 17}, ${greenRightX} ${axisY + 8} L ${greenRightX} ${axisY + 4}`} style={nsDtDarkBracketCurveStyle} />
          <text x={chart.left + 10} y={chart.top + 12} textAnchor="start" style={nsDtAxisLabelStyle}>
            Pixels #
          </text>
          <text x={greenRightX + 8} y={chart.top + 10} textAnchor="start" style={nsDtGreenLabelStyle}>
            Dark Y {formatComputedNumber(imageY)}
          </text>
          <text x={chart.left + plotW - 2} y={axisY + 12} textAnchor="start" style={nsDtAxisLabelStyle}>
            Y
          </text>
          <text x={(chart.left + greenRightX) / 2} y={axisY + 26} textAnchor="middle" style={nsDtAxisLabelStyle}>
            {formatNsDtPcntPercent(darkY)}
          </text>
        </svg>
      </div>
    </div>
  );
}

function AblTabContent({
  sections,
  onSourceJump,
}: {
  sections: ChartSection[];
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  return (
    <div style={ablGridStyle}>
      {sections.map((section) => {
        const paths = Array.from(new Set(section.rows.map((row) => row.path)));
        const lines = section.rows.map((row) => row.line).filter((line) => line > 0);
        const lineRange: [number, number] | null = lines.length > 0
          ? [Math.min(...lines), Math.max(...lines)]
          : null;
        const hasJump = Boolean(onSourceJump && paths.length > 0);
        return (
          <section key={section.id} style={ablCardStyle}>
            <div style={ablHeaderStyle}>
              <div style={ablHeaderTitleWrapStyle}>
                <span style={sourceSectionTitleStyle}>{section.title}</span>
                {section.subtitle && <span style={sourceSectionSubtitleStyle}>{section.subtitle}</span>}
              </div>
              <button
                type="button"
                aria-label={`Jump to ${section.title} source`}
                disabled={!hasJump}
                onClick={() => onSourceJump?.(section.title, lineRange
                  ? {
                      line_ranges: [lineRange],
                      jump_to: "first",
                      highlight: "ranges",
                    }
                  : {
                      paths,
                      jump_to: "first",
                      highlight: "ranges",
                    })}
                style={groupSourceButtonStyle(hasJump)}
              >
                <Code24Regular className="h-4 w-4" />
              </button>
            </div>
            <div style={ablRowsStyle}>
              {section.rows.map((row) => {
                const rowJump = Boolean(onSourceJump && row.line > 0);
                const displayLabel = formatAblRowLabel(row.label);
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="chart-map-abl-row"
                    data-abl-row="true"
                    aria-label={`Jump to ${row.path}`}
                    disabled={!rowJump}
                    onClick={() => {
                      if (!rowJump) return;
                      onSourceJump?.(`${section.title}.${displayLabel}`, {
                        line_ranges: [[row.line, row.line]],
                        jump_to: "first",
                        highlight: "ranges",
                      });
                    }}
                    style={ablRowButtonStyle(rowJump)}
                  >
                    <div style={ablRowLabelStyle}>
                      <span>{displayLabel}</span>
                    </div>
                    <div style={ablValueListStyle}>
                      {row.values.map((value, idx) => (
                        <span key={`${row.id}:${idx}`} style={ablValueBoxStyle}>
                          {value}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function formatAblRowLabel(label: string): string {
  const match = label.match(/\babl_[A-Za-z0-9_]+(?:\[[^\]]+\])?/i);
  return (match?.[0] ?? label).replace(/[;,]+$/, "").trim();
}

function readNormalTargetFormulaSource(tomlData: Record<string, string>): NormalTargetFormulaSource {
  return {
    mainTarget: readTomlValue(tomlData, "AE_TAG_MTV6_MAINT_TARGET"),
    mainWeight: readTomlValue(tomlData, "AE_TAG_HSV6_MAINT_WET"),
    hsTargets: HS_TARGET_TERM_ORDER.map((tone) => readTomlValue(tomlData, `AE_TAG_HSV6_${tone}_TARGET`)),
    hsWeights: HS_TARGET_TERM_ORDER.map((tone) => readTomlValue(tomlData, `AE_TAG_HSV6_${tone}_WET`)),
    hsTarget: readTomlValue(tomlData, "AE_TAG_HSV6_HS_TARGET"),
    hsWeight: readTomlValue(tomlData, "AE_TAG_HSV6_HS_WET"),
    nsTarget: readTomlValue(tomlData, "AE_TAG_NS_FINAL_TARGET") ?? readTomlValue(tomlData, FACE_NORMAL_TARGET_KEY),
    nsTargetSource: readTomlValue(tomlData, "AE_TAG_NS_FINAL_TARGET") !== null ? "AE_TAG_NS_FINAL_TARGET" : FACE_NORMAL_TARGET_KEY,
    nsProb: readTomlValue(tomlData, NS_PROB_KEY),
  };
}

// A missing active term must not silently contribute zero to a weighted result.
// Zero-weight terms are inactive and do not require a target.
function calculateNormalWeightedTarget(targets: number[], weights: number[]) {
  if (targets.length !== weights.length || weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    return { target: NaN, weight: NaN };
  }
  const weight = weights.reduce((sum, value) => sum + value, 0);
  const complete = targets.every((target, index) => weights[index] === 0 || Number.isFinite(target));
  const numerator = targets.reduce((sum, target, index) => sum + (weights[index] === 0 ? 0 : target * weights[index]), 0);
  return { target: complete && weight > 0 ? numerator / weight : NaN, weight };
}

function calculateParameterNormalTargetFormula(values: NormalTargetParameterValues) {
  // Preserve full interpolation precision and distinguish unavailable values from real zeroes.
  const token = (value: number) => Number.isFinite(value) ? String(value) : null;
  return calculateNormalTargetFormula({
    mainTarget: token(values.mainTarget), mainWeight: token(values.mainWeight),
    hsTargets: values.hsTargets.map(token), hsWeights: values.hsWeights.map(token),
    nsTarget: token(values.nsTarget), nsProb: token(values.nsProb),
  }, true);
}

function calculateNormalTargetFormula(source: NormalTargetFormulaSource, parameter = false) {
  const mainTarget = parseFiniteNumber(source.mainTarget);
  const mainWeight = parseFiniteNumber(source.mainWeight);
  const hsTargets = source.hsTargets.map(parseFiniteNumber);
  const hsWeights = source.hsWeights.map(parseFiniteNumber);
  const nsTarget = parseFiniteNumber(source.nsTarget);
  const nsProb = parseFiniteNumber(source.nsProb);
  const hs = calculateNormalWeightedTarget(hsTargets, hsWeights);
  // EXIF aggregates describe the recorded pipeline output; details remain visible
  // for comparison. Older EXIF without these tags falls back to the three terms.
  const hsTarget = source.hsTarget == null ? hs.target : parseFiniteNumber(source.hsTarget);
  const hsWeight = source.hsWeight == null ? hs.weight : parseFiniteNumber(source.hsWeight);
  const mtHsTarget = calculateNormalWeightedTarget([mainTarget, hsTarget], [mainWeight, hsWeight]).target;
  const finalTarget = Number.isFinite(nsProb) && nsProb >= 0 && nsProb <= 1024
    ? calculateNormalWeightedTarget([mtHsTarget, nsTarget], [1024 - nsProb, nsProb]).target
    : NaN;
  const weightSource = (tone: HsWeightToneId) => `HS Weight · ${HS_WEIGHT_VALUE_PATH} · ${tone} · interp(BV ${HS_WEIGHT_BV_PATH}, B2D ${HS_WEIGHT_DR_B2D_PATH}, Mid ${HS_WEIGHT_MID_PATH})`;
  const hsTermSource = (index: number, target: boolean) => {
    const tone = HS_TARGET_TERM_ORDER[index];
    if (!parameter) return `EXIF · AE_TAG_HSV6_${tone}_${target ? "TARGET" : "WET"}`;
    if (!target) return weightSource(HS_TARGET_WEIGHT_TONE_BY_ID[tone]);
    const area = [HS_BRIGHT_AREA_SOURCE_CONFIG, HS_MIDDLE_AREA_SOURCE_CONFIG, HS_DARK_AREA_SOURCE_CONFIG][index];
    return `CWV(EXIF) × HS ${["Bright", "Middle", "Dark"][index]} Area THD(${area.valuePath}; interp(BV ${area.rowHeaderPath}, ${["EVD", "CORR_B2M", "B2D"][index]} ${area.columnHeaderPath})) / ${HS_TARGET_INPUTS[index].yKey}(EXIF)`;
  };
  return {
    mtHsTarget,
    finalTarget,
    nsTarget,
    nsProb,
    sourceValues: [
      { name: "MainT_Tar", value: mainTarget, source: parameter ? "CWV(EXIF) × MainT THD(AE.cpp) / MTWV(EXIF)" : "EXIF · AE_TAG_MTV6_MAINT_TARGET" },
      { name: "MainT_Wt", value: mainWeight, source: parameter ? weightSource("target") : "EXIF · AE_TAG_HSV6_MAINT_WET" },
      ...hsTargets.flatMap((value, index) => [
        { name: `HS_${HS_TARGET_TERM_ORDER[index]}_Tar`, value, source: hsTermSource(index, true) },
        { name: `HS_${HS_TARGET_TERM_ORDER[index]}_Wt`, value: hsWeights[index], source: hsTermSource(index, false) },
      ]),
      { name: "HS_Tar", value: hsTarget, source: parameter || source.hsTarget == null
        ? "(HS_BT_Tar × HS_BT_Wt + HS_MT_Tar × HS_MT_Wt + HS_DT_Tar × HS_DT_Wt) / HS_Wt" : "EXIF · AE_TAG_HSV6_HS_TARGET" },
      { name: "HS_Wt", value: hsWeight, source: parameter || source.hsWeight == null
        ? "HS_BT_Wt + HS_MT_Wt + HS_DT_Wt" : "EXIF · AE_TAG_HSV6_HS_WET" },
      { name: "NS_Target", value: nsTarget, source: parameter ? "max(CWV × NorT_THD / NorT_Y, CWV × BT_THD / BT_Y, limit(CWV × DT_THD / DT_Y, low, high))" : `EXIF · ${source.nsTargetSource ?? "NS_Target"}` },
      { name: "NS_Prob", value: nsProb, source: parameter ? "NS Probability(AE.cpp) · BV_Prob × CDF_Prob / 1024" : "EXIF · AE_TAG_NS_PROB" },
    ],
    exifMtHsExpression: `(${formatComputedNumber(mainTarget)}*${formatComputedNumber(mainWeight)} + ${formatComputedNumber(hsTarget)}*${formatComputedNumber(hsWeight)}) / (${formatComputedNumber(mainWeight)} + ${formatComputedNumber(hsWeight)})`,
    exifFinalExpression: `${formatComputedNumber(mtHsTarget)} * (1024 - ${formatComputedNumber(nsProb)}) / 1024 + ${formatComputedNumber(nsTarget)} * ${formatComputedNumber(nsProb)} / 1024`,
  };
}

interface FaceTargetInputs {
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

function calculateFaceTargetMetrics(source: FaceFbtSource | null, input: FaceTargetInputs) {
  const { bv, dr, cwv, fdy, nsProb, exifNormalTarget, parameterNormalTarget, oeSys, exifThreshold, fltMode } = input;
  const fddrRa = selectFaceFddrRa(source?.fddrRa ?? null, input.fddr).result;
  const faceWeight = fltMode
    ? selectFaceFddrRa(source?.fdszRa ?? null, input.fdsz).result
    : calculateFaceProbFromParameters(source, input.bv, input.faceStsSize, input.faceStsLoc);
  const exifWeight = fltMode
    ? input.useParameterFdszRaForExif ? faceWeight : input.exifFdszRa
    : input.faceProb;
  const oethInterpolated = source ? interpolateFaceBvDrTableSource(source.oeth, bv, dr) : NaN;
  const nsOethInterpolated = source ? interpolateFaceBvDrTableSource(source.nsOeth, bv, dr) : NaN;
  const fdMinThInterpolated = source ? interpolateFaceBvDrTableSource(source.fdMinTh, bv, dr) : NaN;
  const nsFdMinThInterpolated = source ? interpolateFaceBvDrTableSource(source.nsFdMinTh, bv, dr) : NaN;
  const fdThInterpolated = source ? interpolateFaceBvDrTableSource(source.fdTh, bv, dr) : NaN;
  const nsFdThInterpolated = source ? interpolateFaceBvDrTableSource(source.nsFdTh, bv, dr) : NaN;
  const computedOeth = blendFaceMetric(oethInterpolated, nsOethInterpolated, nsProb);
  const computedFdMinTh = blendFaceMetric(fdMinThInterpolated, nsFdMinThInterpolated, nsProb);
  const computedFdTh = blendFaceMetric(fdThInterpolated, nsFdThInterpolated, nsProb);
  const faceOeTar = Number.isFinite(computedOeth) && Number.isFinite(computedFdTh) && Number.isFinite(oeSys) && oeSys !== 0
    ? (computedOeth * computedFdTh) / oeSys
    : NaN;
  const pureTarget = limitNumber(faceOeTar, computedFdMinTh, computedFdTh);
  const computedFaceTarget = Number.isFinite(pureTarget) && Number.isFinite(fddrRa)
    ? (pureTarget * fddrRa) / 1024
    : NaN;
  const thresholdValue = computedFaceTarget;
  const faceTarget = Number.isFinite(cwv) && Number.isFinite(thresholdValue) && Number.isFinite(fdy) && fdy !== 0
    ? cwv * (thresholdValue / fdy)
    : NaN;
  const rawBackSceneTarget = Number.isFinite(faceTarget) && Number.isFinite(faceWeight) && Number.isFinite(parameterNormalTarget)
    ? (faceTarget * faceWeight + parameterNormalTarget * (1024 - faceWeight)) / 1024
    : NaN;
  const exifTarget = Number.isFinite(cwv) && Number.isFinite(exifThreshold) && Number.isFinite(fdy) && fdy !== 0
    ? cwv * (exifThreshold / fdy)
    : NaN;
  const rawExifBackSceneTarget = Number.isFinite(exifTarget) && Number.isFinite(exifWeight) && Number.isFinite(exifNormalTarget)
    ? (exifTarget * exifWeight + exifNormalTarget * (1024 - exifWeight)) / 1024
    : NaN;
  const lowLimit = input.aeTarget * (source?.cwrBounds?.low ?? NaN) / 1024;
  const highLimit = input.aeTarget * (source?.cwrBounds?.high ?? NaN) / 1024;
  const exifLowLimit = input.aeTarget * input.exifCwrLowBound / 1024;
  const exifHighLimit = input.aeTarget * input.exifCwrHighBound / 1024;
  // Only Face Link Target is bounded here, after the full weighted blend.
  // Missing bounds are unavailable, never an implicit unbounded success.
  const backSceneTarget = fltMode ? limitNumber(rawBackSceneTarget, lowLimit, highLimit) : rawBackSceneTarget;
  const exifBackSceneTarget = fltMode ? limitNumber(rawExifBackSceneTarget, exifLowLimit, exifHighLimit) : rawExifBackSceneTarget;
  return {
    rawBackSceneTarget, rawExifBackSceneTarget, lowLimit, highLimit, exifLowLimit, exifHighLimit,
    fddrRa, faceWeight, exifWeight, oethInterpolated, nsOethInterpolated, fdMinThInterpolated,
    nsFdMinThInterpolated, fdThInterpolated, nsFdThInterpolated, computedOeth,
    computedFdMinTh, computedFdTh, faceOeTar, pureTarget, computedFaceTarget,
    thresholdValue, faceTarget, backSceneTarget, exifTarget, exifBackSceneTarget,
  };
}

function interpolateFaceProbabilityAxis(axis: FaceProbabilityAxis, value: number, y0: number, y1: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(axis.x0) || !Number.isFinite(axis.x1) || axis.x0 === axis.x1) return NaN;
  const ratio = Math.max(0, Math.min(1, (value - axis.x0) / (axis.x1 - axis.x0)));
  return y0 + ratio * (y1 - y0);
}

function calculateFaceProbFromParameters(source: FaceFbtSource | null, bv: number, faceStsSize: number, faceStsLoc: number): number {
  return calculateFaceProbabilityDetails(source, bv, faceStsSize, faceStsLoc).final;
}

function calculateFaceProbabilityDetails(source: FaceFbtSource | null, bv: number, faceStsSize: number, faceStsLoc: number) {
  if (!source) return { tableValues: [], szProb: NaN, locProb: NaN, final: NaN };
  const rows = source.faceProb.rows;
  const axis = rows[0]?.values.map(parseFiniteNumber) ?? [];
  const points = Number.isFinite(bv) ? boundsForTableAxis(bv, axis).points : [];
  const values = interpolateFaceProbRows(rows, points);
  const szProb = interpolateFaceProbabilityAxis(source.faceStsSize, faceStsSize, values[0], values[1]);
  const locProb = interpolateFaceProbabilityAxis(source.faceStsLoc, faceStsLoc, values[2], values[3]);
  return { tableValues: values, szProb, locProb, final: Number.isFinite(szProb) && Number.isFinite(locProb) ? szProb * locProb / 1024 : NaN };
}

function FaceDerivedTargetCard({
  title,
  exifResult,
  parameterResult,
  children,
  expanded,
  onExpandedChange,
}: {
  title: string;
  exifResult: number;
  parameterResult: number;
  children: ReactNode;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}) {
  return (
    <section style={faceDerivedTargetCardStyle}>
      <div style={faceTargetSectionHeaderStyle}>
        <div style={faceMetricGroupTitleStyle}>
          <span style={thresholdTitleStyle}>{title}</span>
          <span style={faceMetricSourceStyle}>EXIF: <strong style={faceFormulaCalculationResultStyle}>{formatRoundedNumber(exifResult)}</strong></span>
        </div>
        <div className="face-target-header-actions" style={faceCardHeaderActionsStyle}>
          <strong style={faceFormulaResultStyle}>{formatRoundedNumber(parameterResult)}</strong>
          <button
            type="button"
            style={sourceButtonStyle(true)}
            title={expanded ? `Collapse ${title}` : `Expand ${title}`}
            aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
            aria-expanded={expanded}
            onClick={() => onExpandedChange(!expanded)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {expanded && <div style={faceFormulaRowStyle}>{children}</div>}
    </section>
  );
}

function FaceTabContent({
  source,
  active,
  focusTarget,
  onFocusHandled,
  imageHeatmapPoints,
  currentImagePath,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  fltMode,
  bvValue,
  cwvValue,
  cwvSourceKey,
  fdyValue,
  faceProbValue,
  faceStsSizeValue,
  faceStsLocValue,
  faceProbExifValue,
  fdszValue,
  fdszRaValue,
  useParameterFdszRaForExif,
  onToggleFdszRaExifSource,
  nsProbValue,
  aeTargetValue,
  cwrLowBoundValue,
  cwrHighBoundValue,
  normalTargetSource,
  normalTargetParameterValues,
  oeSysValue,
  targetValue,
  fddrValue,
  fddrRaValue,
  drValue,
  fdThValue,
  fdMinThValue,
  oethValue,
  sourceDraftText,
  sourceInitialText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  collapsedIds,
  onCollapsedIdsChange,
  onSourceJump,
}: {
  source: FaceFbtSource | null;
  active: boolean;
  focusTarget?: ChartFocusTarget | null;
  onFocusHandled?: (key: number) => void;
  imageHeatmapPoints: FaceHeatmapPoint[];
  currentImagePath?: string;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  fltMode: boolean;
  bvValue: string | null;
  cwvValue: string | null;
  cwvSourceKey?: string;
  fdyValue: string | null;
  faceProbValue: string | null;
  faceStsSizeValue: string | null;
  faceStsLocValue: string | null;
  faceProbExifValue: string | null;
  fdszValue: string | null;
  fdszRaValue: string | null;
  useParameterFdszRaForExif: boolean;
  onToggleFdszRaExifSource: () => void;
  nsProbValue: string | null;
  aeTargetValue: string | null;
  cwrLowBoundValue: string | null;
  cwrHighBoundValue: string | null;
  normalTargetSource: NormalTargetFormulaSource;
  normalTargetParameterValues: NormalTargetParameterValues;
  oeSysValue: string | null;
  targetValue: string | null;
  fddrValue: string | null;
  fddrRaValue: string | null;
  drValue: string | null;
  fdThValue: string | null;
  fdMinThValue: string | null;
  oethValue: string | null;
  sourceDraftText?: string | null;
  sourceInitialText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  collapsedIds: string[];
  onCollapsedIdsChange: (next: string[]) => void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}) {
  const faceCollapsedIds = useMemo(() => sanitiseFaceMetricCollapsed(collapsedIds), [collapsedIds]);
  const collapsed = new Set(faceCollapsedIds);
  const [editableSource, setEditableSource] = useState(source);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");

  useEffect(() => {
    if (!source || !sourceDraftText) {
      setEditableSource(source);
      return;
    }
    let next = source;
    const tableKeys: FaceFbtTableKey[] = ["fdTh", "nsFdTh", "fdMinTh", "nsFdMinTh", "oeth", "nsOeth"];
    for (const tableKey of tableKeys) {
      for (const field of source[tableKey].fields) {
        const value = sourceFieldToken(sourceDraftText, field, source.fields);
        if (value !== null && value !== field.value) next = updateFaceFbtSourceField(next, tableKey, field, value);
      }
    }
    for (const axisKey of ["faceProb", "fddrRa", "fdszRa"] as const) {
      for (const field of source[axisKey].fields) {
        const value = sourceFieldToken(sourceDraftText, field, source.fields);
        if (value !== null && value !== field.value) next = updateFaceFbtFaceProbSourceField(next, axisKey, field, value);
      }
    }
    for (const axisKey of ["faceStsSize", "faceStsLoc"] as const) {
      for (const field of source[axisKey].fields) {
        const value = sourceFieldToken(sourceDraftText, field, source.fields);
        if (value !== null && value !== field.value) next = updateFaceFbtProbabilityAxisField(next, axisKey, field, value);
      }
    }
    setEditableSource(previewFaceCwrBoundsFromDraft(next, sourceDraftText));
  }, [source, sourceDraftText]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);

  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);
  const currentSource = editableSource ?? source;
  const historicalSourceText = sourceInitialText ?? "";
  const savedSourceText = sourceSavedText ?? "";
  const currentSourceText = sourceDraftText ?? "";
  const bv = parseFiniteNumber(bvValue);
  const dr = parseFiniteNumber(drValue);
  const cwv = parseFiniteNumber(cwvValue);
  const fdy = parseFiniteNumber(fdyValue);
  const faceProb = parseFiniteNumber(faceProbValue);
  const nsProb = parseFiniteNumber(nsProbValue);
  const normalFormula = calculateNormalTargetFormula(normalTargetSource);
  const parameterNormalFormula = calculateParameterNormalTargetFormula(normalTargetParameterValues);
  const exifNormalTarget = normalFormula.finalTarget;
  const parameterNormalTarget = parameterNormalFormula.finalTarget;
  const aeTarget = parseFiniteNumber(aeTargetValue);
  const exifCwrLowBound = parseFiniteNumber(cwrLowBoundValue);
  const exifCwrHighBound = parseFiniteNumber(cwrHighBoundValue);
  const oeSys = parseFiniteNumber(oeSysValue);
  const exifThreshold = parseFiniteNumber(targetValue);
  const {
    fddrRa, faceWeight, exifWeight, oethInterpolated, nsOethInterpolated, fdMinThInterpolated,
    nsFdMinThInterpolated, fdThInterpolated, nsFdThInterpolated, computedOeth,
    computedFdMinTh, computedFdTh, faceOeTar, pureTarget, computedFaceTarget,
    thresholdValue, faceTarget, backSceneTarget, exifTarget, exifBackSceneTarget,
    rawBackSceneTarget, rawExifBackSceneTarget, lowLimit, highLimit, exifLowLimit, exifHighLimit,
  } = calculateFaceTargetMetrics(currentSource, {
    bv, dr, cwv, fdy, faceProb, nsProb, exifNormalTarget, parameterNormalTarget, oeSys, aeTarget, exifCwrLowBound, exifCwrHighBound,
    faceStsSize: parseFiniteNumber(faceStsSizeValue),
    faceStsLoc: parseFiniteNumber(faceStsLocValue),
    fddr: parseFiniteNumber(fddrValue),
    fdsz: parseFiniteNumber(fdszValue),
    exifFdszRa: parseFiniteNumber(fdszRaValue),
    useParameterFdszRaForExif,
    exifThreshold, fltMode,
  });
  const exifFaceTarget = exifTarget;
  const faceProbHeatmapPoints = useMemo<FaceAxisHeatmapPoint[]>(
    () => imageHeatmapPoints.flatMap(({ path, faceProb: value }) => Number.isFinite(value) ? [{ path, value }] : []),
    [imageHeatmapPoints],
  );
  const fdszHeatmapPoints = useMemo<FaceAxisHeatmapPoint[]>(
    () => imageHeatmapPoints.flatMap(({ path, faceSz: value }) => Number.isFinite(value) ? [{ path, value }] : []),
    [imageHeatmapPoints],
  );
  const fddrHeatmapPoints = useMemo<FaceAxisHeatmapPoint[]>(
    () => imageHeatmapPoints.flatMap(({ path, fddr: value }) => Number.isFinite(value) ? [{ path, value }] : []),
    [imageHeatmapPoints],
  );
  const setCardExpanded = (cardId: FaceMetricCardId, expanded: boolean) => {
    const next = new Set(collapsed);
    if (expanded) {
      next.delete(cardId);
    } else {
      next.add(cardId);
    }
    onCollapsedIdsChange(FACE_METRIC_CARD_ORDER.filter((id) => next.has(id)));
  };

  const handledFaceFocusKey = useRef<number | null>(null);
  useEffect(() => {
    const target = faceTableCellFromLabel(focusTarget?.label);
    if (!active || !target || target.tab !== (fltMode ? "Face_FLT" : "Face") || !currentSource?.[target.tableKey]) return;
    if (handledFaceFocusKey.current === focusTarget?.key) return;
    const groupId = FACE_TABLE_GROUP_BY_KEY[target.tableKey];
    if (collapsed.has(groupId)) {
      setCardExpanded(groupId, true);
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const cell = document.getElementById(faceTableCellDomId(focusTarget!.label));
      if (!cell) return;
      cell.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      const input = cell.querySelector("input");
      input?.focus({ preventScroll: true });
      input?.select();
      handledFaceFocusKey.current = focusTarget!.key;
      onFocusHandled?.(focusTarget!.key);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, collapsedIds, currentSource, fltMode, focusTarget, onFocusHandled]);

  const previewCell = (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    const partner = target.kind === "value" ? faceSyncPartner(tableKey) : null;
    const syncKey = faceSyncModeKey(fltMode ? "Face_FLT" : "Face", tableKey);
    const syncEnabled = Boolean(partner && syncKey && useIsp6sVisualStore.getState().visual.chart_face_sync_modes?.[syncKey]);
    setEditableSource((current) => {
      if (!current) return current;
      const next = previewFaceFbtSourceTarget(current, tableKey, target, trimmed);
      return syncEnabled && partner && getFaceBvDrTargetField(next[partner], target)
        ? previewFaceFbtSourceTarget(next, partner, target, trimmed)
        : next;
    });
  };

  const updateCell = (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const table = editableSource[tableKey];
    const field = getFaceBvDrTargetField(table, target);
    if (!field) return false;
    const partner = target.kind === "value" ? faceSyncPartner(tableKey) : null;
    const syncKey = faceSyncModeKey(fltMode ? "Face_FLT" : "Face", tableKey);
    const syncEnabled = Boolean(partner && syncKey && useIsp6sVisualStore.getState().visual.chart_face_sync_modes?.[syncKey]);
    const partnerField = syncEnabled && partner ? getFaceBvDrTargetField(editableSource[partner], target) : null;
    if (syncEnabled && !partnerField) return false;
    let nextText = replaceSourceFieldInSourceText(sourceDraftTextRef.current, editableSource.fields, field, trimmed);
    if (nextText === null) return false;
    let nextSource = updateFaceFbtSourceField(editableSource, tableKey, field, trimmed);
    if (partner && partnerField && partnerField.value !== trimmed) {
      const syncedText = replaceSourceFieldInSourceText(nextText, nextSource.fields, partnerField, trimmed);
      if (syncedText === null) return false;
      nextText = syncedText;
      nextSource = updateFaceFbtSourceField(nextSource, partner, partnerField, trimmed);
    }
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource(nextSource);
    return true;
  };


  const previewFaceAxisCell = (sourceKey: "faceProb" | "fddrRa" | "fdszRa", target: FaceProbCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    setEditableSource((current) => current ? previewFaceFbtFaceProbSourceTarget(current, sourceKey, target, trimmed) : current);
  };

  const updateFaceAxisCell = (sourceKey: "faceProb" | "fddrRa" | "fdszRa", target: FaceProbCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const field = getFaceProbTargetField(editableSource[sourceKey], target);
    if (!field) return false;
    const sourceFieldValue = sourceFieldToken(sourceDraftTextRef.current, field, editableSource.fields);
    if (sourceFieldValue === trimmed) return true;
    const sourceField = sourceFieldValue === null ? field : { ...field, value: sourceFieldValue };
    const nextText = replaceSourceFieldInSourceText(sourceDraftTextRef.current, editableSource.fields, sourceField, trimmed);
    if (nextText === null) return false;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateFaceFbtFaceProbSourceField(current, sourceKey, field, trimmed) : current);
    return true;
  };

  const previewFaceProbabilityAxisField = (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    // Persist each valid input keystroke into the shared draft. This makes the
    // card save action react while editing, instead of waiting for blur/commit.
    updateFaceProbabilityAxisField(axisKey, field, trimmed);
  };

  const updateFaceProbabilityAxisField = (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const sourceFieldValue = sourceFieldToken(sourceDraftTextRef.current, field, editableSource.fields);
    if (sourceFieldValue === trimmed) return true;
    const sourceField = sourceFieldValue === null ? field : { ...field, value: sourceFieldValue };
    const nextText = replaceSourceFieldInSourceText(sourceDraftTextRef.current, editableSource.fields, sourceField, trimmed);
    if (nextText === null) return false;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateFaceFbtProbabilityAxisField(current, axisKey, field, trimmed) : current);
    return true;
  };

  const fbtTargetExpanded = !collapsed.has("fbtTarget");
  const normalTargetExpanded = !collapsed.has("normalTarget");
  const fbtThExpanded = !collapsed.has("fbtTh");
  const fdThGroupExpanded = !collapsed.has("fdThGroup");
  const fdMinThGroupExpanded = !collapsed.has("fdMinThGroup");
  const oethGroupExpanded = !collapsed.has("oethGroup");
  const thresholdTitle = fltMode ? "FLT_TH" : "FBT_TH";
  const targetKey = fltMode ? FACE_FLT_TARGET_KEY : FACE_FBT_TARGET_KEY;
  const linkTargetTitle = fltMode ? "Face Link Target" : "Back Scene Target";
  const linkTargetFormulaKey = fltMode ? "faceLinkTargetFormula" : "backSceneTargetFormula";
  const linkTargetFormulaExpanded = !collapsed.has(linkTargetFormulaKey);
  const linkTargetFormulaId = `chart-face-${linkTargetFormulaKey}`;
  const thresholdFormulaId = `chart-face-${thresholdTitle.toLowerCase()}`;
  const lowBoundField = currentSource?.cwrBounds?.fields.find((field) => field.path === FACE_CWR_LOW_BOUND_PATH);
  const highBoundField = currentSource?.cwrBounds?.fields.find((field) => field.path === FACE_CWR_HIGH_BOUND_PATH);

  return (
    <div style={faceTabGridStyle}>
      <section style={faceTargetCardStyle}>
        <div style={faceCardHeaderBarStyle}>
          <div style={faceMetricGroupTitleStyle}>
            <span style={thresholdTitleStyle}>{linkTargetTitle}</span>
            <span style={faceMetricSourceStyle}>EXIF: <strong style={faceFormulaCalculationResultStyle}>{formatRoundedNumber(exifBackSceneTarget)}</strong></span>
          </div>
          <div className="face-target-header-actions" style={faceCardHeaderActionsStyle}>
            <strong style={faceFormulaResultStyle}>{formatOneDecimalNumber(backSceneTarget)}</strong>
            <button
              type="button"
              style={sourceButtonStyle(true)}
              title={`${linkTargetFormulaExpanded ? "折叠" : "展开"} ${linkTargetTitle} 公式`}
              aria-label={`${linkTargetFormulaExpanded ? "折叠" : "展开"} ${linkTargetTitle} 公式`}
              aria-expanded={linkTargetFormulaExpanded}
              aria-controls={linkTargetFormulaId}
              onClick={() => setCardExpanded(linkTargetFormulaKey, !linkTargetFormulaExpanded)}
            >
              {linkTargetFormulaExpanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
            </button>
          </div>
        </div>
          {linkTargetFormulaExpanded && <div id={linkTargetFormulaId} style={faceFormulaRowStyle}>
            {fltMode ? <FaceLinkFormula
              exif={{ faceTarget: exifTarget, weight: exifWeight, normalTarget: exifNormalTarget, aeTarget,
                faceTargetSource: "CWV(EXIF) × AE_TAG_FLT_TARGET(EXIF) / AE_TAG_FLT_FDY(EXIF)",
                lowBound: exifCwrLowBound, highBound: exifCwrHighBound,
                rawTarget: rawExifBackSceneTarget, lowLimit: exifLowLimit, highLimit: exifHighLimit, result: exifBackSceneTarget,
                lowBoundSource: `EXIF · ${FACE_CWR_LOW_BOUND_KEY}`, highBoundSource: `EXIF · ${FACE_CWR_HIGH_BOUND_KEY}`,
                normalTargetSource: "Normal Target · Cal_final_tar(EXIF)",
                weightSource: useParameterFdszRaForExif ? FACE_FLT_FDSZ_SOURCE : `EXIF · ${FACE_FLT_FDSZ_RA_KEY}`,
              }}
              parameter={{ faceTarget, weight: faceWeight, normalTarget: parameterNormalTarget, aeTarget,
                faceTargetSource: "CWV(EXIF) × FLT_TH(AE.cpp) / AE_TAG_FLT_FDY(EXIF)",
                lowBound: currentSource?.cwrBounds?.low ?? NaN, highBound: currentSource?.cwrBounds?.high ?? NaN,
                rawTarget: rawBackSceneTarget, lowLimit, highLimit, result: backSceneTarget,
                lowBoundSource: `AE.cpp · ${FACE_CWR_LOW_BOUND_PATH}`, highBoundSource: `AE.cpp · ${FACE_CWR_HIGH_BOUND_PATH}`,
                normalTargetSource: "Normal Target · Cal_final_tar(AE.cpp)", weightSource: FACE_FLT_FDSZ_SOURCE,
              }}
              lowBoundPath={FACE_CWR_LOW_BOUND_PATH} highBoundPath={FACE_CWR_HIGH_BOUND_PATH}
              onJumpToLow={onSourceJump && lowBoundField && lowBoundField.line > 0
                ? () => jumpToFaceCwrBoundSource(onSourceJump, currentSource, FACE_CWR_LOW_BOUND_PATH, sourceDraftTextRef.current) : undefined}
              onJumpToHigh={onSourceJump && highBoundField && highBoundField.line > 0
                ? () => jumpToFaceCwrBoundSource(onSourceJump, currentSource, FACE_CWR_HIGH_BOUND_PATH, sourceDraftTextRef.current) : undefined}
            /> : <BackSceneTargetFormula
              exifTarget={exifTarget} parameterTarget={faceTarget}
              exifWeight={exifWeight} parameterWeight={faceWeight}
              exifNormalTarget={exifNormalTarget} parameterNormalTarget={parameterNormalTarget}
              exifResult={rawExifBackSceneTarget} parameterResult={rawBackSceneTarget}
              exifNormalTargetSource="Normal Target · Cal_final_tar(EXIF)"
              parameterNormalTargetSource="Normal Target · Cal_final_tar(AE.cpp)" />}
          </div>}
          <FaceDerivedTargetCard
            title={fltMode ? "FLT Target" : "FBT Target"}
            exifResult={exifFaceTarget}
            parameterResult={faceTarget}
            expanded={fbtTargetExpanded}
            onExpandedChange={(expanded) => setCardExpanded("fbtTarget", expanded)}
          >
            <FaceTargetFormula title={fltMode ? "FLT Target" : "FBT Target"}
              cwv={cwv} fdy={fdy} exifThreshold={exifThreshold} parameterThreshold={thresholdValue}
              exifResult={exifFaceTarget} parameterResult={faceTarget} targetKey={targetKey} thresholdTitle={thresholdTitle}
              cwvSourceKey={cwvSourceKey} />
          </FaceDerivedTargetCard>
          <FaceDerivedTargetCard
            title="Normal Target"
            exifResult={normalFormula.finalTarget}
            parameterResult={parameterNormalFormula.finalTarget}
            expanded={normalTargetExpanded}
            onExpandedChange={(expanded) => setCardExpanded("normalTarget", expanded)}
          >
            <NormalTargetFormula exif={normalFormula} parameter={parameterNormalFormula} />
          </FaceDerivedTargetCard>
          <div style={faceProbMetricGridStyle}>
            {fltMode && (
              <FaceFdszTableCard
                source={currentSource?.fdszRa ?? null}
                fdszValue={fdszValue}
                fdszRaValue={fdszRaValue}
                useParameterFdszRaForExif={useParameterFdszRaForExif}
                onToggleExifSource={onToggleFdszRaExifSource}
                editable={canEdit}
                heatmapPoints={fdszHeatmapPoints}
                onSelectHeatmapImages={onSelectHeatmapImages}
                heatmapLoading={heatmapLoading}
                heatmapFailed={heatmapFailed}
                onHeatmapRequest={onHeatmapRequest}
                onCellPreview={(target, value) => previewFaceAxisCell("fdszRa", target, value)}
                onCellCommit={(target, value) => updateFaceAxisCell("fdszRa", target, value)}
                onSourceJump={onSourceJump}
                sourceInitialText={historicalSourceText}
                sourceDraftText={currentSourceText}
                sourceSavedText={savedSourceText}
                onSaveSourceDraft={onSaveSourceDraft}
              />
            )}
            {!fltMode && (
              <FaceProbTableCard
                source={currentSource?.faceProb ?? null}
                exifValue={faceProbExifValue}
                bv={bv}
                faceStsSize={parseFiniteNumber(faceStsSizeValue)}
                faceStsLoc={parseFiniteNumber(faceStsLocValue)}
                faceStsSizeAxis={currentSource?.faceStsSize ?? null}
                faceStsLocAxis={currentSource?.faceStsLoc ?? null}
                faceProbability={faceWeight}
                editable={canEdit}
                heatmapPoints={faceProbHeatmapPoints}
                onSelectHeatmapImages={onSelectHeatmapImages}
                heatmapLoading={heatmapLoading}
                heatmapFailed={heatmapFailed}
                onHeatmapRequest={onHeatmapRequest}
                onCellPreview={(target, value) => previewFaceAxisCell("faceProb", target, value)}
                onCellCommit={(target, value) => updateFaceAxisCell("faceProb", target, value)}
                onProbabilityAxisPreview={previewFaceProbabilityAxisField}
                onProbabilityAxisCommit={updateFaceProbabilityAxisField}
                onSourceJump={onSourceJump}
                sourceInitialText={historicalSourceText}
                sourceDraftText={currentSourceText}
                sourceSavedText={savedSourceText}
                onSaveSourceDraft={onSaveSourceDraft}
              />
            )}
          </div>
      </section>

      <section style={faceThresholdWithFddrCardStyle}>
        <div style={faceCardHeaderBarStyle}>
          <div style={faceMetricGroupTitleStyle}>
            <span style={thresholdTitleStyle}>{thresholdTitle}</span>
            <span style={faceMetricSourceStyle}>{targetKey}: {targetValue ?? "-"}</span>
          </div>
          <div className="face-target-header-actions" style={faceCardHeaderActionsStyle}>
            <strong style={faceFormulaResultStyle}>
              {formatOneDecimalNumber(computedFaceTarget)}
            </strong>
            <button
              type="button"
              style={sourceButtonStyle(true)}
              title={fbtThExpanded ? `Collapse ${thresholdTitle}` : `Expand ${thresholdTitle}`}
              aria-label={fbtThExpanded ? `Collapse ${thresholdTitle}` : `Expand ${thresholdTitle}`}
              aria-expanded={fbtThExpanded}
              aria-controls={thresholdFormulaId}
              onClick={() => setCardExpanded("fbtTh", !fbtThExpanded)}
            >
              {fbtThExpanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {fbtThExpanded && (
          <div id={thresholdFormulaId} style={faceFormulaRowStyle}>
            <div style={faceFormulaTextStackStyle}>
              <span>
                OETH <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(computedOeth)}</strong>
                {" / "}FDMINTH <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(computedFdMinTh)}</strong>
                {" / "}FDTH <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(computedFdTh)}</strong>
              </span>
              <span style={faceFormulaSubstitutionStyle}>
                FaceOE_TAR = OETH × FDTH / OE_SYS = {formatComputedNumber(computedOeth)} × {formatComputedNumber(computedFdTh)} / {formatComputedNumber(oeSys)} ={" "}
                <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(faceOeTar)}</strong>
              </span>
              <span style={faceFormulaSubstitutionStyle}>
                PURE_TARGET = clamp(FaceOE_TAR, min(FDMINTH, FDTH), max(FDMINTH, FDTH)) ={" "}
                clamp({formatComputedNumber(faceOeTar)}, {formatComputedNumber(Math.min(computedFdMinTh, computedFdTh))}, {formatComputedNumber(Math.max(computedFdMinTh, computedFdTh))}) ={" "}
                <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(pureTarget)}</strong>
              </span>
              <span style={faceFormulaSubstitutionStyle}>
                {thresholdTitle}({fltMode ? "FLT_TARGET" : "FBT_TARGET"}) = PURE_TARGET × FDDR_RA / 1024 ={" "}
                {formatComputedNumber(pureTarget)} × {formatOneDecimalNumber(fddrRa)} / 1024 ={" "}
                <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(computedFaceTarget)}</strong>
              </span>
            </div>
          </div>
        )}
          <FaceFddrTableCard
              embedded
              source={currentSource?.fddrRa ?? null}
              fltMode={fltMode}
              fddrValue={fddrValue}
              fddrRaValue={fddrRaValue}
              editable={canEdit}
              heatmapPoints={fddrHeatmapPoints}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={heatmapFailed}
              onHeatmapRequest={onHeatmapRequest}
              onCellPreview={(target, value) => previewFaceAxisCell("fddrRa", target, value)}
              onCellCommit={(target, value) => updateFaceAxisCell("fddrRa", target, value)}
              onSourceJump={onSourceJump}
              sourceInitialText={historicalSourceText}
              sourceDraftText={currentSourceText}
              sourceSavedText={savedSourceText}
              onSaveSourceDraft={onSaveSourceDraft}
            />
      </section>

      <div style={faceFbtGroupStackStyle}>
            <FaceFbtTableGroup
              cardId="fdThGroup"
              faceTab={fltMode ? "Face_FLT" : "Face"}
              imageHeatmapPoints={imageHeatmapPoints}
              currentImagePath={currentImagePath}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={heatmapFailed}
              onHeatmapRequest={onHeatmapRequest}
              title="FDTH"
              tables={[
                { tableKey: "fdTh", title: "fd_th_tbl", source: currentSource?.fdTh ?? null, result: fdThInterpolated },
                { tableKey: "nsFdTh", title: "ns_fd_th_tbl", source: currentSource?.nsFdTh ?? null, result: nsFdThInterpolated },
              ]}
              metricLabel="FDTH"
              sourceKey={fltMode ? FACE_FLT_FDTH_KEY : FACE_FBT_FDTH_KEY}
              sourceValue={fdThValue}
              secondarySource={{ key: NS_PROB_KEY, value: nsProbValue }}
              showImageCoordinates
              computedValue={computedFdTh}
              normalTableValue={fdThInterpolated}
              nsTableValue={nsFdThInterpolated}
              nsProb={nsProb}
              bv={bv}
              dr={dr}
              expanded={fdThGroupExpanded}
              editable={canEdit}
              onExpandedChange={(expanded) => setCardExpanded("fdThGroup", expanded)}
              onCellPreview={previewCell}
              onCellCommit={updateCell}
              onSourceJump={onSourceJump}
              sourceInitialText={historicalSourceText}
              sourceDraftText={currentSourceText}
              sourceSavedText={savedSourceText}
              onSaveSourceDraft={onSaveSourceDraft}
            />
            <FaceFbtTableGroup
              cardId="fdMinThGroup"
              faceTab={fltMode ? "Face_FLT" : "Face"}
              imageHeatmapPoints={imageHeatmapPoints}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={heatmapFailed}
              onHeatmapRequest={onHeatmapRequest}
              title="FDMINTH"
              tables={[
                { tableKey: "fdMinTh", title: "fd_minth_tbl", source: currentSource?.fdMinTh ?? null, result: fdMinThInterpolated },
                { tableKey: "nsFdMinTh", title: "ns_fd_minth_tbl", source: currentSource?.nsFdMinTh ?? null, result: nsFdMinThInterpolated },
              ]}
              metricLabel="FDMINTH"
              sourceKey={fltMode ? FACE_FLT_FDMINTH_KEY : FACE_FBT_FDMINTH_KEY}
              sourceValue={fdMinThValue}
              secondarySource={{ key: NS_PROB_KEY, value: nsProbValue }}
              showImageCoordinates
              computedValue={computedFdMinTh}
              normalTableValue={fdMinThInterpolated}
              nsTableValue={nsFdMinThInterpolated}
              nsProb={nsProb}
              bv={bv}
              dr={dr}
              expanded={fdMinThGroupExpanded}
              editable={canEdit}
              onExpandedChange={(expanded) => setCardExpanded("fdMinThGroup", expanded)}
              onCellPreview={previewCell}
              onCellCommit={updateCell}
              onSourceJump={onSourceJump}
              sourceInitialText={historicalSourceText}
              sourceDraftText={currentSourceText}
              sourceSavedText={savedSourceText}
              onSaveSourceDraft={onSaveSourceDraft}
            />
            <FaceFbtTableGroup
              cardId="oethGroup"
              faceTab={fltMode ? "Face_FLT" : "Face"}
              imageHeatmapPoints={imageHeatmapPoints}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={heatmapFailed}
              onHeatmapRequest={onHeatmapRequest}
              title="OETH"
              tables={[
                { tableKey: "oeth", title: "fd_oeth_tbl", source: currentSource?.oeth ?? null, result: oethInterpolated },
                { tableKey: "nsOeth", title: "ns_fd_oeth_tbl", source: currentSource?.nsOeth ?? null, result: nsOethInterpolated },
              ]}
              metricLabel="OETH"
              sourceKey={fltMode ? FACE_FLT_OETH_KEY : FACE_FBT_OETH_KEY}
              sourceValue={oethValue}
              computedValue={computedOeth}
              normalTableValue={oethInterpolated}
              nsTableValue={nsOethInterpolated}
              nsProb={nsProb}
              bv={bv}
              dr={dr}
              expanded={oethGroupExpanded}
              editable={canEdit}
              onExpandedChange={(expanded) => setCardExpanded("oethGroup", expanded)}
              onCellPreview={previewCell}
              onCellCommit={updateCell}
              onSourceJump={onSourceJump}
              sourceInitialText={historicalSourceText}
              sourceDraftText={currentSourceText}
              sourceSavedText={savedSourceText}
              onSaveSourceDraft={onSaveSourceDraft}
            />
      </div>
    </div>
  );
}

function jumpToFaceAxisCellSource(
  onSourceJump: ((label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void) | undefined,
  label: string,
  source: FaceProbSource | null,
  field: FieldEntry,
  value: string,
) {
  if (!onSourceJump || !source) return;
  const ordinal = orderedSourceFieldsOnLine(source.fields, field.line)
    .findIndex((item) => sameFieldEntry(item, field));
  onSourceJump(label, {
    paths: [field.path],
    jump_to: "first",
    highlight: "ranges",
  }, {
    selection: { line: field.line, value, ordinal },
  });
}

function FaceProbabilityCurveChart({
  title, axisLabel, currentLabel, currentValue, x0, x1, y0, y1, result,
}: {
  title: string;
  axisLabel: string;
  currentLabel: string;
  currentValue: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  result: number;
}) {
  const width = 520;
  const height = 344;
  const left = 42;
  const right = 22;
  const top = 20;
  // Reserve enough room for endpoint tick labels; the current coordinate is
  // drawn inside the plot with a background stroke so it remains legible.
  const bottom = 29;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const isSzAxis = axisLabel === "sz";
  // Keep the real values for interpolation, but reserve visual margins so the
  // two endpoint markers remain readable even when their numeric range is tiny.
  const endpointStartRatio = isSzAxis ? 0.20 : 0.14;
  const endpointEndRatio = isSzAxis ? 0.80 : 0.86;
  const endpointStartX = left + plotW * endpointStartRatio;
  const endpointEndX = left + plotW * endpointEndRatio;
  const x = (value: number) => {
    if (value === 0) return left;
    if (!Number.isFinite(value) || !Number.isFinite(x0) || !Number.isFinite(x1) || x0 === x1) return left;
    const ratio = (value - x0) / (x1 - x0);
    return clamp(endpointStartX + ratio * (endpointEndX - endpointStartX), left + 4, width - right - 4);
  };
  const maxY = Math.max(1024, y0, y1, result, 1) * 1.24;
  const y = (value: number) => top + (1 - value / maxY) * plotH;
  const current = Number.isFinite(currentValue) && Number.isFinite(x0) && Number.isFinite(x1)
    ? interpolateFaceProbabilityAxis({ x0, x1, fields: [] }, currentValue, y0, y1) : NaN;
  const axisY = height - bottom;
  const axisRight = width - right;
  const currentX = x(currentValue);
  const currentY = Number.isFinite(current) ? y(current) : axisY;
  const xAxisTitleWidth = axisLabel.length * 8 + 12;
  const currentGuideX = currentX >= axisRight - xAxisTitleWidth - 8 ? currentX - 32 : currentX;
  const probabilityLabel = `P:${formatOneDecimalNumber(current)}`;
  const probabilityLabelWidth = Math.max(64, probabilityLabel.length * 9.2);
  const probabilityLabelX = clamp(currentGuideX, left + probabilityLabelWidth / 2 + 6, axisRight - probabilityLabelWidth / 2 - 6);
  const probabilityLabelY = clamp(currentY - 18, top + 20, axisY - 34);
  const currentAxisText = `${currentLabel}:${formatComputedNumber(currentValue)}`;
  const currentAxisTextWidth = Math.max(64, currentAxisText.length * 8.8);
  const currentLabelX = clamp(currentGuideX, left + currentAxisTextWidth / 2 + 6, axisRight - currentAxisTextWidth / 2 - 6);
  const currentLabelY = axisY - 10;
  const chartStyle: CSSProperties = { ...chartSvgStyle, minHeight: 0, maxWidth: "none", width: "100%", height: "100%", margin: 0, flex: "1 1 auto" };
  return <div style={faceProbabilityChartWrapStyle}>
  <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet" style={chartStyle} role="img" aria-label={`${title} chart`}>
    <line x1={left} y1={axisY} x2={left} y2={top + 5} style={faceProbabilityAxisLineStyle} />
    <line x1={left} y1={axisY} x2={axisRight + 10} y2={axisY} style={faceProbabilityAxisLineStyle} />
    <path d={`M ${left} ${top - 2} L ${left - 6} ${top + 9} L ${left + 6} ${top + 9} Z`} style={b2dArrowStyle} />
    <path d={`M ${axisRight + 16} ${axisY} L ${axisRight + 5} ${axisY - 6} L ${axisRight + 5} ${axisY + 6} Z`} style={b2dArrowStyle} />
    {Number.isFinite(x0) && Number.isFinite(x1) && Number.isFinite(y0) && Number.isFinite(y1) && <>
      <line x1={left} y1={y(y0)} x2={x(x0)} y2={y(y0)} style={nsProbabilityCurrentGuideLineStyle} />
      <line x1={x(x0)} y1={y(y0)} x2={x(x0)} y2={axisY} style={nsProbabilityCurrentGuideLineStyle} />
      <line x1={left} y1={y(y1)} x2={x(x1)} y2={y(y1)} style={nsProbabilityCurrentGuideLineStyle} />
      <line x1={x(x1)} y1={y(y1)} x2={x(x1)} y2={axisY} style={nsProbabilityCurrentGuideLineStyle} />
      <path d={`M ${x(x0)} ${y(y0)} L ${x(x1)} ${y(y1)}`} style={nsProbabilityCurveStyle} />
      <circle cx={x(x0)} cy={y(y0)} r={3} style={nsProbabilityEndpointPointStyle} />
      <circle cx={x(x1)} cy={y(y1)} r={3} style={nsProbabilityEndpointPointStyle} />
      {Number.isFinite(current) && <>
        <line x1={left} y1={currentY} x2={currentGuideX} y2={currentY} style={nsProbabilityCurrentGuideLineStyle} />
        <line x1={currentGuideX} y1={currentY} x2={currentGuideX} y2={axisY} style={nsProbabilityCurrentGuideLineStyle} />
        <circle cx={currentGuideX} cy={currentY} r={4} style={nsProbabilityCurrentPointStyle} />
        <text x={currentLabelX} y={currentLabelY} textAnchor="middle" style={{ ...nsProbabilityCurrentValueTextStyle, ...faceProbabilityPointTextStyle }}>
          {currentAxisText}
        </text>
        <text x={probabilityLabelX} y={probabilityLabelY} textAnchor="middle" style={{ ...nsProbabilityCurrentValueTextStyle, ...faceProbabilityPointTextStyle, fontSize: 18 }}>
          {probabilityLabel}
        </text>
      </>}
      <text x={x(x0)} y={axisY + 17} textAnchor="middle" style={{ ...chartAxisTextStyle, fontSize: 12 }}>{formatComputedNumber(x0)}</text>
      <text x={x(x1)} y={axisY + 17} textAnchor="middle" style={{ ...chartAxisTextStyle, fontSize: 12 }}>{formatComputedNumber(x1)}</text>
      <text x={axisRight + 4} y={axisY - 9} textAnchor="end" style={{ ...b2dXAxisLabelStyle, fontSize: 13 }}>{axisLabel}</text>
    </>}
  </svg>
  </div>;
}

function FaceProbabilityAxisValuesTable({
  title, axisKey, axis, y0, y1, editable, onPreview, onCommit, onSourceJump,
}: {
  title: string;
  axisKey: "faceStsSize" | "faceStsLoc";
  axis: FaceProbabilityAxis | null;
  y0: number;
  y1: number;
  editable: boolean;
  onPreview?: (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, value: string) => void;
  onCommit?: (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
}) {
  const fields = [axis?.fields[0] ?? null, axis?.fields[1] ?? null];
  const values = [axis?.x0 ?? NaN, axis?.x1 ?? NaN];
  const probabilities = [y0, y1];
  const probabilityLabels = axisKey === "faceStsSize" ? ["sz_small", "sz_big"] : ["loc_near", "loc_far"];
  const sectionTitle = axisKey === "faceStsSize" ? "SZ Prob" : "Loc Prob";
  return <div style={faceProbabilityValuesTableStyle} aria-label={`${title} interpolation values`}>
    <div style={faceProbabilityValuesSectionHeaderStyle} role="heading" aria-level={5}>{sectionTitle}</div>
    <div style={faceProbabilityValuesRowLabelStyle}>{title}</div>
    {fields.map((field, index) => <FaceProbEditableCell
      key={`${title}:x:${index}`}
      value={field?.value ?? formatComputedNumber(values[index])}
      editable={editable && Boolean(field)}
      active={false}
      axisHeader={false}
      ariaLabel={`${title} ${index + 1} x value`}
      onPreview={(value) => { if (field) onPreview?.(axisKey, field, value); }}
      onCommit={(value) => field ? onCommit?.(axisKey, field, value) : false}
      onSourceJump={field && onSourceJump ? (value) => onSourceJump(
        `Face.FaceProb.${title}`,
        { paths: [field.path], jump_to: "first", highlight: "ranges" },
        { selection: { line: field.line, value, ordinal: index } },
      ) : undefined}
    />)}
    <div style={faceProbabilityValuesRowLabelStyle}>Prob</div>
    {probabilities.map((value, index) => <div
      key={`${title}:prob:${index}`}
      aria-label={`${title} interpolated probability ${index + 1}: ${formatOneDecimalNumber(value)}`}
      title={`${probabilityLabels[index]}: ${formatOneDecimalNumber(value)}`}
      style={faceProbabilityValuesReadOnlyStyle}
    >{formatOneDecimalNumber(value)}</div>)}
  </div>;
}

function FaceProbTableCard({
  source,
  exifValue,
  bv,
  faceStsSize,
  faceStsLoc,
  faceStsSizeAxis,
  faceStsLocAxis,
  faceProbability,
  editable,
  heatmapPoints,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  onCellPreview,
  onCellCommit,
  onProbabilityAxisPreview,
  onProbabilityAxisCommit,
  onSourceJump,
  sourceInitialText,
  sourceDraftText,
  sourceSavedText,
  onSaveSourceDraft,
}: {
  source: FaceProbSource | null;
  exifValue: string | null;
  bv: number;
  faceStsSize: number;
  faceStsLoc: number;
  faceStsSizeAxis: FaceProbabilityAxis | null;
  faceStsLocAxis: FaceProbabilityAxis | null;
  faceProbability: number;
  editable: boolean;
  heatmapPoints: FaceAxisHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  onCellPreview?: (target: FaceProbCellTarget, value: string) => void;
  onCellCommit?: (target: FaceProbCellTarget, value: string) => boolean | void;
  onProbabilityAxisPreview?: (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, value: string) => void;
  onProbabilityAxisCommit?: (axisKey: "faceStsSize" | "faceStsLoc", field: FieldEntry, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  sourceInitialText?: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
}) {
  const [tableExpanded, setTableExpanded] = useState(true);
  const [axisMappingExpanded, setAxisMappingExpanded] = useState(true);
  const tableId = "face-prob-table";
  const rows = source?.rows ?? FACE_PROB_TABLE_ROWS.map(({ label, path }) => ({
    label,
    path,
    values: [],
    fields: [],
  }));
  const columnCount = Math.max(1, ...rows.map((row) => row.values.length));
  const bvAxis = rows[0]?.values.map((value) => parseFiniteNumber(value)) ?? [];
  const bvSelection = Number.isFinite(bv) ? boundsForTableAxis(bv, bvAxis) : { points: [] };
  const activeColumns = selectFaceProbActiveColumns(bv, bvAxis, bvSelection.points);
  const interpolatedValues = interpolateFaceProbRows(rows, bvSelection.points);
  const szProb = interpolateFaceProbabilityAxis(faceStsSizeAxis ?? { x0: NaN, x1: NaN, fields: [] }, faceStsSize, interpolatedValues[0], interpolatedValues[1]);
  const locProb = interpolateFaceProbabilityAxis(faceStsLocAxis ?? { x0: NaN, x1: NaN, fields: [] }, faceStsLoc, interpolatedValues[2], interpolatedValues[3]);
  const sourcePaths = FACE_PROB_TABLE_ROWS.map(({ path }) => path);
  const canJumpToSource = Boolean(onSourceJump);
  const canEdit = editable && Boolean(source);
  const tableDirty = faceTableHasUnsavedChanges(source, sourceDraftText, sourceSavedText);
  // The axis fields share one source draft with the other Face parameters. Use
  // the draft/save baseline as the dirty signal so edits remain visible even
  // while the editable source model is reconciling a blur commit.
  const axisMappingDirty = Boolean(sourceDraftText && sourceSavedText && sourceDraftText !== sourceSavedText);
  const { showHeatmap, showHitCounts, updateHeatmapMode } = useChartTableHeatmapMode("Face_faceProb", true);
  const heatmap = useMemo(
    () => showHeatmap && tableExpanded ? faceAxisHeatmapData(source, heatmapPoints) : { counts: [], paths: [], maxCount: 0 },
    [source, heatmapPoints, showHeatmap, tableExpanded],
  );

  return (
    <div style={faceProbTableCardStyle}>
      <div style={faceProbTableHeaderStyle}>
        <div style={faceMetricGroupTitleStyle}>
          <span style={faceProbTableTitleStyle}>FaceProb</span>
          <span style={faceMetricSourceStyle}>
            AE_TAG_FACE_PROB: <strong style={faceFormulaCalculationResultStyle}>{formatRoundedNumber(parseFiniteNumber(exifValue))}</strong>
            <span aria-hidden="true"> | </span>
            bv: <strong style={faceFormulaCalculationResultStyle}>{formatComputedNumber(bv)}</strong>
          </span>
        </div>
        <div className="face-target-header-actions" style={faceProbTableHeaderActionsStyle}>
          <strong style={faceProbTableHeaderResultStyle}>
            {formatOneDecimalNumber(faceProbability)}
          </strong>
          <FaceTableSaveButton dirty={tableDirty} hideWhenClean onSave={onSaveSourceDraft} />
          <button type="button" style={{ ...groupSourceButtonStyle(Boolean(source)), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
            title={showHeatmap
              ? `左键关闭热力图，右键切换${showHitCounts ? "参数值" : "命中数"}`
              : "显示 FaceProb 笛卡尔热力图"}
            aria-label={showHeatmap ? "关闭 FaceProb 笛卡尔热力图" : "显示 FaceProb 笛卡尔热力图"}
            aria-pressed={showHeatmap} disabled={!source}
            onClick={() => { if (!showHeatmap) onHeatmapRequest(); updateHeatmapMode(!showHeatmap, showHitCounts); }}
            onContextMenu={(event) => { if (!showHeatmap) return; event.preventDefault(); updateHeatmapMode(true, !showHitCounts); }}>
            <DataHistogram24Regular className="h-4 w-4" />
          </button>
          <button
          type="button"
          title="跳转到 FaceProb 源码"
          aria-label="跳转到 FaceProb 源码"
          disabled={!canJumpToSource}
          onClick={() => onSourceJump?.("Face.FaceProb", {
            paths: sourcePaths,
            context: 4,
            jump_to: "first",
            highlight: "ranges",
          })}
          style={groupSourceButtonStyle(canJumpToSource)}
        >
          <Code24Regular className="h-4 w-4" />
          </button>
          <FaceAxisTableCollapseButton title="FaceProb" expanded={tableExpanded} tableId={tableId} onToggle={() => setTableExpanded((current) => !current)} />
        </div>
      </div>
      {tableExpanded && <div style={faceProbFormulaStyle}>
        <div><strong>BV 插值结果</strong> (sz_small | sz_big | loc_near | loc_far): {interpolatedValues.map((value, index) => <Fragment key={index}>
          {index > 0 ? " | " : " "}<strong>{formatOneDecimalNumber(value)}</strong>
        </Fragment>)}</div>
        <div><strong>FaceProb</strong> = sz_prob × loc_prob / 1024 = {formatOneDecimalNumber(szProb)} × {formatOneDecimalNumber(locProb)} / 1024 = <strong style={faceFormulaCalculationResultStyle}>{formatOneDecimalNumber(faceProbability)}</strong></div>
      </div>}
      {tableExpanded && <div className="face-probability-curve-grid" style={faceProbabilityCurveGridStyle}>
        <div className="face-probability-axis-tables" style={faceProbabilityAxisTablesStyle}>
          <div style={faceProbabilityAxisTablesHeaderStyle}>
            <span>参数插值结果映射</span>
            <div style={faceCardHeaderActionsStyle}>
              <FaceTableSaveButton dirty={tableDirty || axisMappingDirty} onSave={onSaveSourceDraft} />
              <button
                type="button"
                style={sourceButtonStyle(true)}
                title={axisMappingExpanded ? "折叠概率图表和参数插值结果映射" : "展开概率图表和参数插值结果映射"}
                aria-label={axisMappingExpanded ? "折叠概率图表和参数插值结果映射" : "展开概率图表和参数插值结果映射"}
                aria-expanded={axisMappingExpanded}
                onClick={() => setAxisMappingExpanded((expanded) => !expanded)}
              >
                {axisMappingExpanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {axisMappingExpanded && <div className="face-probability-axis-tables-body" style={faceProbabilityAxisTablesBodyStyle}>
            <FaceProbabilityAxisValuesTable title="SZ_Small2Big" axisKey="faceStsSize" axis={faceStsSizeAxis}
              y0={interpolatedValues[0]} y1={interpolatedValues[1]} editable={canEdit}
              onPreview={onProbabilityAxisPreview} onCommit={onProbabilityAxisCommit} onSourceJump={onSourceJump} />
            <FaceProbabilityAxisValuesTable title="Loc_Near2Far" axisKey="faceStsLoc" axis={faceStsLocAxis}
              y0={interpolatedValues[2]} y1={interpolatedValues[3]} editable={canEdit}
              onPreview={onProbabilityAxisPreview} onCommit={onProbabilityAxisCommit} onSourceJump={onSourceJump} />
          </div>}
        </div>
        <div style={faceProbabilityCurveCardStyle}>
          <div style={faceProbabilityCurveHeaderStyle}>
            <span>SZ Prob</span>
            <span style={faceMetricSourceStyle}>AE_TAG_FACE_STS_SIZE: <strong style={faceFormulaCalculationResultStyle}>{formatComputedNumber(faceStsSize)}</strong></span>
            <strong style={faceProbabilityCurrentResultStyle}>{formatOneDecimalNumber(szProb)}</strong>
          </div>
          {axisMappingExpanded && <FaceProbabilityCurveChart title="SZ Prob" axisLabel="sz" currentLabel="sz" currentValue={faceStsSize}
            x0={faceStsSizeAxis?.x0 ?? NaN} x1={faceStsSizeAxis?.x1 ?? NaN}
            y0={interpolatedValues[0]} y1={interpolatedValues[1]} result={szProb} />}
        </div>
        <div style={faceProbabilityCurveCardStyle}>
          <div style={faceProbabilityCurveHeaderStyle}>
            <span>Loc Prob</span>
            <span style={faceMetricSourceStyle}>AE_TAG_FACE_STS_LOC: <strong style={faceFormulaCalculationResultStyle}>{formatComputedNumber(faceStsLoc)}</strong></span>
            <strong style={faceProbabilityCurrentResultStyle}>{formatOneDecimalNumber(locProb)}</strong>
          </div>
          {axisMappingExpanded && <FaceProbabilityCurveChart title="Loc Prob" axisLabel="loc" currentLabel="loc" currentValue={faceStsLoc}
            x0={faceStsLocAxis?.x0 ?? NaN} x1={faceStsLocAxis?.x1 ?? NaN}
            y0={interpolatedValues[2]} y1={interpolatedValues[3]} result={locProb} />}
        </div>
      </div>}
      {tableExpanded && <div id={tableId} style={faceProbTableBodyStyle}>
        <div style={faceProbTableScrollStyle}>
          <div style={faceProbTableStyle(columnCount, true)}>
            {rows.map((row, rowIndex) => (
              <Fragment key={row.path}>
                {rowIndex === 0 ? (
                  <div style={faceProbTableCornerStyle} title="Prob / BV" aria-label="Prob / BV">
                    <svg aria-hidden="true" focusable="false" viewBox="0 0 100 100" preserveAspectRatio="none" style={faceBvDrCornerDiagonalStyle}>
                      <line x1="0" y1="0" x2="100" y2="100" stroke="var(--colorNeutralStroke1)" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <span style={faceBvDrCornerBvStyle}>Prob</span>
                    <span style={faceBvDrCornerDrStyle}>BV</span>
                  </div>
                ) : <div style={faceProbTableLabelStyle}>{row.label}</div>}
                {Array.from({ length: columnCount }, (_, columnIndex) => {
                  const field = row.fields[columnIndex] ?? null;
                  const value = row.values[columnIndex] ?? "-";
                  const active = activeColumns.has(columnIndex);
                  const target: FaceProbCellTarget = { rowIndex, columnIndex };
                  return <FaceProbEditableCell
                    key={`${row.path}:${columnIndex}`}
                    value={value}
                    editable={canEdit && Boolean(field)}
                    active={active}
                    axisHeader={rowIndex === 0}
                    heatmapStyle={showHeatmap && rowIndex > 0 ? faceAxisHeatCellStyle(heatmap.counts[columnIndex] ?? 0, heatmap.maxCount, active) : undefined}
                    heatmapCount={showHeatmap ? heatmap.counts[columnIndex] : undefined}
                    showHeatmapCount={showHeatmap && showHitCounts && rowIndex > 0}
                    heatmapLoading={heatmapLoading}
                    heatmapFailed={heatmapFailed}
                    onSelectHeatmapImages={showHeatmap && !heatmapLoading && !heatmapFailed
                      ? () => onSelectHeatmapImages?.(heatmap.paths[columnIndex] ?? []) : undefined}
                    historyDelta={sourceFieldDelta(sourceInitialText, field, source?.fields ?? [], value)}
                    ariaLabel={`FaceProb.${row.label}.${columnIndex}${field ? `.${field.path}` : ""}`}
                    onPreview={(nextValue) => onCellPreview?.(target, nextValue)}
                    onCommit={(nextValue) => onCellCommit?.(target, nextValue)}
                    onSourceJump={field && onSourceJump
                      ? (currentValue) => jumpToFaceAxisCellSource(onSourceJump, `Face.FaceProb.${row.label}`, source, field, currentValue)
                      : undefined}
                  />;
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>}
    </div>
  );
}

function FaceFdszTableCard({
  source, fdszValue, fdszRaValue, useParameterFdszRaForExif, onToggleExifSource, editable,
  heatmapPoints, onSelectHeatmapImages, heatmapLoading, heatmapFailed, onHeatmapRequest,
  onCellPreview, onCellCommit, onSourceJump,
  sourceInitialText, sourceDraftText, sourceSavedText, onSaveSourceDraft,
}: {
  source: FaceProbSource | null;
  fdszValue: string | null;
  fdszRaValue: string | null;
  useParameterFdszRaForExif: boolean;
  onToggleExifSource: () => void;
  editable: boolean;
  heatmapPoints: FaceAxisHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  onCellPreview?: (target: FaceProbCellTarget, value: string) => void;
  onCellCommit?: (target: FaceProbCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
  sourceInitialText?: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [tableExpanded, setTableExpanded] = useState(true);
  const tableId = "face-flt-fdsz-ra-table";
  const rows = source?.rows ?? FACE_FLT_FDSZ_TABLE_ROWS.map(({ label, path }) => ({
    label, path, values: [], fields: [],
  }));
  const columnCount = Math.max(1, ...rows.map((row) => row.values.length));
  const faceSz = parseFiniteNumber(fdszValue);
  const { points, result } = selectFaceFddrRa(source, faceSz);
  // 高亮实际参与插值的列；超出表格范围时只命中对应的端点列。
  const activeColumns = new Set(points.map((point) => point.index));
  const tableDirty = faceTableHasUnsavedChanges(source, sourceDraftText, sourceSavedText);
  const { showHeatmap, showHitCounts, updateHeatmapMode } = useChartTableHeatmapMode("Face_FLT_fdszRa", true);
  const heatmap = useMemo(
    () => showHeatmap && tableExpanded ? faceAxisHeatmapData(source, heatmapPoints) : { counts: [], paths: [], maxCount: 0 },
    [source, heatmapPoints, showHeatmap, tableExpanded],
  );

  return (
    <div style={faceProbTableCardStyle}>
      <div style={faceProbTableHeaderStyle}>
        <div style={{ ...faceMetricGroupTitleStyle, flexWrap: "nowrap", overflow: "hidden", padding: 0 }}>
          <span style={thresholdTitleStyle}>FDSZ_RA</span>
          <span style={faceMetricSourceStyle}>
            EXIF: <strong style={faceFormulaCalculationResultStyle}>{formatComputedNumber(parseFiniteNumber(fdszRaValue))}</strong>
          </span>
          <span title={`${FACE_FLT_FDSZ_KEY}: ${fdszValue ?? "-"}`} style={{ ...faceMetricSourceStyle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {FACE_FLT_FDSZ_KEY}: {fdszValue ?? "-"}
          </span>
          <Button type="button" size="small" appearance={useParameterFdszRaForExif ? "secondary" : "subtle"}
            className="min-w-0 max-w-full" aria-pressed={useParameterFdszRaForExif}
            aria-label={`${t("face_fdsz_exif_source")}: ${t(useParameterFdszRaForExif ? "face_fdsz_parameter" : "face_fdsz_keyword")}`}
            title={t("face_fdsz_switch_hint")}
            onClick={onToggleExifSource}
            style={{ ...faceMetricSourceStyle, border: "1px solid var(--colorNeutralStroke2)", borderRadius: 4,
              color: "var(--colorNeutralForeground1)" }}>
            <span className="min-w-0 truncate">
              {useParameterFdszRaForExif
                ? `${t("face_fdsz_parameter")}: ${formatComputedNumber(result)}`
                : `${FACE_FLT_FDSZ_RA_KEY}: ${fdszRaValue ?? "-"}`}
            </span>
          </Button>
        </div>
        <div className="face-target-header-actions" style={faceCardHeaderActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} hideWhenClean onSave={onSaveSourceDraft} />
          <strong style={faceFormulaResultStyle}>{formatOneDecimalNumber(result)}</strong>
          <button type="button" style={{ ...groupSourceButtonStyle(Boolean(source)), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
            title={showHeatmap
              ? `左键关闭热力图，右键切换${showHitCounts ? "参数值" : "命中数"}`
              : "显示 FDSZ_RA 笛卡尔热力图"}
            aria-label={showHeatmap ? "关闭 FDSZ_RA 笛卡尔热力图" : "显示 FDSZ_RA 笛卡尔热力图"}
            aria-pressed={showHeatmap} disabled={!source}
            onClick={() => { if (!showHeatmap) onHeatmapRequest(); updateHeatmapMode(!showHeatmap, showHitCounts); }}
            onContextMenu={(event) => { if (!showHeatmap) return; event.preventDefault(); updateHeatmapMode(true, !showHitCounts); }}>
            <DataHistogram24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
            title="Jump to FDSZ_RA source"
            aria-label="Jump to FDSZ_RA source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("Face_FLT.FDSZ_RA", {
              paths: FACE_FLT_FDSZ_TABLE_ROWS.map(({ path }) => path),
              context: 4, jump_to: "first", highlight: "ranges",
            })}
          ><Code24Regular className="h-4 w-4" /></button>
          <FaceAxisTableCollapseButton title="FDSZ_RA" expanded={tableExpanded} tableId={tableId} onToggle={() => setTableExpanded((current) => !current)} />
        </div>
      </div>
      {tableExpanded && <div id={tableId} style={faceProbTableBodyStyle}>
        <div style={faceProbTableScrollStyle}>
          <div style={faceProbTableStyle(columnCount)}>
            {rows.map((row, rowIndex) => (
              <Fragment key={row.path}>
                <div style={rowIndex === 0 ? faceProbTableAxisLabelStyle : faceProbTableLabelStyle}>{row.label}</div>
                {Array.from({ length: columnCount }, (_, columnIndex) => {
                  const field = row.fields[columnIndex] ?? null;
                  const target: FaceProbCellTarget = { rowIndex, columnIndex };
                  return <FaceProbEditableCell
                    key={`${row.path}:${columnIndex}`}
                    value={row.values[columnIndex] ?? "-"}
                    editable={editable && Boolean(field)}
                    active={activeColumns.has(columnIndex)}
                    axisHeader={rowIndex === 0}
                    heatmapStyle={showHeatmap && rowIndex > 0 ? faceAxisHeatCellStyle(heatmap.counts[columnIndex] ?? 0, heatmap.maxCount, activeColumns.has(columnIndex)) : undefined}
                    heatmapCount={showHeatmap ? heatmap.counts[columnIndex] : undefined}
                    showHeatmapCount={showHeatmap && showHitCounts && rowIndex > 0}
                    heatmapLoading={heatmapLoading}
                    heatmapFailed={heatmapFailed}
                    onSelectHeatmapImages={showHeatmap && !heatmapLoading && !heatmapFailed
                      ? () => onSelectHeatmapImages?.(heatmap.paths[columnIndex] ?? []) : undefined}
                    historyDelta={sourceFieldDelta(sourceInitialText, field, source?.fields ?? [], row.values[columnIndex] ?? "-")}
                    ariaLabel={`Face_FLT.FDSZ_RA.${row.label}.${columnIndex}${field ? `.${field.path}` : ""}`}
                    onPreview={(value) => onCellPreview?.(target, value)}
                    onCommit={(value) => onCellCommit?.(target, value)}
                    onSourceJump={field && onSourceJump
                      ? (currentValue) => jumpToFaceAxisCellSource(
                          onSourceJump, `Face_FLT.FDSZ_RA.${row.label}`, source, field, currentValue,
                        )
                      : undefined}
                  />;
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>}
    </div>
  );
}

function FaceFddrTableCard({
  source, fltMode, fddrValue, fddrRaValue, editable, embedded = false,
  heatmapPoints, onSelectHeatmapImages, heatmapLoading, heatmapFailed, onHeatmapRequest,
  onCellPreview, onCellCommit, onSourceJump,
  sourceInitialText, sourceDraftText, sourceSavedText, onSaveSourceDraft,
}: {
  source: FaceProbSource | null;
  fltMode: boolean;
  fddrValue: string | null;
  fddrRaValue: string | null;
  editable: boolean;
  embedded?: boolean;
  heatmapPoints: FaceAxisHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  onCellPreview?: (target: FaceProbCellTarget, value: string) => void;
  onCellCommit?: (target: FaceProbCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
  sourceInitialText?: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
}) {
  const [tableExpanded, setTableExpanded] = useState(true);
  const tableId = fltMode ? "face-flt-fddr-ra-table" : "face-fddr-ra-table";
  const rows = source?.rows ?? (fltMode ? FACE_FLT_FDDR_TABLE_ROWS : FACE_FDDR_TABLE_ROWS).map(({ label, path }) => ({
    label, path, values: [], fields: [],
  }));
  const columnCount = Math.max(1, ...rows.map((row) => row.values.length));
  const fddr = parseFiniteNumber(fddrValue);
  const { axis, points, result } = selectFaceFddrRa(source, fddr);
  const activeColumns = selectFaceProbActiveColumns(fddr, axis, points);
  const sourcePaths = fltMode
    ? [
        ...Array.from({ length: 16 }, (_, index) => `[0][4][2].${84 + index}`),
        ...Array.from({ length: 16 }, (_, index) => `[0][4][2].${100 + index}`),
      ]
    : FACE_FDDR_TABLE_ROWS.map(({ path }) => path);
  const prefix = fltMode ? "Face_FLT" : "Face";
  const tableDirty = faceTableHasUnsavedChanges(source, sourceDraftText, sourceSavedText);
  const heatmapKey = `${fltMode ? "Face_FLT" : "Face"}_fddrRa`;
  const { showHeatmap, showHitCounts, updateHeatmapMode } = useChartTableHeatmapMode(heatmapKey, true);
  const heatmap = useMemo(
    () => showHeatmap && tableExpanded ? faceAxisHeatmapData(source, heatmapPoints) : { counts: [], paths: [], maxCount: 0 },
    [source, heatmapPoints, showHeatmap, tableExpanded],
  );
  return (
    <section style={embedded ? faceFddrEmbeddedCardStyle : faceFddrCardStyle}>
      <div style={faceFddrHeaderStyle}>
        <div style={faceMetricGroupTitleStyle}>
          <span style={thresholdTitleStyle}>FDDR_RA</span>
          <span style={faceMetricSourceStyle}>
            {fltMode ? FACE_FLT_FDDR_KEY : FACE_FBT_FDDR_KEY}: <strong style={faceFormulaCalculationResultStyle}>{fddrValue ?? "-"}</strong>
            <span aria-hidden="true"> | </span>
            {fltMode ? FACE_FLT_FDDR_RA_KEY : FACE_FBT_FDDR_RA_KEY}: <strong style={faceFormulaCalculationResultStyle}>{fddrRaValue ?? "-"}</strong>
          </span>
        </div>
        <div style={faceCardHeaderActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} hideWhenClean onSave={onSaveSourceDraft} />
          <strong style={faceFormulaResultStyle}>{formatOneDecimalNumber(result)}</strong>
          <button type="button" style={{ ...groupSourceButtonStyle(Boolean(source)), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
            title={showHeatmap
              ? `左键关闭热力图，右键切换${showHitCounts ? "参数值" : "命中数"}`
              : "显示 FDDR_RA 笛卡尔热力图"}
            aria-label={showHeatmap ? "关闭 FDDR_RA 笛卡尔热力图" : "显示 FDDR_RA 笛卡尔热力图"}
            aria-pressed={showHeatmap} disabled={!source}
            onClick={() => { if (!showHeatmap) onHeatmapRequest(); updateHeatmapMode(!showHeatmap, showHitCounts); }}
            onContextMenu={(event) => { if (!showHeatmap) return; event.preventDefault(); updateHeatmapMode(true, !showHitCounts); }}>
            <DataHistogram24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
            title="Jump to FDDR_RA source"
            aria-label="Jump to FDDR_RA source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.(`${prefix}.FDDR_RA`, {
              paths: sourcePaths, context: 4, jump_to: "first", highlight: "ranges",
            })}
          ><Code24Regular className="h-4 w-4" /></button>
          <FaceAxisTableCollapseButton title="FDDR_RA" expanded={tableExpanded} tableId={tableId} onToggle={() => setTableExpanded((current) => !current)} />
        </div>
      </div>
      {tableExpanded && <div id={tableId} style={faceProbTableBodyStyle}>
        <div style={faceProbTableScrollStyle}>
          <div style={faceProbTableStyle(columnCount)}>
            {rows.map((row, rowIndex) => (
              <Fragment key={row.path}>
                <div style={rowIndex === 0 ? faceProbTableAxisLabelStyle : faceProbTableLabelStyle}>{row.label}</div>
                {Array.from({ length: columnCount }, (_, columnIndex) => {
                  const field = row.fields[columnIndex] ?? null;
                  const target: FaceProbCellTarget = { rowIndex, columnIndex };
                  return <FaceProbEditableCell
                    key={`${row.path}:${columnIndex}`}
                    value={row.values[columnIndex] ?? "-"}
                    editable={editable && Boolean(source) && Boolean(field)}
                    active={activeColumns.has(columnIndex)}
                    axisHeader={rowIndex === 0}
                    heatmapStyle={showHeatmap && rowIndex > 0 ? faceAxisHeatCellStyle(heatmap.counts[columnIndex] ?? 0, heatmap.maxCount, activeColumns.has(columnIndex)) : undefined}
                    heatmapCount={showHeatmap ? heatmap.counts[columnIndex] : undefined}
                    showHeatmapCount={showHeatmap && showHitCounts && rowIndex > 0}
                    heatmapLoading={heatmapLoading}
                    heatmapFailed={heatmapFailed}
                    onSelectHeatmapImages={showHeatmap && !heatmapLoading && !heatmapFailed
                      ? () => onSelectHeatmapImages?.(heatmap.paths[columnIndex] ?? []) : undefined}
                    historyDelta={sourceFieldDelta(sourceInitialText, field, source?.fields ?? [], row.values[columnIndex] ?? "-")}
                    ariaLabel={`${prefix}.FDDR_RA.${row.label}.${columnIndex}${field ? `.${field.path}` : ""}`}
                    onPreview={(value) => onCellPreview?.(target, value)}
                    onCommit={(value) => onCellCommit?.(target, value)}
                    onSourceJump={field && onSourceJump
                      ? (currentValue) => jumpToFaceAxisCellSource(
                          onSourceJump, `${prefix}.FDDR_RA.${row.label}`, source, field, currentValue,
                        )
                      : undefined}
                  />;
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>}
    </section>
  );
}

function FaceAxisTableCollapseButton({ title, expanded, tableId, onToggle }: {
  title: string;
  expanded: boolean;
  tableId: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      style={sourceButtonStyle(true)}
      title={`${expanded ? "折叠" : "展开"} ${title} 表格`}
      aria-label={`${expanded ? "折叠" : "展开"} ${title} 表格`}
      aria-expanded={expanded}
      aria-controls={tableId}
      onClick={onToggle}
    >
      {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
    </button>
  );
}

function FaceProbEditableCell({
  value,
  editable,
  active,
  axisHeader = false,
  heatmapStyle,
  heatmapCount,
  showHeatmapCount = false,
  heatmapLoading = false,
  heatmapFailed = false,
  onSelectHeatmapImages,
  historyDelta,
  ariaLabel,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  value: string;
  editable: boolean;
  active: boolean;
  axisHeader?: boolean;
  heatmapStyle?: CSSProperties;
  heatmapCount?: number;
  showHeatmapCount?: boolean;
  heatmapLoading?: boolean;
  heatmapFailed?: boolean;
  onSelectHeatmapImages?: () => void;
  historyDelta?: number;
  ariaLabel: string;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  if (showHeatmapCount) {
    const hitStatus = heatmapLoading ? "统计中" : heatmapFailed ? "读取失败" : `${heatmapCount ?? 0} 张图片命中`;
    return (
      <div
        style={{ ...heatmapStyle, cursor: onSelectHeatmapImages && !heatmapLoading && !heatmapFailed ? "pointer" : "default" }}
        title={hitStatus}
        aria-label={hitStatus}
        onClick={(event) => {
          event.stopPropagation();
          if (!heatmapLoading && !heatmapFailed) onSelectHeatmapImages?.();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (onSourceJump) onSourceJump(value);
        }}
      >
        {heatmapLoading ? "…" : heatmapFailed ? "-" : heatmapCount ?? 0}
      </div>
    );
  }
  return (
    <EditableNumberTableCell
      value={value}
      editable={editable}
      active={active}
      ariaLabel={ariaLabel}
      frameStyle={({ focused }) => editableCellFrameStyle(
        heatmapStyle ?? (axisHeader ? faceProbTableAxisHeaderStyle(active) : faceProbTableValueStyle(active)), focused,
      )}
      inputStyle={({ editable: cellEditable }) => ({
        ...faceProbTableInputStyle(cellEditable),
        ...((axisHeader && active) || historyDelta === undefined || historyDelta === 0 ? {}
          : { color: historyDelta > 0 ? "var(--colorPaletteRedForeground1)" : "var(--colorPaletteBlueForeground2)" }),
      })}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump={Boolean(onSourceJump)}
      commitPreviewedValue
    />
  );
}

function FaceFbtTableGroup({
  cardId,
  faceTab,
  imageHeatmapPoints,
  currentImagePath,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  title,
  tables,
  metricLabel,
  sourceKey,
  sourceValue,
  secondarySource,
  showImageCoordinates,
  computedValue,
  normalTableValue,
  nsTableValue,
  nsProb,
  bv,
  dr,
  expanded,
  editable,
  onExpandedChange,
  onCellPreview,
  onCellCommit,
  onSourceJump,
  sourceInitialText,
  sourceDraftText,
  sourceSavedText,
  onSaveSourceDraft,
}: {
  cardId: FaceMetricCardId;
  faceTab: "Face" | "Face_FLT";
  imageHeatmapPoints: FaceHeatmapPoint[];
  currentImagePath?: string;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  title: string;
  tables: FaceFbtTableItem[];
  metricLabel: string;
  sourceKey: string;
  sourceValue: string | null;
  secondarySource?: { key: string; value: string | null };
  showImageCoordinates?: boolean;
  computedValue: number;
  normalTableValue: number;
  nsTableValue: number;
  nsProb: number;
  bv: number;
  dr: number;
  expanded: boolean;
  editable: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onCellPreview?: (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, value: string) => void;
  onCellCommit?: (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  sourceInitialText?: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
}) {
  return (
    <section id={`face-card-${cardId}`} style={faceFbtGroupCardStyle}>
      <div style={faceCardHeaderBarStyle}>
        <div style={faceMetricGroupTitleStyle}>
          <span style={thresholdTitleStyle}>{title}</span>
          <span style={faceMetricSourceStyle}>
            {sourceKey}: {sourceValue ?? "-"}
            {secondarySource && <> | {secondarySource.key}: {secondarySource.value ?? "-"}</>}
            {showImageCoordinates && <> | bv: {formatComputedNumber(bv)}, DR: {formatComputedNumber(dr)}</>}
          </span>
        </div>
        <div style={faceMetricGroupActionsStyle}>
          <strong style={faceFormulaResultStyle}>
            {formatOneDecimalNumber(computedValue)}
          </strong>
          <button
            type="button"
            style={sourceButtonStyle(true)}
            title={expanded ? `Collapse ${title}` : `Expand ${title}`}
            aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
            onClick={() => onExpandedChange(!expanded)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {expanded && <>
        <FaceMetricBlendFormula
          metricLabel={metricLabel}
          normalTableLabel={tables[0]?.title ?? metricLabel}
          nsTableLabel={tables[1]?.title ?? `ns_${metricLabel.toLowerCase()}`}
          normalTableValue={normalTableValue}
          nsTableValue={nsTableValue}
          nsProb={nsProb}
          result={computedValue}
        />
        <div style={faceDualTableGridStyle}>
          {tables.map((table) => (
            <FaceBvDrTableCard
              key={table.tableKey}
              tableKey={table.tableKey}
              faceTab={faceTab}
              imageHeatmapPoints={imageHeatmapPoints}
              currentImagePath={currentImagePath}
              onSelectHeatmapImages={onSelectHeatmapImages}
              heatmapLoading={heatmapLoading}
              heatmapFailed={heatmapFailed}
              onHeatmapRequest={onHeatmapRequest}
              title={table.title}
              source={table.source}
              bv={bv}
              dr={dr}
              result={table.result}
              editable={editable}
              onCellPreview={onCellPreview}
              onCellCommit={onCellCommit}
              onSourceJump={onSourceJump}
              sourceInitialText={sourceInitialText}
              sourceDraftText={sourceDraftText}
              sourceSavedText={sourceSavedText}
              onSaveSourceDraft={onSaveSourceDraft}
            />
          ))}
        </div>
      </>}
    </section>
  );
}

function FaceMetricBlendFormula({
  metricLabel,
  normalTableLabel,
  nsTableLabel,
  normalTableValue,
  nsTableValue,
  nsProb,
  result,
}: {
  metricLabel: string;
  normalTableLabel: string;
  nsTableLabel: string;
  normalTableValue: number;
  nsTableValue: number;
  nsProb: number;
  result: number;
}) {
  const formulaText = `${metricLabel} = (${normalTableLabel} * (1024 - NS_Prob) + ${nsTableLabel} * NS_Prob) / 1024`;
  const calculationText = `(${formatOneDecimalNumber(normalTableValue)} * (1024 - ${formatComputedNumber(nsProb)}) + ${formatOneDecimalNumber(nsTableValue)} * ${formatComputedNumber(nsProb)}) / 1024 =`;
  const resultText = formatOneDecimalNumber(result);
  const rowRef = useRef<HTMLDivElement>(null);
  const inlineProbeRef = useRef<HTMLDivElement>(null);
  const [wrapped, setWrapped] = useState(false);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const probe = inlineProbeRef.current;
    if (!row || !probe) return;
    const update = () => {
      const style = getComputedStyle(row);
      const availableWidth = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setWrapped(probe.getBoundingClientRect().width > availableWidth + 0.5);
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    observer.observe(probe);
    update();
    return () => observer.disconnect();
  }, [formulaText, calculationText, resultText]);

  return (
    <div ref={rowRef} style={{ ...faceMetricBlendFormulaStyle, columnGap: wrapped ? 16 : 6 }}>
      <span style={faceMetricBlendTermStyle}>{formulaText}</span>
      <span style={faceMetricBlendSubstitutionStyle}>
        {wrapped ? "Calculation:" : "="} {calculationText}{" "}
        <strong style={faceFormulaCalculationResultStyle}>{resultText}</strong>
      </span>
      <div ref={inlineProbeRef} aria-hidden="true" style={faceMetricBlendInlineProbeStyle}>
        <span>{formulaText}</span>
        <span style={faceFormulaSubstitutionStyle}>
          = {calculationText}{" "}
          <strong style={faceFormulaCalculationResultStyle}>{resultText}</strong>
        </span>
      </div>
    </div>
  );
}

function countFaceBvDrHits(source: FaceBvDrTableSource, points: FaceHeatmapPoint[]): number[][] {
  const counts = source.rowHeaders.map(() => source.columnHeaders.map(() => 0));
  for (const { bv, dr } of points) {
    const rows = boundsForTableAxis(bv, source.rowHeaders).points;
    const columns = boundsForTableAxis(dr, source.columnHeaders).points;
    for (const row of rows) {
      for (const column of columns) {
        counts[row.index][column.index] += 1;
      }
    }
  }
  return counts;
}

function faceBvDrHitPaths(
  source: FaceBvDrTableSource,
  points: FaceHeatmapPoint[],
  rowIndex: number,
  columnIndex: number,
): string[] {
  return [...new Set(points.filter(({ bv, dr }) =>
    boundsForTableAxis(bv, source.rowHeaders).points.some((row) => row.index === rowIndex)
    && boundsForTableAxis(dr, source.columnHeaders).points.some((column) => column.index === columnIndex),
  ).map(({ path }) => path))];
}

function faceScatterAxisPosition(value: number, axis: readonly number[]): number {
  const bounds = boundsForTableAxis(value, axis).points;
  return bounds.reduce((position, point) => position + point.index * point.weight, 0);
}

function faceScatterAxisCoordinate(value: number, axis: readonly number[]): number {
  return (faceScatterAxisPosition(value, axis) + 0.5) / Math.max(1, axis.length) * 100;
}

function faceScatterAxisBoundaryValue(boundaryIndex: number, axis: readonly number[]): number {
  if (axis.length === 0) return 0;
  if (boundaryIndex <= 0) return axis[0];
  if (boundaryIndex >= axis.length) {
    const last = axis[axis.length - 1];
    const previous = axis[axis.length - 2];
    return axis.length > 1 ? last + (last - previous) / 2 : last;
  }
  return (axis[boundaryIndex - 1] + axis[boundaryIndex]) / 2;
}

function faceScatterAxisHeaderCoordinate(index: number, axisLength: number): number {
  return (index + 0.5) / Math.max(1, axisLength) * 100;
}

function nearestFaceScatterPoint(
  points: readonly FaceScatterPoint[],
  xPercent: number,
  yPercent: number,
  width: number,
  height: number,
): FaceScatterPoint | null {
  let nearest: FaceScatterPoint | null = null;
  let nearestDistance = 7;
  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index];
    const distance = Math.hypot(
      (point.x - xPercent) * width / 100,
      (point.y - yPercent) * height / 100,
    );
    if (distance < nearestDistance) {
      nearest = point;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function faceAxisHeatmapData(
  source: FaceProbSource | null,
  points: FaceAxisHeatmapPoint[],
): { counts: number[]; paths: string[][]; maxCount: number } {
  const axis = source?.rows[0]?.values.map((value) => parseFiniteNumber(value)) ?? [];
  const paths = axis.map(() => new Set<string>());
  for (const point of points) {
    if (!Number.isFinite(point.value)) continue;
    for (const hit of boundsForTableAxis(point.value, axis).points) paths[hit.index]?.add(point.path);
  }
  const pathLists = paths.map((items) => [...items]);
  const counts = pathLists.map((items) => items.length);
  return { counts, paths: pathLists, maxCount: Math.max(0, ...counts) };
}

function faceAxisHeatCellStyle(count: number, maxCount: number, active: boolean): CSSProperties {
  const strength = maxCount > 0 ? Math.log1p(count) / Math.log1p(maxCount) : 0;
  const heatBackground = count > 0
    ? `color-mix(in srgb, var(--face-heat-high) ${Math.round(20 + strength * 60)}%, var(--face-heat-low))`
    : "var(--colorNeutralBackground2)";
  return {
    ...faceProbTableValueStyle(false),
    minHeight: 24,
    background: active
      ? `color-mix(in srgb, var(--colorBrandBackground2) 24%, ${heatBackground})`
      : heatBackground,
    color: active ? "var(--colorBrandForeground1)" : "var(--face-heat-fg)",
    fontWeight: 700,
    boxShadow: active ? "inset 0 0 0 1px var(--colorBrandStroke1)" : undefined,
  };
}

function FaceBvDrTableCard({
  tableKey,
  faceTab,
  imageHeatmapPoints,
  currentImagePath,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  title,
  source,
  bv,
  dr,
  result,
  editable,
  onCellPreview,
  onCellCommit,
  onSourceJump,
  sourceInitialText,
  sourceDraftText,
  sourceSavedText,
  onSaveSourceDraft,
}: {
  tableKey: FaceFbtTableKey;
  faceTab: "Face" | "Face_FLT";
  imageHeatmapPoints: FaceHeatmapPoint[];
  currentImagePath?: string;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  title: string;
  source: FaceBvDrTableSource | null;
  bv: number;
  dr: number;
  result: number;
  editable: boolean;
  onCellPreview?: (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, value: string) => void;
  onCellCommit?: (tableKey: FaceFbtTableKey, target: FaceBvDrCellTarget, value: string) => boolean | void;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  sourceInitialText?: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSaveSourceDraft?: () => Promise<void>;
}) {
  const patchVis = useIsp6sVisualStore((state) => state.patch);
  const heatmapKey = `${faceTab}_${tableKey}`;
  const { showHeatmap, showHitCounts, showScatter, updateHeatmapMode, updateScatterMode } = useChartTableHeatmapMode(heatmapKey, true);
  const { t } = useTranslation();
  const scatterLayerRef = useRef<HTMLDivElement>(null);
  const scatterCanvasRef = useRef<HTMLCanvasElement>(null);
  const canShowScatter = tableKey === "fdTh" || tableKey === "nsFdTh";
  const syncModes = useIsp6sVisualStore((state) => state.visual.chart_face_sync_modes);
  const syncKey = faceSyncModeKey(faceTab, tableKey);
  const syncEnabled = syncKey ? syncModes?.[syncKey] ?? false : false;
  const eligibleHeatmapPoints = useMemo(
    () => imageHeatmapPoints.filter(({ bv, dr, nsProb }) =>
      Number.isFinite(bv) && Number.isFinite(dr)
      && (!title.startsWith("ns_") || (Number.isFinite(nsProb) && nsProb !== 0))),
    [imageHeatmapPoints, title],
  );
  const heatmapCounts = useMemo(
    () => source && showHeatmap ? countFaceBvDrHits(source, eligibleHeatmapPoints) : [],
    [source, showHeatmap, eligibleHeatmapPoints],
  );
  const maxHeatmapCount = Math.max(0, ...heatmapCounts.flat());
  const scatterPoints = useMemo<FaceScatterPoint[]>(() => source && showScatter && source.columnHeaders.length > 0 && source.rowHeaders.length > 0
    ? eligibleHeatmapPoints.map((point) => ({
      path: point.path,
      x: faceScatterAxisCoordinate(point.dr, source.columnHeaders),
      y: faceScatterAxisCoordinate(point.bv, source.rowHeaders),
      bv: point.bv,
      dr: point.dr,
      selected: point.selected,
      current: point.path === currentImagePath,
    })) : [], [currentImagePath, source, showScatter, eligibleHeatmapPoints]);
  const [hoveredScatterPoint, setHoveredScatterPoint] = useState<typeof scatterPoints[number] | null>(null);
  useEffect(() => {
    if (!showScatter || !scatterPoints.some((point) => point.path === hoveredScatterPoint?.path)) {
      setHoveredScatterPoint(null);
    }
  }, [hoveredScatterPoint?.path, scatterPoints, showScatter]);
  useEffect(() => {
    const layer = scatterLayerRef.current;
    const canvas = scatterCanvasRef.current;
    if (!layer || !canvas || !showScatter) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const ratio = window.devicePixelRatio || 1;
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.strokeStyle = getComputedStyle(canvas).getPropertyValue("--colorBrandForeground1").trim();
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(0, 1);
      context.lineTo(width - 1, 1);
      context.moveTo(1, 0);
      context.lineTo(1, height - 1);
      context.stroke();
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      context.moveTo(width, 1);
      context.lineTo(width - 7, -3);
      context.lineTo(width - 7, 5);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(1, height);
      context.lineTo(-3, height - 7);
      context.lineTo(5, height - 7);
      context.closePath();
      context.fill();
      const pointColor = getComputedStyle(canvas).getPropertyValue("--colorPaletteYellowForeground2").trim();
      const selectedPointColor = getComputedStyle(canvas).getPropertyValue("--colorBrandForeground1").trim();
      const currentPointColor = getComputedStyle(canvas).getPropertyValue("--colorPaletteYellowForeground2").trim();
      const pointOutlineColor = getComputedStyle(canvas).getPropertyValue("--colorNeutralBackground1").trim();
      const hoveredPoint = hoveredScatterPoint
        ? scatterPoints.find((point) => point.path === hoveredScatterPoint.path)
        : undefined;
      for (const point of scatterPoints) {
        if (point.path === hoveredPoint?.path) continue;
        const x = point.x / 100 * width;
        const y = point.y / 100 * height;
        context.fillStyle = point.selected ? selectedPointColor : pointColor;
        context.strokeStyle = pointOutlineColor;
        context.beginPath();
        context.arc(x, y, point.current ? 5 : point.selected ? 4.5 : 3.5, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = 1;
        context.stroke();
        if (point.current) {
          context.beginPath();
          context.arc(x, y, 6, 0, Math.PI * 2);
          context.strokeStyle = currentPointColor;
          context.lineWidth = 1.5;
          context.stroke();
        }
      }
      if (hoveredPoint) {
        const x = hoveredPoint.x / 100 * width;
        const y = hoveredPoint.y / 100 * height;
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.strokeStyle = hoveredPoint.selected ? selectedPointColor : pointColor;
        context.lineWidth = 1;
        context.globalAlpha = 0.62;
        context.stroke();
        context.globalAlpha = 1;
        context.fillStyle = hoveredPoint.selected ? selectedPointColor : pointColor;
        context.strokeStyle = pointOutlineColor;
        context.beginPath();
        context.arc(x, y, hoveredPoint.selected ? 5 : 3.5, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = 1;
        context.stroke();
        if (hoveredPoint.current) {
          context.beginPath();
          context.arc(x, y, 6, 0, Math.PI * 2);
          context.strokeStyle = currentPointColor;
          context.lineWidth = 1.5;
          context.stroke();
        }
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(layer);
    draw();
    return () => observer.disconnect();
  }, [hoveredScatterPoint?.path, scatterPoints, showScatter]);
  const rowSelection = source ? boundsForTableAxis(bv, source.rowHeaders) : { points: [] };
  const columnSelection = source ? boundsForTableAxis(dr, source.columnHeaders) : { points: [] };
  const activeRows = new Set(rowSelection.points.map((point) => point.index));
  const activeColumns = new Set(columnSelection.points.map((point) => point.index));
  const sourcePaths = source
    ? [source.valuePath, source.columnHeaderPath, source.rowHeaderPath]
    : [];
  const canJumpToSource = Boolean(onSourceJump && sourcePaths.length > 0);
  const canEdit = editable && Boolean(source);
  const tableDirty = faceTableHasUnsavedChanges(source, sourceDraftText, sourceSavedText);
  const jumpToCellSource = (field: FieldEntry, target: FaceBvDrCellTarget, currentValue: string) => {
    if (!source || !onSourceJump) return;
    const fieldsOnLine = source.fields
      .filter((item) => item.line === field.line)
      .sort((left, right) => left.index - right.index || left.path.localeCompare(right.path));
    const ordinal = fieldsOnLine.findIndex((item) => sameFieldEntry(item, field));
    onSourceJump(faceTableCellLabel(faceTab, tableKey, target), {
      paths: [field.path],
      jump_to: "first",
      highlight: "ranges",
    }, {
      selection: { line: field.line, value: currentValue, ordinal },
    });
  };

  return (
    <div style={faceBvDrCardStyle}>
      <div style={faceBvDrCardHeaderStyle}>
        <div style={faceBvDrTitleStyle}>
          <span>{title}</span>
          <strong style={faceBvDrInterpolatedResultStyle}>{formatOneDecimalNumber(result)}</strong>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
        <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
        {canShowScatter && <button
          type="button"
          style={{ ...groupSourceButtonStyle(Boolean(source)), background: showScatter ? "var(--colorBrandBackground2)" : undefined }}
          title={t(showScatter ? "chart_scatter_hide" : "chart_scatter_show", { table: title })}
          aria-label={t(showScatter ? "chart_scatter_hide" : "chart_scatter_show", { table: title })}
          aria-pressed={showScatter}
          disabled={!source}
          onClick={() => {
            if (!showScatter) onHeatmapRequest();
            updateScatterMode(!showScatter);
          }}
        >
          <DataScatter24Regular className="h-4 w-4" />
        </button>}
        <button
          type="button"
          style={{ ...groupSourceButtonStyle(Boolean(source)), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
          title={showHeatmap
            ? `左键关闭热力图，右键切换${showHitCounts ? "参数值" : "命中数"} · ${eligibleHeatmapPoints.length} 张图片符合统计条件`
            : `显示 ${title} 的图片 BV/DR 命中热力图`}
          aria-label={showHeatmap ? `关闭 ${title} 热力图` : `显示 ${title} 热力图`}
          aria-pressed={showHeatmap}
          disabled={!source}
          onClick={() => {
            if (!showHeatmap) {
              onHeatmapRequest();
            }
            updateHeatmapMode(!showHeatmap, showHitCounts);
          }}
          onContextMenu={(event) => {
            if (!showHeatmap) return;
            event.preventDefault();
            updateHeatmapMode(true, !showHitCounts);
          }}
        >
          <DataHistogram24Regular className="h-4 w-4" />
        </button>
        {syncKey && <button
          type="button"
          style={{ ...groupSourceButtonStyle(canEdit), background: syncEnabled ? "var(--colorBrandBackground2)" : undefined, opacity: syncEnabled ? 1 : 0.45 }}
          title={syncEnabled ? `关闭 ${title} 与配对表的数据同步` : `开启 ${title} 与配对表的数据同步`}
          aria-label={`${title} 数据同步`}
          aria-pressed={syncEnabled}
          disabled={!canEdit}
          onClick={() => patchVis({ chart_face_sync_modes: { ...syncModes, [syncKey]: !syncEnabled } })}
        >
          <ArrowSync24Regular className="h-4 w-4" />
        </button>}
        <button
          type="button"
          style={groupSourceButtonStyle(canJumpToSource)}
          title={`Jump to ${title} source`}
          aria-label={`Jump to ${title} source`}
          disabled={!canJumpToSource}
          onClick={() => canJumpToSource && onSourceJump?.(`Face.${title}`, {
            paths: sourcePaths,
            context: 4,
            jump_to: "first",
            highlight: "ranges",
          })}
        >
          <Code24Regular className="h-4 w-4" />
        </button>
        </div>
      </div>
      {source ? (
        <div style={faceBvDrTableScrollStyle}>
          <div
            className={showScatter ? "face-bv-dr-scatter-grid" : undefined}
            style={{ ...faceBvDrTableStyle(source.columnHeaders.length), position: "relative" }}
            onPointerMove={showScatter ? (event) => {
              const layer = scatterLayerRef.current;
              if (!layer) return;
              const rect = layer.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const x = (event.clientX - rect.left) / rect.width * 100;
              const y = (event.clientY - rect.top) / rect.height * 100;
              const nearest = nearestFaceScatterPoint(scatterPoints, x, y, rect.width, rect.height);
              setHoveredScatterPoint((current) => current?.path === nearest?.path ? current : nearest);
            } : undefined}
            onPointerLeave={showScatter ? () => setHoveredScatterPoint(null) : undefined}
            onClickCapture={showScatter ? (event) => {
              const layer = scatterLayerRef.current;
              if (!layer) return;
              const rect = layer.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) return;
              const x = (event.clientX - rect.left) / rect.width * 100;
              const y = (event.clientY - rect.top) / rect.height * 100;
              const nearest = nearestFaceScatterPoint(scatterPoints, x, y, rect.width, rect.height);
              if (nearest) {
                event.stopPropagation();
                onSelectHeatmapImages?.([nearest.path], { toggle: event.ctrlKey || event.metaKey, focusPath: nearest.path });
              }
            } : undefined}
          >
            <div style={faceBvDrCornerCellStyle} title="BV / DR">
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={faceBvDrCornerDiagonalStyle}
              >
                <line x1="0" y1="0" x2="100" y2="100" stroke="var(--colorNeutralStroke1)" vectorEffect="non-scaling-stroke" />
              </svg>
              <span style={faceBvDrCornerBvStyle}>BV</span>
              <span style={faceBvDrCornerDrStyle}>DR</span>
            </div>
            {source.columnHeaders.map((value, columnIndex) => {
              const field = source.columnHeaderFields[columnIndex] ?? null;
              const target: FaceBvDrCellTarget = { kind: "columnHeader", columnIndex };
              return (
                <FaceBvDrEditableCell
                  key={`${title}:dr:${columnIndex}`}
                  domId={faceTableCellDomId(faceTableCellLabel(faceTab, tableKey, target))}
                  value={field?.value ?? formatComputedNumber(value)}
                  editable={canEdit && Boolean(field)}
                  active={activeColumns.has(columnIndex)}
                  ariaLabel={`${title}.columnHeader.${columnIndex}${field ? `.${field.path}` : ""}`}
                  variant="columnHeader"
                  scatterAxisHeader={showScatter}
                  historyDelta={sourceFieldDelta(sourceInitialText, field, source.fields, formatComputedNumber(value))}
                  onPreview={(nextValue) => onCellPreview?.(tableKey, target, nextValue)}
                  onCommit={(nextValue) => onCellCommit?.(tableKey, target, nextValue)}
                  onSourceJump={field && onSourceJump
                    ? (currentValue) => jumpToCellSource(field, target, currentValue)
                    : undefined}
                />
              );
            })}
            {source.rowHeaders.map((rowValue, rowIndex) => {
              const rowField = source.rowHeaderFields[rowIndex] ?? null;
              const rowTarget: FaceBvDrCellTarget = { kind: "rowHeader", rowIndex };
              return (
                <Fragment key={`${title}:row:${rowIndex}`}>
                  <FaceBvDrEditableCell
                    domId={faceTableCellDomId(faceTableCellLabel(faceTab, tableKey, rowTarget))}
                    value={rowField?.value ?? formatComputedNumber(rowValue)}
                    editable={canEdit && Boolean(rowField)}
                    active={activeRows.has(rowIndex)}
                    ariaLabel={`${title}.rowHeader.${rowIndex}${rowField ? `.${rowField.path}` : ""}`}
                    variant="rowHeader"
                    scatterAxisHeader={showScatter}
                    historyDelta={sourceFieldDelta(sourceInitialText, rowField, source.fields, formatComputedNumber(rowValue))}
                    onPreview={(nextValue) => onCellPreview?.(tableKey, rowTarget, nextValue)}
                    onCommit={(nextValue) => onCellCommit?.(tableKey, rowTarget, nextValue)}
                    onSourceJump={rowField && onSourceJump
                      ? (currentValue) => jumpToCellSource(rowField, rowTarget, currentValue)
                      : undefined}
                  />
                  {source.columnHeaders.map((_, columnIndex) => {
                    const field = source.valueFields[rowIndex]?.[columnIndex] ?? null;
                    const value = source.values[rowIndex]?.[columnIndex] ?? NaN;
                    const active = activeRows.has(rowIndex) && activeColumns.has(columnIndex);
                    const target: FaceBvDrCellTarget = { kind: "value", rowIndex, columnIndex };
                    const hitCount = heatmapCounts[rowIndex]?.[columnIndex] ?? 0;
                    const hitStatus = heatmapLoading ? "统计中" : heatmapFailed ? "读取失败" : `${hitCount} 张图片命中`;
                    if (showHeatmap && showHitCounts) return (
                      <div
                        key={`${title}:cell:${rowIndex}:${columnIndex}`}
                        style={{ ...faceBvDrHeatCellStyle(hitCount, maxHeatmapCount, active),
                          cursor: onSelectHeatmapImages && !heatmapLoading && !heatmapFailed ? "pointer" : "default" }}
                        title={`BV ${formatComputedNumber(source.rowHeaders[rowIndex])} / DR ${formatComputedNumber(source.columnHeaders[columnIndex])}: ${hitStatus}`}
                        aria-label={`${title} BV ${formatComputedNumber(source.rowHeaders[rowIndex])} DR ${formatComputedNumber(source.columnHeaders[columnIndex])} ${hitStatus}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (!heatmapLoading && !heatmapFailed) {
                            onSelectHeatmapImages?.(faceBvDrHitPaths(source, eligibleHeatmapPoints, rowIndex, columnIndex));
                          }
                        }}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          if (field && onSourceJump) {
                            jumpToCellSource(field, target, field.value);
                          }
                        }}
                      >
                        {heatmapLoading ? "…" : heatmapFailed ? "-" : hitCount}
                      </div>
                    );
                    return (
                      <FaceBvDrEditableCell
                        key={`${title}:cell:${rowIndex}:${columnIndex}`}
                        domId={faceTableCellDomId(faceTableCellLabel(faceTab, tableKey, target))}
                        value={field?.value ?? formatComputedNumber(value)}
                        editable={canEdit && Boolean(field)}
                        active={active}
                        ariaLabel={`${title}.value.${rowIndex}.${columnIndex}${field ? `.${field.path}` : ""}`}
                        variant="value"
                        historyDelta={sourceFieldDelta(sourceInitialText, field, source.fields, formatComputedNumber(value))}
                        heatmapStyle={showHeatmap ? faceBvDrHeatCellStyle(hitCount, maxHeatmapCount, active) : undefined}
                        onPreview={(nextValue) => onCellPreview?.(tableKey, target, nextValue)}
                        onCommit={(nextValue) => onCellCommit?.(tableKey, target, nextValue)}
                        onSourceJump={field && onSourceJump
                          ? (currentValue) => jumpToCellSource(field, target, currentValue)
                          : undefined}
                      />
                    );
                  })}
                </Fragment>
              );
            })}
            {showScatter && <div ref={scatterLayerRef} className="face-bv-dr-scatter-layer">
              <canvas ref={scatterCanvasRef} className="face-bv-dr-scatter-canvas" aria-hidden="true" />
              {hoveredScatterPoint && <div
                className="face-bv-dr-scatter-tooltip"
                style={{
                  left: `clamp(4px, calc(${hoveredScatterPoint.x}% + 12px), calc(100% - 116px))`,
                  top: `clamp(4px, calc(${hoveredScatterPoint.y}% - 48px), calc(100% - 42px))`,
                }}
                role="status"
                aria-live="polite"
              >
                <span><b>BV</b>{formatComputedNumber(hoveredScatterPoint.bv)}</span>
                <span><b>DR</b>{formatComputedNumber(hoveredScatterPoint.dr)}</span>
              </div>}
            </div>}
            {showScatter && <div className="face-bv-dr-scatter-ticks" aria-label={`${title} BV/DR 坐标刻度`} data-tooltip-disabled="true">
              <div className="face-bv-dr-scatter-tick-area">
                {source.columnHeaders.map((value, index) => {
                  const x = faceScatterAxisHeaderCoordinate(index, source.columnHeaders.length);
                  const label = `DR ${formatComputedNumber(value)}`;
                  return <button key={`${title}:dr-axis-value:${index}`} type="button"
                    className="face-bv-dr-scatter-tick face-bv-dr-scatter-tick-value"
                    data-label={label} aria-label={label}
                    style={{ left: `${x}%`, top: 0 }}
                    onClick={(event) => event.stopPropagation()} />;
                })}
                {source.rowHeaders.map((value, index) => {
                  const y = faceScatterAxisHeaderCoordinate(index, source.rowHeaders.length);
                  const label = `BV ${formatComputedNumber(value)}`;
                  return <button key={`${title}:bv-axis-value:${index}`} type="button"
                    className="face-bv-dr-scatter-tick face-bv-dr-scatter-tick-value"
                    data-label={label} aria-label={label}
                    style={{ left: 0, top: `${y}%` }}
                    onClick={(event) => event.stopPropagation()} />;
                })}
                {source.columnHeaders.length > 0 && source.rowHeaders.length > 0 && <button
                  key={`${title}:axis-origin`} type="button"
                  className="face-bv-dr-scatter-tick face-bv-dr-scatter-tick-origin"
                  data-label={`BV ${formatComputedNumber(source.rowHeaders[0])}, DR ${formatComputedNumber(source.columnHeaders[0])}`}
                  aria-label={`BV ${formatComputedNumber(source.rowHeaders[0])}, DR ${formatComputedNumber(source.columnHeaders[0])}`}
                  style={{ left: 0, top: 0 }}
                  onClick={(event) => event.stopPropagation()} />}
                {Array.from({ length: source.columnHeaders.length }, (_, offset) => {
                  const index = offset + 1;
                  const label = `DR ${formatComputedNumber(faceScatterAxisBoundaryValue(index, source.columnHeaders))}`;
                  return <button key={`${title}:dr-axis-boundary:${index}`} type="button"
                    className="face-bv-dr-scatter-tick"
                    data-label={label} aria-label={label}
                    style={{ left: `${index / Math.max(1, source.columnHeaders.length) * 100}%`, top: 0 }}
                    onClick={(event) => event.stopPropagation()} />;
                })}
                {Array.from({ length: source.rowHeaders.length }, (_, offset) => {
                  const index = offset + 1;
                  const label = `BV ${formatComputedNumber(faceScatterAxisBoundaryValue(index, source.rowHeaders))}`;
                  return <button key={`${title}:bv-axis-boundary:${index}`} type="button"
                    className="face-bv-dr-scatter-tick"
                    data-label={label} aria-label={label}
                    style={{ left: 0, top: `${index / Math.max(1, source.rowHeaders.length) * 100}%` }}
                    onClick={(event) => event.stopPropagation()} />;
                })}
              </div>
            </div>}
          </div>
        </div>
      ) : (
        <div style={faceBvDrEmptyStyle}>No source table</div>
      )}
    </div>
  );
}

function FaceBvDrEditableCell({
  value,
  editable,
  active,
  ariaLabel,
  domId,
  variant,
  scatterAxisHeader = false,
  historyDelta,
  heatmapStyle,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  value: string;
  editable: boolean;
  active: boolean;
  ariaLabel: string;
  domId?: string;
  variant: "columnHeader" | "rowHeader" | "value";
  scatterAxisHeader?: boolean;
  historyDelta?: number;
  heatmapStyle?: CSSProperties;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  const baseStyle = variant === "columnHeader"
    ? faceBvDrColumnHeaderStyle(active)
    : variant === "rowHeader"
      ? faceBvDrRowHeaderStyle(active)
      : heatmapStyle ?? hsDarkAreaDataCellStyle(active);
  return (
    <EditableNumberTableCell
      className={scatterAxisHeader ? "face-bv-dr-scatter-axis-header" : undefined}
      value={value}
      editable={editable}
      active={active}
      ariaLabel={ariaLabel}
      domId={domId}
      frameStyle={({ focused }) => editableCellFrameStyle(baseStyle, focused)}
      inputStyle={({ editable: cellEditable }) => ({
        ...faceBvDrCellInputStyle(cellEditable, variant),
        ...(historyDelta === undefined || historyDelta === 0 ? {}
          : { color: historyDelta > 0 ? "var(--colorPaletteRedForeground1)" : "var(--colorPaletteBlueForeground2)" }),
      })}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump
    />
  );
}

function TouchTabContent({
  source,
  bvValue,
  cwvValue,
  meterYValue,
  aeTargetValue,
  normalTargetValue,
  onSourceJump,
}: {
  source: TouchTargetSource | null;
  bvValue: string | null;
  cwvValue: string | null;
  meterYValue: string | null;
  aeTargetValue: string | null;
  normalTargetValue: string | null;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  return (
    <div style={touchTabGridStyle}>
      <TouchTargetCard
        source={source}
        bvValue={bvValue}
        cwvValue={cwvValue}
        meterYValue={meterYValue}
        aeTargetValue={aeTargetValue}
        normalTargetValue={normalTargetValue}
        onSourceJump={onSourceJump}
      />
      <TouchStableCard
        source={source}
        meterYValue={meterYValue}
        onSourceJump={onSourceJump}
      />
    </div>
  );
}

function TouchTargetCard({
  source,
  bvValue,
  cwvValue,
  meterYValue,
  aeTargetValue,
  normalTargetValue,
  onSourceJump,
}: {
  source: TouchTargetSource | null;
  bvValue: string | null;
  cwvValue: string | null;
  meterYValue: string | null;
  aeTargetValue: string | null;
  normalTargetValue: string | null;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [meterParamDrafts, setMeterParamDrafts] = useState<TouchMeterParamDrafts>({
    meterWeight: "",
    yLow: "",
    yHigh: "",
  });
  useEffect(() => {
    setMeterParamDrafts({
      meterWeight: formatInputNumber(source?.meterWeight.value ?? NaN),
      yLow: formatInputNumber(source?.meterYLowBound.value ?? NaN),
      yHigh: formatInputNumber(source?.meterYHighBound.value ?? NaN),
    });
  }, [source?.meterWeight.value, source?.meterYLowBound.value, source?.meterYHighBound.value]);
  const bv = parseFiniteNumber(bvValue);
  const cwv = parseFiniteNumber(cwvValue);
  const meterY = parseFiniteNumber(meterYValue);
  const aeTarget = parseFiniteNumber(aeTargetValue);
  const normalTarget = parseFiniteNumber(normalTargetValue);
  const meterWeight = parseFiniteNumber(meterParamDrafts.meterWeight);
  const meterYLowBound = parseFiniteNumber(meterParamDrafts.yLow);
  const meterYHighBound = parseFiniteNumber(meterParamDrafts.yHigh);
  const meterWeightSource: TouchSourceValue = {
    path: source?.meterWeight.path ?? TOUCH_METER_WEIGHT_PATH,
    value: meterWeight,
    field: source?.meterWeight.field ?? null,
  };
  const meterYLowSource: TouchSourceValue = {
    path: source?.meterYLowBound.path ?? TOUCH_METER_TARGET_LOW_PATH,
    value: meterYLowBound,
    field: source?.meterYLowBound.field ?? null,
  };
  const meterYHighSource: TouchSourceValue = {
    path: source?.meterYHighBound.path ?? TOUCH_METER_TARGET_HIGH_PATH,
    value: meterYHighBound,
    field: source?.meterYHighBound.field ?? null,
  };
  const updateMeterParamDraft = (id: TouchMeterParamId, value: string) => {
    setMeterParamDrafts((current) => ({ ...current, [id]: value }));
  };
  const meterTarget = interpolateTouchMeterTarget(bv, meterYLowBound, meterYHighBound);
  const rawTouchTarget = Number.isFinite(cwv) && Number.isFinite(meterTarget) && Number.isFinite(meterY) && meterY !== 0
    ? cwv * meterTarget / meterY
    : NaN;
  const lowLimit = source && Number.isFinite(aeTarget) && Number.isFinite(source.cwrLowBound.value)
    ? aeTarget * source.cwrLowBound.value / 1024
    : NaN;
  const highLimit = source && Number.isFinite(aeTarget) && Number.isFinite(source.cwrHighBound.value)
    ? aeTarget * source.cwrHighBound.value / 1024
    : NaN;
  const boundedTouchTarget = Number.isFinite(rawTouchTarget) && Number.isFinite(lowLimit) && Number.isFinite(highLimit)
    ? clamp(rawTouchTarget, Math.min(lowLimit, highLimit), Math.max(lowLimit, highLimit))
    : NaN;
  const finalTarget = Number.isFinite(normalTarget) && Number.isFinite(boundedTouchTarget) && Number.isFinite(meterWeight)
    ? ((1024 - meterWeight) * normalTarget + meterWeight * boundedTouchTarget) / 1024
    : NaN;
  const panelCardStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 auto",
    height: "auto",
    minWidth: 0,
    minHeight: 0,
    border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderRadius: "8px 8px 0 0",
    boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
    overflow: "hidden",
    background: "var(--colorNeutralBackground1)",
  };

  return (
    <section style={thresholdCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>Final Target</div>
        <div style={thresholdGroupActionsStyle}>
          <button
            type="button"
            aria-label="Jump to Touch Final Target source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("Touch.FinalTarget", {
              paths: [...TOUCH_FINAL_TARGET_SOURCE_PATHS],
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? "Collapse Touch Final Target" : "Expand Touch Final Target"}
            onClick={() => setExpanded((current) => !current)}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={touchFormulaStyle}>
        <span>Final Target = ((1024 - u4MeterWeight) * Normal_Target + u4MeterWeight * Touch_Target) / 1024</span>
        <strong style={thresholdResultStyle}>{formatOneDecimalNumber(finalTarget)}</strong>
      </div>
      {expanded && <div style={touchTargetBodyStyle}>
        <PanelGroup direction="horizontal" autoSaveId="isp6s-touch-target-split" className="flex w-full min-w-0 items-stretch">
          <Panel defaultSize={46} minSize={30} className="flex min-w-0">
            <div style={panelCardStyle}>
              <div style={nsNorTPanelHeaderStyle}>
                <span>Meter Target</span>
                <strong>{formatOneDecimalNumber(meterTarget)}</strong>
              </div>
              <TouchMeterTargetChart
                bv={bv}
                meterWeight={meterWeightSource}
                yLow={meterYLowSource}
                yHigh={meterYHighSource}
                drafts={meterParamDrafts}
                onDraftChange={updateMeterParamDraft}
                meterTarget={meterTarget}
                onSourceJump={onSourceJump}
              />
            </div>
          </Panel>
          <ResizeHandle direction="horizontal" size={8} />
          <Panel defaultSize={54} minSize={34} className="flex min-w-0">
            <div style={panelCardStyle}>
              <div style={nsNorTPanelHeaderStyle}>
                <span>Touch Target</span>
                <strong>{formatOneDecimalNumber(boundedTouchTarget)}</strong>
              </div>
              <div style={touchCalcTableWrapStyle}>
                <TouchCalcRow
                  label="Touch_Target"
                  formula="CWV x Meter Target / MeterY"
                  value={rawTouchTarget}
                  detail={`${formatComputedNumber(cwv)} x ${formatOneDecimalNumber(meterTarget)} / ${formatComputedNumber(meterY)}`}
                />
                <TouchCalcRow
                  label="Limit"
                  formula={[
                    "下限值: AE_Target * u4CwrLowBound / 1024",
                    "上限值: AE_Target * u4CwrHighBound / 1024",
                  ]}
                  value={boundedTouchTarget}
                  detail={`${formatOneDecimalNumber(lowLimit)}~${formatOneDecimalNumber(highLimit)} | raw ${formatOneDecimalNumber(rawTouchTarget)}`}
                />
                <TouchCalcRow
                  label="Final Target"
                  formula="((1024 - u4MeterWeight) * Normal_Target + u4MeterWeight * Touch_Target) / 1024"
                  value={finalTarget}
                  detail={`(1024 - ${formatComputedNumber(meterWeight)}) x ${formatComputedNumber(normalTarget)} + ${formatComputedNumber(meterWeight)} x ${formatOneDecimalNumber(boundedTouchTarget)}`}
                />
              </div>
            </div>
          </Panel>
        </PanelGroup>
      </div>}
    </section>
  );
}

function TouchStableCard({
  source,
  meterYValue,
  onSourceJump,
}: {
  source: TouchTargetSource | null;
  meterYValue: string | null;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const meterY = parseFiniteNumber(meterYValue);
  const stableMin = source?.meterStableMin.value ?? NaN;
  const stableMax = source?.meterStableMax.value ?? NaN;
  return (
    <section style={thresholdCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>Touch Stable</div>
        <div style={thresholdGroupActionsStyle}>
          <button
            type="button"
            aria-label="Jump to Touch Stable source"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("Touch.Stable", {
              paths: [...TOUCH_STABLE_SOURCE_PATHS],
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={expanded ? "Collapse Touch Stable" : "Expand Touch Stable"}
            onClick={() => setExpanded((current) => !current)}
            style={sourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      {expanded && <div style={touchStableBodyStyle}>
        <div style={touchStableExplainStyle}>
          <div style={touchStableLeadStyle}>触摸稳定判定用于判断触摸区域亮度是否已经发生明显变化。</div>
          <div style={touchStableBulletStyle}>
            <strong>稳定基准:</strong>
            <span>Touch AE 刚收敛到目标时，将当时的 MeterY 记录为 Metering Stable Value。</span>
          </div>
          <div style={touchStableBulletStyle}>
            <strong>放弃条件:</strong>
            <span>若后续当前 MeterY 与稳定基准差异过大，则放弃 Touch 区域，最终目标回退为 Normal Target。</span>
          </div>
          <div style={touchStableFormulaBoxStyle}>
            <span>Metering Ratio = 100 x cur_MeterY / Metering Stable Value</span>
          </div>
        </div>
        <div style={touchStableParamPanelStyle}>
          <div style={touchStableParamGridStyle}>
            <TouchStableParam label="cur_MeterY" value={formatComputedNumber(meterY)} hint={TOUCH_METERING_Y_KEY} />
            <TouchStableParam label="StableY" value="收敛时 MeterY" hint="Metering Stable Value" />
            <TouchStableParam label="u4MeteringStableMin" value={formatComputedNumber(stableMin)} hint={TOUCH_METER_STABLE_MIN_PATH} />
            <TouchStableParam label="u4MeteringStableMax" value={formatComputedNumber(stableMax)} hint={TOUCH_METER_STABLE_MAX_PATH} />
          </div>
          <div style={touchStableTableStyle}>
            <div style={touchStableTableHeadStyle}>Touch Stable</div>
            <div style={touchStableTableHeadStyle}>Converge To Normal Target</div>
            <div style={touchStableTableCellStyle}>Low Bound ({formatComputedNumber(stableMin)})</div>
            <div style={touchStableTableCellStyle}>Metering Ratio &lt; u4MeteringStableMin</div>
            <div style={touchStableTableCellStyle}>High Bound ({formatComputedNumber(stableMax)})</div>
            <div style={touchStableTableCellStyle}>Metering Ratio &gt; u4MeteringStableMax</div>
          </div>
        </div>
      </div>}
    </section>
  );
}

function TouchStableParam({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div style={touchStableParamStyle}>
      <div style={touchStableParamLabelStyle}>{label}</div>
      <strong style={touchStableParamValueStyle}>{value}</strong>
      <div style={touchStableParamHintStyle}>{hint}</div>
    </div>
  );
}

function TouchCalcRow({
  label,
  formula,
  value,
  detail,
}: {
  label: string;
  formula?: string | string[];
  value: number;
  detail?: string;
}) {
  const formulaLines = Array.isArray(formula) ? formula : formula ? [formula] : [];
  return (
    <div style={touchCalcRowStyle}>
      <div style={touchCalcHeaderStyle}>
        <div style={touchCalcLabelStyle}>{label}</div>
        {detail && <div style={touchCalcHeaderDetailStyle}>{detail}</div>}
        <strong style={touchCalcValueStyle}>{formatOneDecimalNumber(value)}</strong>
      </div>
      {formulaLines.length > 0 && (
        <div style={touchCalcFormulaTextStyle}>
          {formulaLines.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function TouchMeterTargetChart({
  bv,
  meterWeight,
  yLow,
  yHigh,
  drafts,
  onDraftChange,
  meterTarget,
  onSourceJump,
}: {
  bv: number;
  meterWeight: TouchSourceValue | null;
  yLow: TouchSourceValue | null;
  yHigh: TouchSourceValue | null;
  drafts: TouchMeterParamDrafts;
  onDraftChange: (id: TouchMeterParamId, value: string) => void;
  meterTarget: number;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  const chart = { width: 660, height: 360, left: 70, right: 46, top: 42, bottom: 48 };
  const axisW = chart.width - chart.left - chart.right;
  const highXRatio = 0.72;
  const extensionXRatio = 0.93;
  const plotH = chart.height - chart.top - chart.bottom;
  const axisY = chart.top + plotH;
  const yLowValue = yLow?.value ?? NaN;
  const yHighValue = yHigh?.value ?? NaN;
  const yValues = [yLowValue, yHighValue, meterTarget].filter(Number.isFinite);
  const yMin = Math.min(...(yValues.length ? yValues : [0]));
  const yMax = Math.max(...(yValues.length ? yValues : [1]));
  const yRange = Math.max(1, yMax - yMin);
  const y0 = yMin - yRange * 0.55;
  const y1 = yMax + yRange * 0.48;
  const highX = chart.left + axisW * highXRatio;
  const extensionX = chart.left + axisW * extensionXRatio;
  const xToPx = (value: number) => {
    if (!Number.isFinite(value)) return chart.left;
    if (value <= TOUCH_METER_TARGET_BV_HIGH) {
      return chart.left + clamp(value / TOUCH_METER_TARGET_BV_HIGH, 0, 1) * (highX - chart.left);
    }
    const extensionRatio = clamp((value - TOUCH_METER_TARGET_BV_HIGH) / TOUCH_METER_TARGET_BV_HIGH, 0, 1);
    return highX + extensionRatio * (extensionX - highX);
  };
  const yToPx = (value: number) => chart.top + (1 - (value - y0) / (y1 - y0)) * plotH;
  const canDrawMeterCurve = Number.isFinite(yLowValue) && Number.isFinite(yHighValue);
  const lowY = yToPx(yLowValue);
  const highY = yToPx(yHighValue);
  const bvX = xToPx(Number.isFinite(bv) ? bv : TOUCH_METER_TARGET_BV_LOW);
  const currentY = yToPx(meterTarget);
  const zeroX = xToPx(TOUCH_METER_TARGET_BV_LOW);
  const linePath = canDrawMeterCurve
    ? `M ${zeroX} ${lowY} L ${highX} ${highY} C ${highX + 34} ${highY} ${extensionX - 28} ${highY} ${extensionX} ${highY}`
    : "";
  const currentLabelX = Math.min(bvX + 12, chart.width - chart.right - 118);
  const currentValueText = `${formatComputedNumber(bv)} / ${formatOneDecimalNumber(meterTarget)}`;

  return (
    <div style={touchChartWrapStyle}>
      <TouchMeterTargetParamGrid
        meterWeight={meterWeight}
        yLow={yLow}
        yHigh={yHigh}
        drafts={drafts}
        onDraftChange={onDraftChange}
        onSourceJump={onSourceJump}
      />
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={touchChartSvgStyle} role="img" aria-label="Meter Target chart">
        <line x1={chart.left} y1={axisY} x2={chart.left} y2={chart.top - 6} style={touchAxisStyle} />
        <line x1={chart.left} y1={axisY} x2={chart.left + axisW + 8} y2={axisY} style={touchAxisStyle} />
        <path d={`M ${chart.left} ${chart.top - 13} L ${chart.left - 5} ${chart.top - 4} L ${chart.left + 5} ${chart.top - 4} Z`} style={touchAxisArrowStyle} />
        <path d={`M ${chart.left + axisW + 14} ${axisY} L ${chart.left + axisW + 4} ${axisY - 5} L ${chart.left + axisW + 4} ${axisY + 5} Z`} style={touchAxisArrowStyle} />
        <text x={chart.left - 4} y={chart.top - 26} textAnchor="middle" style={touchChartAxisLabelStyle}>Meter Target</text>
        <text x={chart.left + axisW + 22} y={axisY + 7} textAnchor="start" style={touchChartAxisLabelStyle}>BV</text>
        {canDrawMeterCurve && (
          <>
            <line x1={chart.left} y1={highY} x2={highX} y2={highY} style={touchChartGuideStyle} />
            <line x1={zeroX} y1={lowY} x2={zeroX} y2={axisY} style={touchChartGuideStyle} />
            <line x1={highX} y1={highY} x2={highX} y2={axisY} style={touchChartGuideStyle} />
            <path d={linePath} style={touchMeterTargetLineStyle} />
          </>
        )}
        {canDrawMeterCurve && Number.isFinite(bv) && Number.isFinite(meterTarget) && (
          <>
            <line x1={chart.left} y1={currentY} x2={bvX} y2={currentY} style={touchChartCurrentGuideStyle} />
            <line x1={bvX} y1={currentY} x2={bvX} y2={axisY} style={touchChartCurrentGuideStyle} />
            <circle cx={bvX} cy={currentY} r={3.6} style={nsProbabilityCurrentPointStyle} />
            <text x={currentLabelX} y={currentY - 18} textAnchor="start" style={touchChartCurrentLabelStyle}>
              BV/Y {currentValueText}
            </text>
            <text x={bvX} y={axisY + 42} textAnchor="middle" style={touchChartCurrentAxisTextStyle}>BV {formatComputedNumber(bv)}</text>
          </>
        )}
        {canDrawMeterCurve && (
          <>
            <text x={chart.left - 10} y={highY - 4} textAnchor="end" style={touchChartSmallLabelStyle}>{formatComputedNumber(yHighValue)}</text>
            <text x={chart.left - 10} y={lowY - 4} textAnchor="end" style={touchChartSmallLabelStyle}>{formatComputedNumber(yLowValue)}</text>
          </>
        )}
        <text x={zeroX} y={axisY + 24} textAnchor="middle" style={touchChartAxisTextStyle}>0</text>
        <text x={highX} y={axisY + 24} textAnchor="middle" style={touchChartAxisTextStyle}>4000</text>
      </svg>
    </div>
  );
}

function TouchMeterTargetParamGrid({
  meterWeight,
  yLow,
  yHigh,
  drafts,
  onDraftChange,
  onSourceJump,
}: {
  meterWeight: TouchSourceValue | null;
  yLow: TouchSourceValue | null;
  yHigh: TouchSourceValue | null;
  drafts: TouchMeterParamDrafts;
  onDraftChange: (id: TouchMeterParamId, value: string) => void;
  onSourceJump?: (label: string, spec: CardSourceSpec) => void;
}) {
  const jumpToSource = (label: string, source: TouchSourceValue | null) => (event: MouseEvent<HTMLInputElement>) => {
    if (!onSourceJump || !source?.path) return;
    event.preventDefault();
    onSourceJump(label, {
      paths: [source.path],
      jump_to: "first",
      highlight: "ranges",
    });
  };

  return (
    <div style={touchMeterParamGridStyle}>
      <div style={touchMeterParamLabelCellStyle}>权重</div>
      <TouchMeterParamInput
        value={drafts.meterWeight}
        jumpable={Boolean(onSourceJump && meterWeight?.path)}
        ariaLabel="u4MeterWeight"
        onChange={(value) => onDraftChange("meterWeight", value)}
        onContextMenu={jumpToSource("Touch.u4MeterWeight", meterWeight)}
      />
      <TouchMeterParamInput
        value={drafts.yLow}
        jumpable={Boolean(onSourceJump && yLow?.path)}
        ariaLabel="Meter Target Low"
        onChange={(value) => onDraftChange("yLow", value)}
        onContextMenu={jumpToSource("Touch.MeterTarget.Low", yLow)}
      />
      <TouchMeterParamInput
        value={drafts.yHigh}
        jumpable={Boolean(onSourceJump && yHigh?.path)}
        ariaLabel="Meter Target High"
        onChange={(value) => onDraftChange("yHigh", value)}
        onContextMenu={jumpToSource("Touch.MeterTarget.High", yHigh)}
      />
    </div>
  );
}

function TouchMeterParamInput({
  value,
  jumpable,
  ariaLabel,
  onChange,
  onContextMenu,
}: {
  value: string;
  jumpable: boolean;
  ariaLabel: string;
  onChange: (value: string) => void;
  onContextMenu: (event: MouseEvent<HTMLInputElement>) => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      aria-label={ariaLabel}
      value={value}
      inputMode="decimal"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(event) => onChange(event.currentTarget.value)}
      onContextMenu={onContextMenu}
      style={touchMeterParamInputStyle(jumpable, focused)}
    />
  );
}

function HsTargetCard({
  cwvValue,
  inputs,
  thdValues,
  wetValues,
  onAreaJump,
  initialExpanded,
  onExpandedChange,
}: {
  cwvValue: string | null;
  inputs: Array<{
    id: string;
    label: string;
    thdKey: string;
    yKey: string;
    wetKey: string;
    targetKey: string;
    thd: string | null;
    y: string | null;
    wet: string | null;
    targetValue: string | null;
  }>;
  thdValues: Partial<Record<HsTargetTermId, number>>;
  wetValues: Partial<Record<HsWeightToneId, number>>;
  onAreaJump?: (sourceId: string) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  useEffect(() => setExpanded(initialExpanded ?? true), [initialExpanded]);
  const [termOrder, setTermOrder] = useState<string[]>(HS_TARGET_TERM_ORDER);
  const [formulaModePreference, setFormulaModePreference] = useState<HsTargetFormulaMode>("full");
  const [formulaNeedsCompact, setFormulaNeedsCompact] = useState(false);
  const formulaRowRef = useRef<HTMLDivElement | null>(null);
  const formulaResultRef = useRef<HTMLElement | null>(null);
  const fullFormulaMeasureRef = useRef<HTMLSpanElement | null>(null);
  const termSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const cwvNumber = parseFiniteNumber(cwvValue);
  const termsById = new Map(inputs.map((input) => [input.id, input]));
  const orderedInputs = termOrder
    .map((id) => termsById.get(id))
    .filter((input): input is typeof inputs[number] => Boolean(input));
  for (const input of inputs) {
    if (!termOrder.includes(input.id)) orderedInputs.push(input);
  }
  const terms = orderedInputs.map((input) => {
    const termId = coerceHsTargetTermId(input.id);
    const wetTone = termId ? HS_TARGET_WEIGHT_TONE_BY_ID[termId] : null;
    const thd = termId ? thdValues[termId] ?? NaN : NaN;
    const y = parseFiniteNumber(input.y);
    const wet = wetTone ? wetValues[wetTone] ?? NaN : NaN;
    const target = Number.isFinite(cwvNumber) && Number.isFinite(thd) && Number.isFinite(y) && y !== 0
      ? cwvNumber * thd / y
      : NaN;
    const missing = [
      Number.isFinite(cwvNumber) ? null : "CWV",
      Number.isFinite(thd) ? null : `${input.label}_THD`,
      Number.isFinite(y) ? null : `${input.label}_Y`,
      Number.isFinite(wet) ? null : `${input.label}_Wet`,
    ].filter((item): item is string => Boolean(item));
    const contribution = Number.isFinite(wet) && wet === 0
      ? 0
      : Number.isFinite(target) && Number.isFinite(wet)
        ? target * wet
        : NaN;
    const targetLabelText = formatHsTargetTitleValue(input.targetValue);
    return { ...input, thd, y, wet, target, contribution, missing, targetLabelText };
  });
  const termIds = terms.map((term) => term.id);
  const firstTermId = terms[0]?.id ?? null;
  const targetValue = calculateNormalWeightedTarget(terms.map((term) => term.target), terms.map((term) => term.wet)).target;
  const fullFormula = "HS Target = ((CWV*BT_THD/BT_Y)*BT_Wet + (CWV*MT_THD/MT_Y)*MT_Wet + (CWV*DT_THD/DT_Y)*DT_Wet) / (BT_Wet + MT_Wet + DT_Wet) =";
  const compactFormula = "HS Target = (BT_Target*BT_Wet + MT_Target*MT_Wet + DT_Target*DT_Wet) / (BT_Wet + MT_Wet + DT_Wet) =";
  const formulaMode: HsTargetFormulaMode = formulaNeedsCompact || formulaModePreference === "compact" ? "compact" : "full";
  const formula = formulaMode === "compact" ? compactFormula : fullFormula;
  useLayoutEffect(() => {
    const row = formulaRowRef.current;
    const result = formulaResultRef.current;
    const fullMeasure = fullFormulaMeasureRef.current;
    if (!row || !result || !fullMeasure) return;

    const update = () => {
      const styles = window.getComputedStyle(row);
      const paddingX = cssPixelValue(styles.paddingLeft) + cssPixelValue(styles.paddingRight);
      const gap = cssPixelValue(styles.columnGap || styles.gap);
      const availableWidth = row.clientWidth - paddingX - result.offsetWidth - gap;
      const fullFormulaWidth = Math.ceil(fullMeasure.getBoundingClientRect().width || fullMeasure.scrollWidth);
      const nextNeedsCompact = fullFormulaWidth > Math.max(0, availableWidth);
      setFormulaNeedsCompact((current) => current === nextNeedsCompact ? current : nextNeedsCompact);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    observer.observe(result);
    return () => observer.disconnect();
  }, [targetValue]);
  const onTermDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = termOrder.indexOf(String(active.id));
    const newIndex = termOrder.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    setTermOrder((current) => arrayMove(current, oldIndex, newIndex));
  };

  return (
    <section style={hsMetricCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>Histogram Stretch Target</div>
          <button
          type="button"
            title={expanded ? "折叠 Histogram Stretch Target" : "展开 Histogram Stretch Target"}
            aria-label={expanded ? "折叠 Histogram Stretch Target" : "展开 Histogram Stretch Target"}
          aria-expanded={expanded}
          onClick={() => {
            const next = !expanded;
            setExpanded(next);
            onExpandedChange?.(next);
          }}
            style={hsSourceButtonStyle(true)}
        >
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
      <div
        ref={formulaRowRef}
        title={undefined}
        aria-label={undefined}
        onMouseEnter={(event) => {
          event.currentTarget.removeAttribute("title");
          event.currentTarget.removeAttribute("aria-label");
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setFormulaModePreference((current) => current === "full" ? "compact" : "full");
        }}
        style={hsTargetFormulaRowStyle}
      >
        <span style={hsTargetFormulaTextStyle}>{formula}</span>
        <strong ref={formulaResultRef} style={thresholdResultStyle}>{formatThresholdNumber(targetValue)}</strong>
        <span style={hsTargetFormulaMeasureStyle} aria-hidden="true">
          <span ref={fullFormulaMeasureRef}>{fullFormula}</span>
        </span>
      </div>
      {expanded && <div style={hsTargetBodyStyle}>
        <DndContext
          sensors={termSensors}
          collisionDetection={closestCenter}
          onDragEnd={onTermDragEnd}
        >
          <SortableContext items={termIds} strategy={rectSortingStrategy}>
            <div style={hsTargetTermGridStyle}>
              {terms.map((term) => {
                const hasMissing = term.missing.length > 0;
                const active = Number.isFinite(term.wet) && term.wet > 0;
                const status = hasMissing ? `缺失 ${term.missing.join("/")}` : active ? "参与加权" : "Wet=0";
                const jumpLabel = HS_TARGET_AREA_LABEL_BY_ID[term.id] ?? "HS area";
                const jumpHint = term.id === firstTermId ? `右键跳转到 ${jumpLabel}，按住左键拖拽调整位置` : "";
                return (
                <SortableHsTargetTermCard key={term.id} id={term.id}>
                  <div
                    title={jumpHint}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onAreaJump?.(term.id);
                    }}
                    style={hsTargetTermCardStyle(hasMissing, active)}
                  >
                    <div style={hsTargetTermHeaderStyle}>
                      <span style={hsTargetTermTitleStyle}>
                        {term.label}: <span style={hsTargetTermTitleValueStyle}>{term.targetLabelText}</span>
                      </span>
                      <span style={hsTargetStatusBadgeStyle(hasMissing, active)}>{status}</span>
                    </div>
                    <div style={hsTargetTermEquationStyle}>
                      <span style={hsTargetTermFormulaStyle}>
                        {formatThresholdNumber(cwvNumber)} * {formatThresholdNumber(term.thd)} / {formatThresholdNumber(term.y)}
                      </span>
                      <strong style={hsTargetTermValueStyle}>{formatThresholdNumber(term.target)}</strong>
                    </div>
                    <div style={hsTargetMetricRowsStyle}>
                      <div style={hsTargetMetricRowStyle("thd", !Number.isFinite(term.thd), active)}>
                        <span>THD</span>
                        <strong>{formatRoundedNumber(term.thd)}</strong>
                      </div>
                      <div style={hsTargetMetricRowStyle("y", !Number.isFinite(term.y), active)}>
                        <span>Y</span>
                        <strong>{formatRoundedNumber(term.y)}</strong>
                      </div>
                      <div style={hsTargetMetricRowStyle("wet", !Number.isFinite(term.wet), active)}>
                        <span>Wet</span>
                        <strong>{formatRoundedNumber(term.wet)}</strong>
                      </div>
                    </div>
                    <div style={hsTargetContributionStyle(active)}>
                      <span>Contribution</span>
                      <strong>{formatThresholdNumber(term.contribution)}</strong>
                    </div>
                  </div>
                </SortableHsTargetTermCard>
              );})}
            </div>
          </SortableContext>
        </DndContext>
      </div>}
    </section>
  );
}

function SortableHsTargetTermCard({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      className="chart-map-target-term-card"
      style={{
        ...hsTargetTermDragWrapStyle(isDragging),
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}

function HsYCard({ tomlData, source, bvValue, sourceDraftText, sourceSavedText,
  onSourceDraftTextChange, onSaveSourceDraft, onSourceJump, histogramExpanded, onHistogramExpandedChange,
  pseudoHeatmapPoints, pseudoHeatmapLoading, pseudoHeatmapFailed, onPseudoHeatmapRequest, onSelectHeatmapImages,
  initialExpanded, onExpandedChange }: {
  tomlData: Record<string, string>;
  source: HsYSource | null;
  bvValue: string | null;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  histogramExpanded: boolean;
  onHistogramExpandedChange: (expanded: boolean) => void;
  pseudoHeatmapPoints: HsYPseudoPoint[];
  pseudoHeatmapLoading: boolean;
  pseudoHeatmapFailed: boolean;
  onPseudoHeatmapRequest: () => void;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [preview, setPreview] = useState<{ source: HsYSource; field: FieldEntry; value: string } | null>(null);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  useEffect(() => setExpanded(initialExpanded ?? true), [initialExpanded]);
  useEffect(() => { sourceDraftTextRef.current = sourceDraftText ?? ""; }, [sourceDraftText]);
  useEffect(() => setPreview(null), [source]);
  // Keep committed field text for the editor; only the calculation sees an in-focus preview.
  const displaySource = source && preview?.source === source
    ? updateHsYSourceField(source, preview.field, preview.value) : source;
  const editing: HsYTableEditing = {
    source,
    editable: Boolean(source && onSourceDraftTextChange && sourceDraftText != null),
    onPreview: (field, value) => {
      if (!source || !isSourceNumberText(value.trim())) return;
      setPreview(value.trim() === field.value ? null : { source, field, value: value.trim() });
    },
    onCommit: (field, value) => {
      const trimmed = value.trim();
      if (!source || !onSourceDraftTextChange || !isSourceNumberText(trimmed)) return false;
      const token = sourceFieldToken(sourceDraftTextRef.current, field, source.fields);
      if (token === trimmed) { setPreview(null); return true; }
      if (token === null) return false;
      const nextText = replaceSourceFieldInSourceText(sourceDraftTextRef.current, source.fields, { ...field, value: token }, trimmed);
      if (nextText === null) return false;
      sourceDraftTextRef.current = nextText;
      onSourceDraftTextChange(nextText);
      setPreview(null);
      return true;
    },
    onSourceJump: source && onSourceJump ? (field, value) => onSourceJump("HS.Y.cell", {
      paths: [field.path], jump_to: "first", highlight: "ranges",
    }, sourceJumpDetails(source.fields, field, value)) : undefined,
  };
  const tableDirty = Boolean(displaySource && sourceSavedText && displaySource.fields.some((field) => {
    const saved = sourceFieldNumber(sourceSavedText, field, displaySource.fields);
    return Number.isFinite(saved) && parseFiniteNumber(field.value) !== saved;
  }));
  const exif = {
    DT: readTomlValue(tomlData, HS_Y_EXIF_KEYS.DT),
    MT: readTomlValue(tomlData, HS_Y_EXIF_KEYS.MT),
    BT: readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT),
  };
  // OE stores percent with three decimal places; convert percent to the table's 1000-base axis.
  const imageFinalLtmOe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.CLIP));
  const imageClipPercent = imageFinalLtmOe / 1000;
  const imageClip = imageClipPercent * 10;
  const clipValue = Number.isFinite(imageClip) ? String(imageClip) : null;
  const parameterLeOe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.LE_OE));
  const parameterLtmOe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.LTM_OE));
  const parameterBlend = parseFiniteNumber(displaySource?.ltmBlendField?.value);
  const parameterFinalLtmOe = Number.isFinite(parameterBlend) && Number.isFinite(parameterLeOe) && Number.isFinite(parameterLtmOe)
    ? (parameterBlend * parameterLtmOe + (1000 - parameterBlend) * parameterLeOe) / 1000 : NaN;
  const parameterClip = (parameterFinalLtmOe / 1000) * 10;
  const parameterClipValue = Number.isFinite(parameterClip) ? String(parameterClip) : null;
  const brightInterpolation = hsYBrightInterpolation(displaySource, bvValue);
  const brightMetering = formatOneDecimalNumber(brightInterpolation.value);
  const darkMetering = formatFiniteHistogramY(parseFiniteNumber(displaySource?.darkHighField?.value ?? "200"));
  const middleMetering = `${formatFiniteHistogramY(parseFiniteNumber(displaySource?.midLowField?.value ?? "200"))}/${formatFiniteHistogramY(parseFiniteNumber(displaySource?.midHighField?.value ?? "850"))}`;
  const pseudo = hsYPseudoInterpolation(displaySource, bvValue, parameterClipValue);
  const finalYComparison = hsYFinalYComparison(tomlData, pseudo.value);
  const exifPseudoDelta = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_OECORR))
    - parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_ORIG));
  const toggleLabel = t(expanded ? "hs_y.collapse" : "hs_y.expand");
  return (
    <section style={hsMetricCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>HS Y</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button type="button" title={toggleLabel}
          aria-label={toggleLabel} aria-expanded={expanded}
          onClick={() => {
            const next = !expanded;
            setExpanded(next);
            onExpandedChange?.(next);
          }}
          style={hsSourceButtonStyle(true)}>
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={{ ...hsYBodyStyle, paddingBottom: expanded ? 12 : 0 }}>
        <div style={hsYSummaryStyle}>
          <span>EXIF: DT_Y {formatHsYValue(exif.DT)} / MT_Y {formatHsYValue(exif.MT)} / BT_Y {formatHsYValue(exif.BT)}</span>
          <span>{t("hs_y.parameter_values")}</span>
        </div>
        {expanded && <>
          <div className="chart-map-hs-y-histogram">
            <HsYHistogramCard expanded={histogramExpanded} onExpandedChange={onHistogramExpandedChange}
              values={{ DT: parseFiniteNumber(exif.DT), MT: parseFiniteNumber(exif.MT), BT: parseFiniteNumber(exif.BT) }}
              darkMetering={darkMetering} middleMetering={middleMetering} brightMetering={brightMetering}
              rangeLegend={<HsYDynamicRangeLegend source={displaySource} brightMetering={brightMetering} editing={editing} />} />
          </div>
          <div className="chart-map-hs-y-panels" style={hsYPanelsStyle}>
            <HsYFinalComparisonTable tomlData={tomlData} source={displaySource} finalY={finalYComparison} editing={editing} />
            <HsYBrightInterpolationTable source={displaySource} exifClipValue={clipValue} parameterClipValue={parameterClipValue}
              imageFinalLtmOe={imageFinalLtmOe} parameterFinalLtmOe={parameterFinalLtmOe} pseudo={pseudo}
              finalY={finalYComparison} exifPseudoDelta={exifPseudoDelta}
              activeIndexes={brightInterpolation.indexes} editing={editing} pseudoHeatmapPoints={pseudoHeatmapPoints}
              pseudoHeatmapLoading={pseudoHeatmapLoading} pseudoHeatmapFailed={pseudoHeatmapFailed}
              onPseudoHeatmapRequest={onPseudoHeatmapRequest} onSelectHeatmapImages={onSelectHeatmapImages} />
          </div>
        </>}
      </div>
    </section>
  );
}

function HsYParameterCell({ field, fallback = "-", style, editing, tooltip }: {
  field: FieldEntry | null;
  fallback?: string;
  style: CSSProperties;
  editing: HsYTableEditing;
  tooltip?: string;
}) {
  const committed = field && editing.source?.fields.find((candidate) => sameFieldEntry(candidate, field));
  const cell = <HsWeightEditableCell value={committed?.value ?? fallback}
    dimZero={false}
    editable={editing.editable && Boolean(committed)} title={tooltip ?? committed?.path ?? ""}
    style={tooltip ? { ...style, width: "100%", height: "100%" } : style}
    onPreview={committed ? (value) => editing.onPreview(committed, value) : undefined}
    onCommit={committed ? (value) => editing.onCommit(committed, value) : undefined}
    onSourceJump={committed && editing.onSourceJump ? (value) => editing.onSourceJump?.(committed, value) : undefined} />;
  return tooltip ? <HoverTooltip content={tooltip} positioning="above-center" maxWidth={560} wrap inline>
    <span style={{ display: "flex", width: "100%", minWidth: 0 }}>{cell}</span>
  </HoverTooltip> : cell;
}

function HsYDynamicRangeLegend({ source, brightMetering, editing }: {
  source: HsYSource | null;
  brightMetering: string;
  editing: HsYTableEditing;
}) {
  return <div style={hsYRangeLegendStyle} role="group" aria-label="HS Y dynamic range values">
    <div style={hsYRangeLegendDarkCellStyle} aria-label="Dark range value">
      <HsYParameterCell field={source?.darkHighField ?? null} fallback="200" style={hsYRangeLegendDarkValueStyle} editing={editing} />
    </div>
    <div style={hsYRangeLegendMiddleStyle} aria-label="Middle range values">
      <div style={hsYRangeLegendMidCellStyle} aria-label="Mid%_L">
        <HsYParameterCell field={source?.midLowField ?? null} fallback="200" style={hsYRangeLegendValueStyle} editing={editing} />
      </div>
      <div style={hsYRangeLegendMidCellStyle} aria-label="Mid%_H">
        <HsYParameterCell field={source?.midHighField ?? null} fallback="850" style={hsYRangeLegendValueStyle} editing={editing} />
      </div>
    </div>
    <div style={hsYRangeLegendBrightCellStyle} role="note" aria-label="Bright-Tone Y metering interpolation result">{brightMetering}</div>
  </div>;
}

interface HsYFinalYComparison {
  exifBtFinalY: number;
  greenSuppressDelta: number;
  parameterCorrectedY: number;
  parameterBtFinalY: number;
}

function hsYFinalYComparison(tomlData: Record<string, string>, pseudoDelta: number): HsYFinalYComparison {
  const original = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_ORIG));
  const corrected = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_OECORR));
  const exifBtFinalY = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_FINAL));
  const greenSuppressDelta = exifBtFinalY - corrected;
  const parameterCorrected = original + pseudoDelta;
  return {
    exifBtFinalY,
    greenSuppressDelta,
    parameterCorrectedY: parameterCorrected,
    parameterBtFinalY: Number.isFinite(parameterCorrected) && Number.isFinite(greenSuppressDelta)
      ? parameterCorrected + greenSuppressDelta : NaN,
  };
}

function HsYFinalComparisonTable({ tomlData, source, finalY, editing }: {
  tomlData: Record<string, string>;
  source: HsYSource | null;
  finalY: HsYFinalYComparison;
  editing: HsYTableEditing;
}) {
  const { t } = useTranslation();
  const oe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.CLIP));
  const leOe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.LE_OE));
  const ltmOe = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.LTM_OE));
  const original = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_ORIG));
  const corrected = parseFiniteNumber(readTomlValue(tomlData, HS_Y_EXIF_KEYS.BT_OECORR));
  const blend = parseFiniteNumber(source?.ltmBlendField?.value);
  const finalLtmOe = Number.isFinite(blend) && Number.isFinite(leOe) && Number.isFinite(ltmOe)
    ? (blend * ltmOe + (1000 - blend) * leOe) / 1000 : NaN;
  const parameterCorrected = finalY.parameterCorrectedY;
  const parameterCorrectedText = formatOneDecimalNumber(parameterCorrected);
  const { exifBtFinalY: btFinal, greenSuppressDelta, parameterBtFinalY: parameterFinal } = finalY;
  const greenSuppressDeltaText = Number.isFinite(greenSuppressDelta) ? formatComputedNumber(greenSuppressDelta) : "-";
  const parameterFinalText = formatOneDecimalNumber(parameterFinal);
  const row = (label: string, exifValue: ReactNode, parameterValue: ReactNode, parameterStyle = hsYFinalParameterStyle,
    labelStyle = hsYFinalLabelStyle, comparisonDelta = NaN, exifStyle = hsYReadOnlyCellStyle) => {
    const comparisonColorStyle = hsYComparisonDeltaStyle(comparisonDelta);
    return <div key={label} role="row" style={{ display: "contents" }}>
    <div style={labelStyle} role="rowheader">{label}</div>
    <div style={comparisonColorStyle ? { ...exifStyle, ...comparisonColorStyle } : exifStyle} role="cell">{exifValue}</div>
    <div style={comparisonColorStyle ? { ...parameterStyle, ...comparisonColorStyle } : parameterStyle} role="cell">{parameterValue}</div>
    </div>;
  };
  const mechanismHeader = (title: string, help: string) => <div key={title} style={hsYMechanismHeaderStyle} role="row">
    <span style={{ flex: 1, textAlign: "center" }}>{title}</span>
    <span style={hsYMechanismHelpButtonStyle}><FormulaHelpPopover label={title} width={680}>
      <div className="grid gap-3 px-4 py-3 text-[13px] leading-6" style={{ color: "var(--colorNeutralForeground1)" }}>
        {help.split("\n").map((paragraph, index) => <p key={index} className="m-0 break-words">{paragraph}</p>)}
      </div>
    </FormulaHelpPopover></span>
  </div>;
  return <div style={hsYRangeCardStyle}>
    <div style={hsYFinalComparisonTitleStyle}>{t("hs_y.final_title")}</div>
    <div style={hsYFinalTableStyle} role="table" aria-label={t("hs_y.final_title")}>
      <div role="row" style={{ display: "contents" }}>
        {["EXIF TAG", t("hs_y.exif_value"), t("hs_y.parameter_value")].map((label) =>
          <div key={label} style={hsYFinalHeaderStyle} role="columnheader">{label}</div>)}
      </div>
      {row("HSV6_BT_ORIG_Y", formatComputedNumber(original), formatComputedNumber(original), hsYFinalParameterStyle,
        hsYFinalLabelStyle, 0)}
      {mechanismHeader(t("hs_y.pseudo_high_title"), t("hs_y.pseudo_high_help"))}
      {row(t("hs_y.le_oe_ratio"), formatComputedNumber(leOe), "-", hsYFinalGroupedTintedParameterStyle,
        hsYFinalGroupedTintedLabelStyle, NaN, hsYFinalGroupedTintedCellStyle)}
      <div role="row" style={{ display: "contents" }}>
        <div style={hsYFinalGroupedPlainLabelStyle} role="rowheader">{t("hs_y.ltm_blend_rt")}</div>
        <div role="cell" aria-colspan={2} style={{ ...hsYReadOnlyCellStyle, gridColumn: "2 / -1", display: "grid", minWidth: 0 }}>
          <HsYParameterCell field={source?.ltmBlendField ?? null} style={hsYFinalMergedInputStyle}
            editing={editing} tooltip={t("hs_y.ltm_blend_tooltip")} />
        </div>
      </div>
      {row(t("hs_y.ltm_oe_ratio"), formatComputedNumber(ltmOe), "-", hsYFinalGroupedTintedParameterStyle,
        hsYFinalGroupedTintedLabelStyle, NaN, hsYFinalGroupedTintedCellStyle)}
      {row(t("hs_y.final_ltm_oe"), formatComputedNumber(oe), formatOneDecimalNumber(finalLtmOe),
        hsYFinalGroupedPlainParameterStyle, hsYFinalGroupedPlainLabelStyle, finalLtmOe - oe, hsYFinalGroupedPlainCellStyle)}
      {row("HSV6_BT_OECORR_Y", formatComputedNumber(corrected), parameterCorrectedText, hsYFinalParameterStyle,
        hsYFinalLabelStyle, parameterCorrected - corrected)}
      {mechanismHeader(t("hs_y.green_suppress_title"), t("hs_y.green_suppress_help"))}
      {row("GreenS Delta-Y", greenSuppressDeltaText, greenSuppressDeltaText)}
      {row("HSV6_BT_Final_Y", formatComputedNumber(btFinal), parameterFinalText, hsYFinalParameterStyle,
        hsYFinalLabelStyle, parameterFinal - btFinal)}
    </div>
  </div>;
}

function hsYBrightInterpolation(source: HsYSource | null, bvValue: string | null): { value: number; indexes: Set<number> } {
  const bv = parseFiniteNumber(bvValue);
  const axis = Array.from({ length: HS_Y_BRIGHT_NODE_COUNT }, (_, index) =>
    parseFiniteNumber(source?.brightBvFields[index]?.value));
  // An incomplete BV axis cannot establish the correct neighboring nodes.
  if (!Number.isFinite(bv) || !axis.every(Number.isFinite)) return { value: NaN, indexes: new Set() };
  const indexes = locateLinearInterpolationIndexes(bv, axis);
  const selected = Array.from(indexes);
  const values = selected.map((index) => parseFiniteNumber(source?.brightestFields[index]?.value));
  return {
    value: values.every(Number.isFinite)
      ? interpolateNumericCurve(bv, selected.map((index) => axis[index]), values)
      : NaN,
    indexes,
  };
}

function HsYBrightInterpolationTable({ source, exifClipValue, parameterClipValue, imageFinalLtmOe,
  parameterFinalLtmOe, pseudo, finalY, exifPseudoDelta, activeIndexes, editing, pseudoHeatmapPoints,
  pseudoHeatmapLoading, pseudoHeatmapFailed, onPseudoHeatmapRequest, onSelectHeatmapImages }: {
  source: HsYSource | null;
  exifClipValue: string | null;
  parameterClipValue: string | null;
  imageFinalLtmOe: number;
  parameterFinalLtmOe: number;
  pseudo: ReturnType<typeof hsYPseudoInterpolation>;
  finalY: HsYFinalYComparison;
  exifPseudoDelta: number;
  activeIndexes: Set<number>;
  editing: HsYTableEditing;
  pseudoHeatmapPoints: HsYPseudoPoint[];
  pseudoHeatmapLoading: boolean;
  pseudoHeatmapFailed: boolean;
  onPseudoHeatmapRequest: () => void;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
}) {
  const { t } = useTranslation();
  const indexes = Array.from({ length: HS_Y_BRIGHT_NODE_COUNT }, (_, index) => index);
  return <div style={hsYBrightInterpolationCardStyle}>
    <div style={hsYBrightInterpolationTitleStyle}>{t("hs_y.bt_table_title")}</div>
    <div style={hsYBrightTablesStyle}>
      <div style={{ ...hsYParameterGridStyle(HS_Y_BRIGHT_NODE_COUNT), flex: "0 0 auto", border: 0, borderRadius: 0 }} role="table" aria-label="Bright-Tone Y Metering range">
        <div role="row" style={{ display: "contents" }}>
          <div style={hsDarkAreaRowHeaderStyle(false)} role="rowheader">BV</div>
          {indexes.map((index) => <HsYParameterCell key={index} field={source?.brightBvFields[index] ?? null}
            style={{ ...faceBvDrColumnHeaderStyle(activeIndexes.has(index)), background: "transparent" }} editing={editing} />)}
        </div>
        <div role="row" style={{ display: "contents" }}>
          <div style={hsDarkAreaRowHeaderStyle(false)} role="rowheader">Brightest%</div>
          {indexes.map((index) => <HsYParameterCell key={index} field={source?.brightestFields[index] ?? null}
            style={hsDarkAreaDataCellStyle(activeIndexes.has(index))} editing={editing} />)}
        </div>
      </div>
      <div style={hsYPseudoTableBottomAlignStyle}>
        <HsYPseudoTable source={source} result={pseudo} exifClipValue={exifClipValue} parameterClipValue={parameterClipValue}
          imageFinalLtmOe={imageFinalLtmOe} parameterFinalLtmOe={parameterFinalLtmOe} finalY={finalY}
          exifPseudoDelta={exifPseudoDelta} editing={editing}
          heatmapPoints={pseudoHeatmapPoints} heatmapLoading={pseudoHeatmapLoading} heatmapFailed={pseudoHeatmapFailed}
          onHeatmapRequest={onPseudoHeatmapRequest} onSelectHeatmapImages={onSelectHeatmapImages} />
      </div>
    </div>
  </div>;
}

function hsYPseudoInterpolation(source: HsYSource | null, bvValue: string | null, clipValue: string | null): {
  value: number;
  rowIndexes: Set<number>;
  columnIndexes: Set<number>;
} {
  const empty = { value: NaN, rowIndexes: new Set<number>(), columnIndexes: new Set<number>() };
  const bv = parseFiniteNumber(bvValue);
  const clip = parseFiniteNumber(clipValue);
  const bvAxis = Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) =>
    parseFiniteNumber(source?.pseudoBvFields[index]?.value));
  const clipAxis = Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) =>
    parseFiniteNumber(source?.pseudoClipFields[index]?.value));
  if (!Number.isFinite(bv) || !Number.isFinite(clip) || !bvAxis.every(Number.isFinite) || !clipAxis.every(Number.isFinite)) return empty;

  const rows = boundsForTableAxis(bv, bvAxis).points;
  const columns = boundsForTableAxis(clip, clipAxis).points;
  const rowIndexes = new Set(rows.map((point) => point.index));
  const columnIndexes = new Set(columns.map((point) => point.index));
  let value = 0;
  for (const row of rows) {
    for (const column of columns) {
      const delta = parseFiniteNumber(source?.pseudoDeltaFields[row.index]?.[column.index]?.value);
      // A missing corner must not be dropped and the remaining weights renormalized.
      if (!Number.isFinite(delta)) return { value: NaN, rowIndexes, columnIndexes };
      value += delta * row.weight * column.weight;
    }
  }
  return { value, rowIndexes, columnIndexes };
}

function hsYPseudoImagePoint(path: string, bv: number, data: Record<string, string>, selected: boolean): HsYPseudoPoint | null {
  // OE is percent * 1000; the parameter table uses percent * 10.
  const clip = parseFiniteNumber(readTomlValue(data, HS_Y_EXIF_KEYS.CLIP)) / 100;
  const deltaY = parseFiniteNumber(readTomlValue(data, HS_Y_EXIF_KEYS.BT_OECORR))
    - parseFiniteNumber(readTomlValue(data, HS_Y_EXIF_KEYS.BT_ORIG));
  return Number.isFinite(bv) && Number.isFinite(clip) ? { path, bv, clip, deltaY, selected } : null;
}

function hsYFormatOeClipPair(oe: number, clipPercent: number): string {
  if (!Number.isFinite(oe) || !Number.isFinite(clipPercent)) return "-";
  return `${formatComputedNumber(Math.round(oe))}(${formatComputedNumber(Math.round(clipPercent))}%)`;
}

function hsYPseudoScatterPoints(points: readonly HsYPseudoPoint[], rowAxis: readonly number[], columnAxis: readonly number[]): FaceScatterPoint[] {
  if (!rowAxis.length || !columnAxis.length || !rowAxis.every(Number.isFinite) || !columnAxis.every(Number.isFinite)) return [];
  return points.filter((point) => Number.isFinite(point.bv) && Number.isFinite(point.clip)).map((point) => ({
    path: point.path,
    x: faceScatterAxisCoordinate(point.clip, columnAxis),
    y: faceScatterAxisCoordinate(point.bv, rowAxis),
    bv: point.bv,
    dr: point.clip,
    selected: point.selected,
    current: false,
  }));
}

function hsYPseudoHeatmapData(rowAxis: number[], columnAxis: number[], points: HsYPseudoPoint[]) {
  const paths = rowAxis.map(() => columnAxis.map(() => new Set<string>()));
  if (rowAxis.every(Number.isFinite) && columnAxis.every(Number.isFinite)) {
    for (const point of points) {
      if (!Number.isFinite(point.bv) || !Number.isFinite(point.clip)) continue;
      for (const row of boundsForTableAxis(point.bv, rowAxis).points) {
        for (const column of boundsForTableAxis(point.clip, columnAxis).points) {
          paths[row.index]?.[column.index]?.add(point.path);
        }
      }
    }
  }
  return { paths, max: Math.max(0, ...paths.flatMap((row) => row.map((cell) => cell.size))) };
}

function HsYPseudoTable({ source, result, exifClipValue, parameterClipValue, imageFinalLtmOe,
  parameterFinalLtmOe, finalY, exifPseudoDelta, editing, heatmapPoints, heatmapLoading, heatmapFailed,
  onHeatmapRequest, onSelectHeatmapImages }: {
  source: HsYSource | null;
  result: ReturnType<typeof hsYPseudoInterpolation>;
  exifClipValue: string | null;
  parameterClipValue: string | null;
  imageFinalLtmOe: number;
  parameterFinalLtmOe: number;
  finalY: HsYFinalYComparison;
  exifPseudoDelta: number;
  editing: HsYTableEditing;
  heatmapPoints: HsYPseudoPoint[];
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
}) {
  const { t } = useTranslation();
  const { showHeatmap, showHitCounts, showScatter, updateHeatmapMode, updateScatterMode } = useChartTableHeatmapMode(HS_Y_PSEUDO_HEATMAP_KEY, true);
  const rowAxis = useMemo(() => Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) => parseFiniteNumber(source?.pseudoBvFields[index]?.value)), [source]);
  const columnAxis = useMemo(() => Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) => parseFiniteNumber(source?.pseudoClipFields[index]?.value)), [source]);
  const validAxes = Boolean(source) && rowAxis.every(Number.isFinite) && columnAxis.every(Number.isFinite);
  const scatterLayerRef = useRef<HTMLDivElement>(null);
  const scatterCanvasRef = useRef<HTMLCanvasElement>(null);
  const scatterPoints = useMemo(() => showScatter ? hsYPseudoScatterPoints(heatmapPoints, rowAxis, columnAxis) : [],
    [heatmapPoints, rowAxis, columnAxis, showScatter]);
  const [hoveredScatterPoint, setHoveredScatterPoint] = useState<FaceScatterPoint | null>(null);
  useEffect(() => {
    if (!showScatter || !scatterPoints.some((point) => point.path === hoveredScatterPoint?.path)) {
      setHoveredScatterPoint(null);
    }
  }, [hoveredScatterPoint?.path, scatterPoints, showScatter]);
  useEffect(() => {
    const layer = scatterLayerRef.current;
    const canvas = scatterCanvasRef.current;
    if (!showScatter || !validAxes || !layer || !canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const ratio = window.devicePixelRatio || 1;
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.strokeStyle = getComputedStyle(canvas).getPropertyValue("--colorBrandForeground1").trim();
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(0, 1);
      context.lineTo(width - 1, 1);
      context.moveTo(1, 0);
      context.lineTo(1, height - 1);
      context.stroke();
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      context.moveTo(width, 1);
      context.lineTo(width - 7, -3);
      context.lineTo(width - 7, 5);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(1, height);
      context.lineTo(-3, height - 7);
      context.lineTo(5, height - 7);
      context.closePath();
      context.fill();
      const pointColor = getComputedStyle(canvas).getPropertyValue("--colorPaletteYellowForeground2").trim();
      const selectedPointColor = getComputedStyle(canvas).getPropertyValue("--colorBrandForeground1").trim();
      const pointOutlineColor = getComputedStyle(canvas).getPropertyValue("--colorNeutralBackground1").trim();
      const hoveredPath = hoveredScatterPoint?.path;
      for (const point of scatterPoints) {
        if (point.path === hoveredPath) continue;
        const x = point.x / 100 * width;
        const y = point.y / 100 * height;
        context.fillStyle = point.selected ? selectedPointColor : pointColor;
        context.strokeStyle = pointOutlineColor;
        context.beginPath();
        context.arc(x, y, point.selected ? 4.5 : 3.5, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = 1;
        context.stroke();
      }
      const hovered = hoveredPath ? scatterPoints.find((point) => point.path === hoveredPath) : undefined;
      if (hovered) {
        const x = hovered.x / 100 * width;
        const y = hovered.y / 100 * height;
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.strokeStyle = hovered.selected ? selectedPointColor : pointColor;
        context.lineWidth = 1;
        context.globalAlpha = 0.62;
        context.stroke();
        context.globalAlpha = 1;
        context.fillStyle = hovered.selected ? selectedPointColor : pointColor;
        context.strokeStyle = pointOutlineColor;
        context.beginPath();
        context.arc(x, y, hovered.selected ? 5 : 3.5, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = 1;
        context.stroke();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(layer);
    draw();
    return () => observer.disconnect();
  }, [hoveredScatterPoint?.path, scatterPoints, showScatter, validAxes]);
  const heatmap = useMemo(() => {
    const bvAxis = Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) => parseFiniteNumber(source?.pseudoBvFields[index]?.value));
    const clipAxis = Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) => parseFiniteNumber(source?.pseudoClipFields[index]?.value));
    return hsYPseudoHeatmapData(bvAxis, clipAxis, showHeatmap ? heatmapPoints : []);
  }, [source, showHeatmap, heatmapPoints]);
  const rows = Array.from({ length: HS_Y_PSEUDO_ROW_COUNT }, (_, index) => index);
  const columns = Array.from({ length: HS_Y_PSEUDO_COLUMN_COUNT }, (_, index) => index);
  const oeText = formatComputedNumber(imageFinalLtmOe);
  const exifPercentText = formatComputedNumber(imageFinalLtmOe / 1000);
  const exifClipText = formatComputedNumber(parseFiniteNumber(exifClipValue));
  const parameterPercentText = formatComputedNumber(parameterFinalLtmOe / 1000);
  const parameterClipText = formatComputedNumber(parseFiniteNumber(parameterClipValue));
  const exifPseudoText = Number.isFinite(exifPseudoDelta) ? String(Math.round(exifPseudoDelta)) : "-";
  const exifOeClipText = hsYFormatOeClipPair(imageFinalLtmOe, parseFiniteNumber(exifClipValue));
  const parameterOeClipText = hsYFormatOeClipPair(parameterFinalLtmOe, parseFiniteNumber(parameterClipValue));
  const hoveredDeltaY = hoveredScatterPoint
    ? heatmapPoints.find((point) => point.path === hoveredScatterPoint.path)?.deltaY ?? NaN : NaN;
  const scatterStatus = hoveredScatterPoint
    ? `BV ${formatComputedNumber(hoveredScatterPoint.bv)} / Clip% ${formatComputedNumber(hoveredScatterPoint.dr)} / ΔY ${formatComputedNumber(hoveredDeltaY)}`
    : heatmapLoading ? t("hs_y.pseudo_loading") : heatmapFailed
      ? t("hs_y.pseudo_failed") : t("hs_y.pseudo_points", { count: heatmapPoints.length });
  return <div
    className={showScatter ? "hs-y-pseudo-scatter-grid" : undefined}
    style={{ ...hsYParameterGridStyle(HS_Y_PSEUDO_COLUMN_COUNT), position: "relative", border: 0, borderRadius: 0 }}
    role="table"
    aria-label="BT Pseudo_Y"
    onPointerMove={showScatter ? (event) => {
      const layer = scatterLayerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nearest = nearestFaceScatterPoint(scatterPoints,
        (event.clientX - rect.left) / rect.width * 100,
        (event.clientY - rect.top) / rect.height * 100,
        rect.width, rect.height);
      setHoveredScatterPoint((current) => current?.path === nearest?.path ? current : nearest);
    } : undefined}
    onPointerLeave={showScatter ? () => setHoveredScatterPoint(null) : undefined}
    onClickCapture={showScatter ? (event) => {
      const layer = scatterLayerRef.current;
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nearest = nearestFaceScatterPoint(scatterPoints,
        (event.clientX - rect.left) / rect.width * 100,
        (event.clientY - rect.top) / rect.height * 100,
        rect.width, rect.height);
      if (nearest) {
        event.stopPropagation();
        onSelectHeatmapImages?.([nearest.path], { toggle: event.ctrlKey || event.metaKey, focusPath: nearest.path });
      }
    } : undefined}
  >
    <div style={{ ...hsYTableHeaderStyle, background: hsYSubcardTitleStyle.background, position: "relative", padding: "4px 6px", minHeight: 32,
      display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", gap: 6 }} role="caption">
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left",
        color: hoveredScatterPoint ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground3)", fontSize: 10 }} role="status" aria-live="polite">
        {showScatter ? scatterStatus : ""}
      </span>
      <span>BT Pseudo_Y</span>
      <div style={{ ...thresholdGroupActionsStyle, position: "static", justifySelf: "end" }}>
        <button type="button" disabled={!validAxes} aria-pressed={showHeatmap}
          title={t("hs_y.pseudo_heatmap_toggle")}
          aria-label={t("hs_y.pseudo_heatmap_toggle")}
          style={{ ...groupSourceButtonStyle(validAxes), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
          onClick={() => { if (!showHeatmap) onHeatmapRequest(); updateHeatmapMode(!showHeatmap, showHitCounts); }}
          onContextMenu={(event) => { event.preventDefault(); if (showHeatmap) updateHeatmapMode(true, !showHitCounts); }}>
          <DataHistogram24Regular className="h-4 w-4" />
        </button>
        <button type="button" disabled={!validAxes} aria-pressed={showScatter}
          title={t("hs_y.pseudo_scatter_toggle")}
          aria-label={t("hs_y.pseudo_scatter_toggle")}
          style={{ ...groupSourceButtonStyle(validAxes), background: showScatter ? "var(--colorBrandBackground2)" : undefined }}
          onClick={() => { if (!showScatter) onHeatmapRequest(); updateScatterMode(!showScatter); }}>
          <DataScatter24Regular className="h-4 w-4" />
        </button>
      </div>
    </div>
    <div role="row" style={{ display: "contents" }}>
      <div style={{ ...hsDarkAreaCornerStyle, background: faceBvDrCornerCellStyle.background }} role="columnheader" aria-label="BV / Clip%">
        <svg aria-hidden="true" focusable="false" viewBox="0 0 100 100" preserveAspectRatio="none" style={faceBvDrCornerDiagonalStyle}>
          <line x1="0" y1="0" x2="100" y2="100" stroke="var(--colorNeutralStroke1)" vectorEffect="non-scaling-stroke" />
        </svg>
        <span style={faceBvDrCornerBvStyle}>BV</span><span style={faceBvDrCornerDrStyle}>Clip%</span>
      </div>
      {columns.map((index) => <HsYParameterCell key={index} field={source?.pseudoClipFields[index] ?? null}
        style={faceBvDrColumnHeaderStyle(result.columnIndexes.has(index))} editing={editing} />)}
    </div>
    {rows.map((rowIndex) => <div key={rowIndex} role="row" style={{ display: "contents" }}>
      <HsYParameterCell field={source?.pseudoBvFields[rowIndex] ?? null}
        style={hsDarkAreaRowHeaderStyle(result.rowIndexes.has(rowIndex))} editing={editing} />
      {columns.map((columnIndex) => {
        const active = result.rowIndexes.has(rowIndex) && result.columnIndexes.has(columnIndex);
        const field = source?.pseudoDeltaFields[rowIndex]?.[columnIndex] ?? null;
        const paths = heatmap.paths[rowIndex][columnIndex];
        const status = heatmapLoading ? t("hs_y.pseudo_loading") : heatmapFailed ? t("hs_y.pseudo_failed") : t("hs_y.pseudo_hits", { count: paths.size });
        if (showHeatmap && showHitCounts) return <button key={columnIndex} type="button"
          disabled={heatmapLoading || heatmapFailed || !validAxes}
          style={{ ...faceBvDrHeatCellStyle(paths.size, heatmap.max, active), borderTop: 0, borderLeft: 0, cursor: "pointer" }}
          title={status} aria-label={`BT Pseudo_Y BV ${rowAxis[rowIndex]} / Clip% ${columnAxis[columnIndex]}，${status}`}
          onClick={() => { if (!heatmapLoading && !heatmapFailed && validAxes) onSelectHeatmapImages?.([...paths]); }}
          onContextMenu={(event) => { event.preventDefault(); if (field) editing.onSourceJump?.(field, field.value); }}>
          {heatmapLoading ? "…" : heatmapFailed ? "-" : paths.size}
        </button>;
        return <HsYParameterCell key={columnIndex} field={field}
          style={showHeatmap ? faceBvDrHeatCellStyle(paths.size, heatmap.max, active) : hsDarkAreaDataCellStyle(active)}
          tooltip={showHeatmap ? status : undefined} editing={editing} />;
      })}
    </div>)}
    {showScatter && validAxes && <div
      ref={scatterLayerRef}
      className="face-bv-dr-scatter-layer hs-y-pseudo-scatter-layer"
      style={{ gridColumn: "2 / -1", gridRow: `3 / ${3 + rows.length}`, inset: 0 }}
    >
      <canvas ref={scatterCanvasRef} className="face-bv-dr-scatter-canvas" aria-hidden="true" />
    </div>}
    <div style={hsYClipConversionStyle} role="note" aria-label={t("hs_y.clip_conversion_title")}>
      <div style={hsYClipConversionHeaderStyle}>
        <span style={hsYClipConversionTitleStyle}>{t("hs_y.clip_conversion_title")}</span>
        <FormulaHelpPopover label={t("hs_y.clip_conversion_title")} width={680}>
          <div className="grid gap-3 px-4 py-3 text-[13px] leading-6" style={{ color: "var(--colorNeutralForeground1)" }}>
            <table className="w-full border-collapse text-left tabular-nums">
              <thead><tr>{[t("hs_y.clip_formula_source"), "Final_LTM_OE(Clip%)", "Pseudo Delta-Y", "GreenS Delta-Y", "BT_Y"].map((label) =>
                <th key={label} className="border-b px-2 py-1 font-medium" style={{ borderColor: "var(--colorNeutralStroke2)" }}>{label}</th>)}</tr></thead>
              <tbody>
                <tr><th className="border-b px-2 py-1 font-normal" style={{ borderColor: "var(--colorNeutralStroke2)" }}>{t("hs_y.clip_conversion_exif")}</th>
                  {[exifOeClipText, exifPseudoText, formatComputedNumber(finalY.greenSuppressDelta), formatComputedNumber(finalY.exifBtFinalY)].map((value, index) => <td key={index} className="border-b px-2 py-1 text-left"
                    style={{ borderColor: "var(--colorNeutralStroke2)" }}>{value}</td>)}</tr>
                <tr><th className="border-b px-2 py-1 font-normal" style={{ borderColor: "var(--colorNeutralStroke2)" }}>{t("hs_y.parameter_value")}</th>
                  {[parameterOeClipText, formatOneDecimalNumber(result.value), formatComputedNumber(finalY.greenSuppressDelta), formatOneDecimalNumber(finalY.parameterBtFinalY)].map((value, index) => <td key={index} className="border-b px-2 py-1 text-left"
                    style={{ borderColor: "var(--colorNeutralStroke2)" }}>{value}</td>)}</tr>
              </tbody>
            </table>
            <div>{t("hs_y.clip_formula_exif")}: {oeText} / 1000 = {exifPercentText}%; {exifPercentText} × 10 = {exifClipText}; Pseudo Delta-Y = HSV6_BT_OECORR_Y − HSV6_BT_ORIG_Y = {exifPseudoText}</div>
            <div>{t("hs_y.clip_formula_parameter")}: {formatComputedNumber(parameterFinalLtmOe)} / 1000 = {parameterPercentText}%; {parameterPercentText} × 10 = {parameterClipText}; Pseudo Delta-Y = {formatOneDecimalNumber(result.value)}</div>
            <div>{t("hs_y.clip_formula_pseudo")}</div>
          </div>
        </FormulaHelpPopover>
      </div>
      <div style={hsYClipConversionTableWrapStyle} role="table" aria-label={t("hs_y.clip_conversion_title")}>
        <div role="row" style={hsYClipConversionGridStyle}>
          {[t("hs_y.clip_formula_source"), "Final_LTM_OE(Clip%)", "Pseudo Delta-Y", "GreenS Delta-Y", "BT_Y"].map((label) =>
            <div key={label} role="columnheader" style={{ ...hsYClipConversionHeaderCellStyle, whiteSpace: "nowrap" }}>{label}</div>)}
        </div>
        <div role="row" style={hsYClipConversionGridStyle}>
          <div role="rowheader" style={hsYClipConversionLabelStyle}>{t("hs_y.clip_conversion_exif")}</div>
          {[
            { value: exifOeClipText, style: hsYClipConversionOeStyle },
            { value: exifPseudoText, style: hsYClipConversionPseudoStyle },
            { value: formatComputedNumber(finalY.greenSuppressDelta), style: hsYClipConversionValueStyle },
            { value: formatComputedNumber(finalY.exifBtFinalY), style: hsYClipConversionValueStyle },
          ].map(({ value, style }, index) => <div key={index} role="cell" style={style}>{value}</div>)}
        </div>
        <div role="row" style={hsYClipConversionGridStyle}>
          <div role="rowheader" style={hsYClipConversionLabelStyle}>{t("hs_y.parameter_value")}</div>
          {[
            { value: parameterOeClipText, style: hsYClipConversionOeStyle },
            { value: formatOneDecimalNumber(result.value), style: hsYClipConversionPseudoStyle },
            { value: formatComputedNumber(finalY.greenSuppressDelta), style: hsYClipConversionValueStyle },
            { value: formatOneDecimalNumber(finalY.parameterBtFinalY), style: hsYClipConversionValueStyle },
          ].map(({ value, style }, index) => <div key={index} role="cell" style={style}>{value}</div>)}
        </div>
      </div>
    </div>
    {!Number.isFinite(parseFiniteNumber(parameterClipValue)) && <div style={hsYPseudoResultStyle} role="note">
      <span style={hsYPseudoMissingStyle}>{t("hs_y.clip_missing")}</span>
    </div>}
  </div>;
}

function formatHsYValue(value: string | null): string {
  return value === null ? "-" : formatComputedNumber(parseFiniteNumber(value));
}

function HsYHistogramCard({ expanded, onExpandedChange, values, darkMetering, middleMetering, brightMetering, rangeLegend }: {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  values: { DT: number; MT: number; BT: number };
  darkMetering: string;
  middleMetering: string;
  brightMetering: string;
  rangeLegend?: ReactNode;
}) {
  const { t } = useTranslation();
  const width = 760;
  const height = 250;
  const left = 24;
  const right = 38;
  const top = 42;
  const bottom = 1;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const finite = [values.DT, values.MT, values.BT].filter(Number.isFinite);
  const max = Math.max(1024, ...finite, 1) * 1.1;
  const x = (value: number) => left + (Number.isFinite(value) ? clamp(value / max, 0, 1) : 0) * plotW;
  const darkBoundaryX = left + plotW * 0.2;
  const middleCenterX = left + plotW * 0.5;
  const brightBoundaryX = left + plotW * 0.8;
  const darkValueX = left + plotW * 0.1;
  const middleValueX = middleCenterX;
  const brightValueX = x(values.BT);
  const curve = `M ${left} ${top + plotH} C ${left + plotW * 0.12} ${top + plotH * 0.35}, ${left + plotW * 0.2} ${top + plotH * 0.2}, ${left + plotW * 0.34} ${top + plotH * 0.62} S ${left + plotW * 0.58} ${top + plotH * 0.9}, ${left + plotW * 0.76} ${top + plotH * 0.48} S ${left + plotW * 0.96} ${top + plotH * 0.18}, ${left + plotW} ${top + plotH * 0.3}`;
  const toggleLabel = t(expanded ? "hs_y.collapse" : "hs_y.expand");
  return <div style={hsYHistogramCardStyle}>
    <div style={hsYHistogramHeaderStyle}>
      <span>{t("hs_y.histogram_title")}</span>
      <div style={hsYHistogramHeaderActionsStyle}>
        <span style={hsYHistogramHintStyle}>
          {`DR's DT%: ${darkMetering} · DR's MT%: ${middleMetering} · DR's BT%: ${brightMetering} · ${t("hs_y.histogram_hint")}`}
        </span>
        <button type="button" title={toggleLabel} aria-label={toggleLabel} aria-expanded={expanded}
          onClick={() => onExpandedChange(!expanded)} style={hsSourceButtonStyle(true)}>
          {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
        </button>
      </div>
    </div>
    {expanded && <div style={hsYHistogramStageStyle}>
    <svg viewBox={`0 0 ${width} ${height}`} style={hsYHistogramSvgStyle} role="img" aria-label="HS Y value histogram visualization">
      <rect x={left} y={top} width={darkBoundaryX - left} height={plotH} style={hsYDarkZoneStyle} />
      <rect x={darkBoundaryX} y={top} width={brightBoundaryX - darkBoundaryX} height={plotH} style={hsYMiddleZoneStyle} />
      <rect x={brightBoundaryX} y={top} width={width - right - brightBoundaryX} height={plotH} style={hsYBrightZoneStyle} />
      <line x1={left} y1={top + plotH} x2={left} y2={6} style={hsYAxisStyle} />
      <line x1={left} y1={top + plotH} x2={width - right + 8} y2={top + plotH} style={hsYAxisStyle} />
      <path d={`M ${left} ${0} L ${left - 6} ${14} L ${left + 6} ${14} Z`} style={hsYArrowStyle} />
      <path d={`M ${width - right + 14} ${top + plotH} L ${width - right + 2} ${top + plotH - 6} L ${width - right + 2} ${top + plotH + 6} Z`} style={hsYArrowStyle} />
      <path d={curve} style={hsYCurveStyle} />
      {[[darkValueX, "DR_DT_Y", values.DT, "var(--colorPaletteGreenForeground1)"], [middleValueX, "DR_MT_Y", values.MT, "var(--colorPaletteBlueForeground2)"], [brightValueX, "DR_BT_Y", values.BT, "var(--colorPaletteRedForeground1)"]].map(([lineX, label, value, color]) => (
        <g key={label}>
          <line x1={lineX as number} y1={top} x2={lineX as number} y2={top + plotH} stroke={color as string} strokeDasharray="3 3" strokeWidth="1.4" />
          <text x={clamp(lineX as number, left + 4, width - right - 4)} y={24}
            textAnchor={(lineX as number) <= left + 70 ? "start" : (lineX as number) >= width - right - 70 ? "end" : "middle"}
            fill={color as string} stroke="var(--colorNeutralBackground1)" strokeWidth="4" paintOrder="stroke"
            style={hsYLabelTextStyle}>{`${label as string}: ${formatFiniteHistogramY(value as number)}`}</text>
        </g>
      ))}
      <text x={(left + darkBoundaryX) / 2} y={top + 20} textAnchor="middle" stroke="var(--colorNeutralBackground1)" strokeWidth="4" paintOrder="stroke" style={hsYZoneTextStyle}>Dark Tone</text>
      <text x={(darkBoundaryX + brightBoundaryX) / 2} y={top + 20} textAnchor="middle" stroke="var(--colorNeutralBackground1)" strokeWidth="4" paintOrder="stroke" style={hsYZoneTextStyle}>Middle Tone</text>
      <text x={(brightBoundaryX + width - right) / 2} y={top + 20} textAnchor="middle" stroke="var(--colorNeutralBackground1)" strokeWidth="4" paintOrder="stroke" style={hsYZoneTextStyle}>Bright Tone</text>
    </svg>
      {rangeLegend}
    </div>}
  </div>;
}

function formatFiniteHistogramY(value: number): string {
  return Number.isFinite(value) ? formatComputedNumber(value) : "-";
}

function HsWeightCard({
  domId,
  source,
  bvValue,
  b2dValue,
  midValue,
  wetValues,
  sourceDraftText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
  onInterpolatedChange,
  initialExpanded,
  onExpandedChange,
}: {
  domId?: string;
  source: HsWeightSource | null;
  bvValue: string | null;
  b2dValue: string | null;
  midValue: string | null;
  wetValues: Record<HsWeightToneId, string | null>;
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  onInterpolatedChange?: (values: Partial<Record<HsWeightToneId, number>>) => void;
  initialExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initialExpanded ?? true);
  const [editableSource, setEditableSource] = useState(source);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  useEffect(() => {
    setExpanded(initialExpanded ?? true);
  }, [initialExpanded]);
  useEffect(() => {
    setEditableSource(source);
  }, [source]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);
  const bv = parseFiniteNumber(bvValue);
  const b2d = parseFiniteNumber(b2dValue);
  const mid = parseFiniteNumber(midValue);
  const interpolatedValues = useMemo<Partial<Record<HsWeightToneId, number>>>(() =>
    Object.fromEntries(
      HS_WEIGHT_RESULT_ITEMS.map((item) => [
        item.id,
        editableSource ? interpolateHsWeightSource(editableSource, hsWeightChannelIndex(item.id), bv, b2d, mid) : NaN,
      ]),
    ) as Partial<Record<HsWeightToneId, number>>,
  [b2d, bv, editableSource, mid]);
  useLayoutEffect(() => {
    onInterpolatedChange?.(interpolatedValues);
  }, [interpolatedValues, onInterpolatedChange]);
  const resultItems = HS_WEIGHT_RESULT_ITEMS.map((item) => {
    const interpolated = interpolatedValues[item.id] ?? NaN;
    return {
      ...item,
      wetText: formatHsWeightWetValue(wetValues[item.id]),
      interpolatedText: formatHsWeightInterpolatedValue(interpolated),
    };
  });
  const selected = locateHsWeightSelection(editableSource, bv, b2d, mid);
  const selectedPointText = formatHsSelectedPoint(bv, b2d, mid);
  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);

  const tableDirty = useMemo(() => hsWeightHasUnsavedChanges(editableSource, sourceDraftText, sourceSavedText),
    [editableSource, sourceDraftText, sourceSavedText]);

  const previewWeightCell = (target: HsWeightCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    setEditableSource((current) => current ? previewHsWeightSourceTarget(current, target, trimmed) : current);
  };

  const updateWeightCell = (target: HsWeightCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const field = getHsWeightTargetField(editableSource, target);
    if (!field) return false;
    const nextText = replaceHsWeightCellInSourceText(sourceDraftTextRef.current, editableSource, field, trimmed);
    if (nextText === null) return false;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateHsWeightSourceField(current, field, trimmed) : current);
    return true;
  };

  return (
    <section id={domId} style={hsMetricCardStyle}>
      <div style={thresholdHeaderStyle}>
        <div style={thresholdTitleStyle}>HS Weight</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button
            type="button"
            title="跳转到 HS Weight 源码"
            aria-label="跳转到 HS Weight 源码"
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.("HS.Weight", {
              paths: [HS_WEIGHT_BV_PATH, HS_WEIGHT_DR_B2D_PATH, HS_WEIGHT_MID_PATH, HS_WEIGHT_VALUE_PATH],
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
          title={expanded ? "折叠 HS Weight" : "展开 HS Weight"}
          aria-label={expanded ? "折叠 HS Weight" : "展开 HS Weight"}
            aria-expanded={expanded}
            onClick={() => {
              const next = !expanded;
              setExpanded(next);
              onExpandedChange?.(next);
            }}
            style={hsSourceButtonStyle(true)}
          >
            {expanded ? <ChevronUp24Regular className="h-4 w-4" /> : <ChevronDown24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={thresholdFormulaStyle}>
        <strong style={hsWeightSelectedPointStyle}>{selectedPointText}</strong>
        <span style={hsWeightFormulaTextStyle}>
          {"("}
          {resultItems.map((item, index) => (
            <Fragment key={item.id}>
              {index > 0 && <span>, </span>}
              <span>{item.label}:</span>
              <span style={hsWeightWetValueStyle}>{item.wetText}</span>
              <span>|</span>
              <span style={hsWeightInterpolatedValueStyle}>{item.interpolatedText}</span>
            </Fragment>
          ))}
          {")"}
        </span>
      </div>
      {expanded && <div style={hsWeightBodyStyle}>
        <div style={hsWeightTableWrapStyle}>
          {editableSource ? (
            <HsWeightGrid
              source={editableSource}
              selected={selected}
              editable={canEdit}
              onCellPreview={previewWeightCell}
              onCellCommit={updateWeightCell}
              onCellSourceJump={(field, value) => {
                if (!onSourceJump) return;
                const ordinal = orderedSourceFieldsOnLine(editableSource.fields, field.line)
                  .findIndex((item) => sameFieldEntry(item, field));
                onSourceJump("HS.Weight.cell", {
                  paths: [field.path], jump_to: "first", highlight: "ranges",
                }, { selection: {
                  line: field.line, value, ordinal,
                  columnStart: field.column_start, columnEnd: field.column_end,
                } });
              }}
            />
          ) : (
            <div style={hsWeightPendingStyle}>loading...</div>
          )}
        </div>
      </div>}
    </section>
  );
}

function HsWeightGrid({
  source,
  selected,
  editable,
  onCellPreview,
  onCellCommit,
  onCellSourceJump,
}: {
  source: HsWeightSource | null;
  selected: HsWeightSelection;
  editable: boolean;
  onCellPreview?: (target: HsWeightCellTarget, value: string) => void;
  onCellCommit?: (target: HsWeightCellTarget, value: string) => boolean | void;
  onCellSourceJump?: (field: FieldEntry, value: string) => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState({ scale: 1, width: 0, height: 0 });
  const bvAxis = source?.bvAxis ?? [];
  const midAxis = source?.midAxis ?? [];
  const displayMidAxis = midAxis.length > 0 ? midAxis : [NaN];
  const midColumnCount = displayMidAxis.length;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const sheet = sheetRef.current;
    if (!viewport || !sheet) return;

    let frame = 0;
    const measure = () => {
      const naturalWidth = Math.max(1, sheet.offsetWidth, sheet.scrollWidth);
      const naturalHeight = Math.max(1, sheet.offsetHeight, sheet.scrollHeight);
      const availableWidth = Math.max(1, viewport.clientWidth);
      const scale = availableWidth / naturalWidth;
      const width = naturalWidth * scale;
      const height = naturalHeight * scale;
      setFit((current) =>
        Math.abs(current.scale - scale) < 0.0001 &&
        Math.abs(current.width - width) < 0.5 &&
        Math.abs(current.height - height) < 0.5
          ? current
          : { scale, width, height },
      );
    };
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };

    measure();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(sheet);
    window.addEventListener("resize", update);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [midColumnCount]);

  return (
    <div ref={viewportRef} style={hsWeightScaleViewportStyle}>
      <div style={hsWeightScaleSlotStyle(fit.width, fit.height)}>
        <div
          ref={sheetRef}
          style={{
            ...hsWeightSheetStyle(midColumnCount),
            ...hsWeightScaledSheetStyle(fit.scale),
          }}
        >
          <div style={hsWeightHeaderGridStyle(midColumnCount)}>
            <div style={hsWeightAxisHeaderStyle("bv")}>BV</div>
            <div style={hsWeightAxisHeaderStyle("dr")}>DR:B2D</div>
            <div style={hsWeightMidGroupHeaderStyle(midColumnCount)}>Mid%</div>
            {displayMidAxis.map((mid, midIndex) => {
              const field = source?.midAxisFields[midIndex] ?? null;
              return (
                <HsWeightEditableCell
                  key={midIndex}
                  value={field?.value ?? formatHsWeightCell(mid)}
                  editable={editable && Boolean(field)}
                  title="Mid%"
                  style={hsWeightMidHeaderStyle(selected.midIndexes.has(midIndex))}
                  onPreview={(value) => onCellPreview?.({ kind: "mid", midIndex }, value)}
                  onCommit={(value) => onCellCommit?.({ kind: "mid", midIndex }, value)}
                  onSourceJump={field && onCellSourceJump ? (value) => onCellSourceJump(field, value) : undefined}
                />
              );
            })}
          </div>
          {bvAxis.map((bv, bvIndex) => {
            const drAxis = source?.drB2dRows[bvIndex] ?? [];
            const bvField = source?.bvAxisFields[bvIndex] ?? null;
            return (
            <div key={bvIndex} style={hsWeightBvGroupGridStyle(midColumnCount, bvIndex > 0)}>
              <HsWeightEditableCell
                value={bvField?.value ?? formatHsWeightCell(bv)}
                editable={editable && Boolean(bvField)}
                title="BV"
                style={hsWeightBvHeaderStyle(selected.bvIndexes.has(bvIndex), drAxis.length)}
                onPreview={(value) => onCellPreview?.({ kind: "bv", bvIndex }, value)}
                onCommit={(value) => onCellCommit?.({ kind: "bv", bvIndex }, value)}
                onSourceJump={bvField && onCellSourceJump ? (value) => onCellSourceJump(bvField, value) : undefined}
              />
              <div style={hsWeightB2dColumnStyle}>
                {drAxis.map((dr, drIndex) => {
                  const field = source?.drB2dFields[bvIndex]?.[drIndex] ?? null;
                  return (
                    <HsWeightEditableCell
                      key={`${bvIndex}:${drIndex}`}
                      value={field?.value ?? formatHsWeightCell(dr)}
                      editable={editable && Boolean(field)}
                      title="DR:B2D"
                      style={hsWeightB2dCellStyle(Boolean(selected.drIndexesByBv.get(bvIndex)?.has(drIndex)))}
                      onPreview={(value) => onCellPreview?.({ kind: "dr", bvIndex, drIndex }, value)}
                      onCommit={(value) => onCellCommit?.({ kind: "dr", bvIndex, drIndex }, value)}
                      onSourceJump={field && onCellSourceJump ? (value) => onCellSourceJump(field, value) : undefined}
                    />
                  );
                })}
              </div>
              {displayMidAxis.map((_, midIndex) => (
                <div key={`${bvIndex}:${midIndex}`} style={hsWeightMiniTableWrapStyle(selected.bvIndexes.has(bvIndex) && selected.midIndexes.has(midIndex))}>
                  <div style={hsWeightMiniTableStyle}>
                    {drAxis.map((_, drIndex) => (
                      <Fragment key={`${bvIndex}:${midIndex}:${drIndex}`}>
                        {HS_WEIGHT_CHANNELS.map((channel, channelIndex) => {
                          const value = source ? getHsWeightCell(source, bvIndex, drIndex, midIndex, channelIndex) : NaN;
                          const field = source?.valueFields[bvIndex]?.[drIndex]?.[midIndex]?.[channelIndex] ?? null;
                          const selectedCell = selected.bvIndexes.has(bvIndex)
                            && Boolean(selected.drIndexesByBv.get(bvIndex)?.has(drIndex))
                            && selected.midIndexes.has(midIndex);
                          return (
                            <HsWeightEditableCell
                              key={channel.id}
                              value={field?.value ?? formatHsWeightCell(value)}
                              editable={editable && Boolean(field)}
                              title={channel.id}
                              style={hsWeightMiniCellStyle(channel.id, selectedCell, channelIndex)}
                              onPreview={(nextValue) => onCellPreview?.({
                                kind: "value",
                                bvIndex,
                                drIndex,
                                midIndex,
                                channelIndex,
                              }, nextValue)}
                              onSourceJump={field && onCellSourceJump ? (nextValue) => onCellSourceJump(field, nextValue) : undefined}
                              onCommit={(nextValue) => onCellCommit?.({
                                kind: "value",
                                bvIndex,
                                drIndex,
                                midIndex,
                                channelIndex,
                              }, nextValue)}
                            />
                          );
                        })}
                        {drIndex < drAxis.length - 1 && <div style={hsWeightMiniRowDividerStyle} />}
                      </Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

function HsWeightEditableCell({
  value,
  editable,
  title,
  style,
  onPreview,
  onCommit,
  onSourceJump,
  dimZero = true,
}: {
  value: string;
  editable: boolean;
  title: string;
  style: CSSProperties;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
  dimZero?: boolean;
}) {
  return (
    <EditableNumberTableCell
      value={value}
      editable={editable}
      ariaLabel={title}
      frameStyle={({ focused, draftValue }) => editableCellFrameStyle(
        dimZero && isHsWeightZeroCellText(draftValue) ? { ...style, color: HS_WEIGHT_ZERO_TEXT_COLOR } : style,
        focused,
      )}
      inputStyle={({ editable: cellEditable }) => hsWeightCellInputStyle(cellEditable)}
      onPreview={onPreview}
      onCommit={onCommit}
      onSourceJump={onSourceJump}
      commitBeforeSourceJump={Boolean(onSourceJump)}
    />
  );
}

function countHsAreaHits(source: HsAreaSource, points: HsAreaHeatmapPoint[]): number[][] {
  const counts = source.rowHeaders.map(() => source.columnHeaders.map(() => 0));
  for (const { bv, axis } of points) {
    const rows = boundsForTableAxis(bv, source.rowHeaders).points;
    const columns = boundsForTableAxis(axis, source.columnHeaders).points;
    for (const row of rows) {
      for (const column of columns) counts[row.index][column.index] += 1;
    }
  }
  return counts;
}

function hsAreaHitPaths(source: HsAreaSource, points: HsAreaHeatmapPoint[], rowIndex: number, columnIndex: number): string[] {
  return [...new Set(points.filter(({ bv, axis }) =>
    boundsForTableAxis(bv, source.rowHeaders).points.some((row) => row.index === rowIndex)
    && boundsForTableAxis(axis, source.columnHeaders).points.some((column) => column.index === columnIndex),
  ).map(({ path }) => path))];
}

function HsAreaCard({
  domId,
  title,
  heatmapKey,
  source,
  bvValue,
  axisValue,
  axisLabel,
  thdLabel,
  thdValue,
  cornerLabel,
  sourceJumpLabel,
  sourcePaths,
  sourceDraftText,
  sourceSavedText,
  onSourceDraftTextChange,
  onSaveSourceDraft,
  onSourceJump,
  heatmapPoints,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onHeatmapRequest,
  headerExtraRows,
  onInterpolatedChange,
  layoutColumns,
  preferVerticalLayout,
  onLayoutToggle,
  onLayoutReset,
}: {
  domId?: string;
  title: string;
  heatmapKey: string;
  source: HsAreaSource | null;
  bvValue: string | null;
  axisValue: string | null;
  axisLabel: string;
  thdLabel: string;
  thdValue: string | null;
  cornerLabel: string;
  sourceJumpLabel: string;
  sourcePaths: string[];
  sourceDraftText?: string | null;
  sourceSavedText?: string | null;
  onSourceDraftTextChange?: (text: string) => void;
  onSaveSourceDraft?: () => Promise<void>;
  onSourceJump?: (label: string, spec: CardSourceSpec, details?: ChartSourceJumpDetails) => void;
  heatmapPoints: HsAreaHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onHeatmapRequest: () => void;
  headerExtraRows: number;
  onInterpolatedChange?: (value: number) => void;
  layoutColumns: HsAreaLayoutColumns;
  preferVerticalLayout: boolean;
  onLayoutToggle: () => void;
  onLayoutReset: () => void;
}) {
  const [editableSource, setEditableSource] = useState(source);
  const { showHeatmap, showHitCounts, updateHeatmapMode } = useChartTableHeatmapMode(heatmapKey);
  const sourceDraftTextRef = useRef(sourceDraftText ?? "");
  const layoutLabel = layoutColumns === 3 ? "三张并排" : layoutColumns === 2 ? "上二下一" : "三张竖排";
  useEffect(() => {
    setEditableSource(source);
  }, [source]);
  useEffect(() => {
    sourceDraftTextRef.current = sourceDraftText ?? "";
  }, [sourceDraftText]);
  const bv = parseFiniteNumber(bvValue);
  const axis = parseFiniteNumber(axisValue);
  const interpolatedThd = editableSource ? interpolateHsAreaSource(editableSource, bv, axis) : NaN;
  useLayoutEffect(() => {
    onInterpolatedChange?.(interpolatedThd);
  }, [interpolatedThd, onInterpolatedChange]);
  const selected = locateHsAreaSelection(editableSource, bv, axis);
  const canEdit = Boolean(onSourceDraftTextChange && sourceDraftText !== null && sourceDraftText !== undefined);
  const tableDirty = useMemo(() => {
    if (!editableSource || !sourceDraftText || !sourceSavedText || sourceDraftText === sourceSavedText) return false;
    const draftLines = faceSourceLines(sourceDraftText);
    const savedLines = faceSourceLines(sourceSavedText);
    const fields = [
      ...editableSource.rowHeaderFields,
      ...editableSource.columnHeaderFields,
      ...editableSource.valueFields.flat(),
    ];
    return fields.some((field) => {
      if (!field || draftLines[field.line - 1] === savedLines[field.line - 1]) return false;
      const draft = sourceFieldNumber(sourceDraftText, field, editableSource.fields);
      const saved = sourceFieldNumber(sourceSavedText, field, editableSource.fields);
      return Number.isFinite(draft) && Number.isFinite(saved) && draft !== saved;
    });
  }, [editableSource, sourceDraftText, sourceSavedText]);
  const heatmapCounts = useMemo(() => editableSource && showHeatmap
    ? countHsAreaHits(editableSource, heatmapPoints) : [],
  [editableSource, heatmapPoints, showHeatmap]);
  const maxHeatmapCount = Math.max(0, ...heatmapCounts.flat());

  const previewAreaCell = (target: HsAreaCellTarget, nextValue: string) => {
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return;
    setEditableSource((current) => current ? previewHsAreaSourceTarget(current, target, trimmed) : current);
  };

  const updateAreaCell = (target: HsAreaCellTarget, nextValue: string): boolean => {
    if (!editableSource) return false;
    const trimmed = nextValue.trim();
    if (!isSourceNumberText(trimmed)) return false;
    const field = getHsAreaTargetField(editableSource, target);
    if (!field) return false;
    const nextText = replaceHsAreaCellInSourceText(sourceDraftTextRef.current, editableSource, field, trimmed);
    if (nextText === null) return false;
    sourceDraftTextRef.current = nextText;
    onSourceDraftTextChange?.(nextText);
    setEditableSource((current) => current ? updateHsAreaSourceField(current, field, trimmed) : current);
    return true;
  };
  const jumpToAreaCellSource = (field: FieldEntry, target: HsAreaCellTarget, value: string) => {
    if (!editableSource || !onSourceJump) return;
    const fieldsOnLine = orderedSourceFieldsOnLine(editableSource.fields, field.line);
    const ordinal = fieldsOnLine.findIndex((item) => sameFieldEntry(item, field));
    const suffix = target.kind === "value" ? `${target.rowIndex}.${target.columnIndex}`
      : target.kind === "rowHeader" ? `BV.${target.rowIndex}` : `${axisLabel}.${target.columnIndex}`;
    onSourceJump(`${sourceJumpLabel}.${suffix}`, {
      paths: [field.path], jump_to: "first", highlight: "ranges",
    }, { selection: { line: field.line, value, ordinal } });
  };

  return (
    <section id={domId} style={{ ...hsMetricCardStyle, borderBottom: 0, display: "flex", flexDirection: "column", width: "100%", minWidth: 0, minHeight: 0, height: "100%", margin: 0, boxSizing: "border-box" }}>
      <div style={{ ...thresholdHeaderStyle, background: faceBvDrCardHeaderStyle.background }}>
        <div style={thresholdTitleStyle}>{title}</div>
        <div style={thresholdGroupActionsStyle}>
          <FaceTableSaveButton dirty={tableDirty} onSave={onSaveSourceDraft} />
          <button
            type="button"
            title={showHeatmap
              ? `左键关闭热力图，右键切换${showHitCounts ? "参数值" : "命中数"}`
              : `显示 ${title} 笛卡尔热力图`}
            aria-label={showHeatmap ? `关闭 ${title} 笛卡尔热力图` : `显示 ${title} 笛卡尔热力图`}
            aria-pressed={showHeatmap}
            disabled={!editableSource}
            onClick={() => {
              if (!showHeatmap) onHeatmapRequest();
              updateHeatmapMode(!showHeatmap, showHitCounts);
            }}
            onContextMenu={(event) => {
              if (!showHeatmap) return;
              event.preventDefault();
              updateHeatmapMode(true, !showHitCounts);
            }}
            style={{ ...groupSourceButtonStyle(Boolean(editableSource)), background: showHeatmap ? "var(--colorBrandBackground2)" : undefined }}
          >
            <DataHistogram24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={`跳转到${title}源码`}
            aria-label={`跳转到${title}源码`}
            disabled={!onSourceJump}
            onClick={() => onSourceJump?.(sourceJumpLabel, {
              paths: sourcePaths,
              jump_to: "first",
              highlight: "ranges",
            })}
            style={groupSourceButtonStyle(Boolean(onSourceJump))}
          >
            <Code24Regular className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={`当前：${layoutLabel}；左键切换${preferVerticalLayout ? "水平" : "垂直"}布局，右键恢复自动布局`}
            aria-label={`当前${layoutLabel}，将三个 HS Area 卡片切换为${preferVerticalLayout ? "水平" : "垂直"}布局`}
            onClick={onLayoutToggle}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onLayoutReset();
            }}
            style={hsSourceButtonStyle(true)}
          >
            {layoutColumns === 3 ? <LayoutColumnThree24Regular className="h-4 w-4" />
              : layoutColumns === 2 ? <LayoutRowTwoSplitTop24Regular className="h-4 w-4" />
              : <LayoutRowThree24Regular className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div style={thresholdFormulaStyle}>
        <strong style={hsWeightSelectedPointStyle}>
          BV {formatComputedNumber(bv)} / {axisLabel} {formatComputedNumber(axis)}
        </strong>
        <span style={hsWeightFormulaTextStyle}>
          <span>{thdLabel}:</span>
          <span style={hsWeightWetValueStyle}>{formatHsAreaReadoutValue(thdValue)}</span>
          <span>|</span>
          <span style={hsWeightInterpolatedValueStyle}>{formatComputedNumber(interpolatedThd)}</span>
        </span>
      </div>
      <div style={{ ...hsDarkAreaBodyStyle, flex: "1 1 auto", minHeight: 0 }}>
        {editableSource ? (
          <HsAreaGrid
            source={editableSource}
            headerExtraRows={headerExtraRows}
            selected={selected}
            editable={canEdit}
            cornerLabel={cornerLabel}
            columnLabel={axisLabel}
            heatmapCounts={heatmapCounts}
            maxHeatmapCount={maxHeatmapCount}
            showHeatmap={showHeatmap}
            showHitCounts={showHitCounts}
            heatmapPoints={heatmapPoints}
            onSelectHeatmapImages={onSelectHeatmapImages}
            heatmapLoading={heatmapLoading}
            heatmapFailed={heatmapFailed}
            onCellPreview={previewAreaCell}
            onCellCommit={updateAreaCell}
            onCellSourceJump={jumpToAreaCellSource}
          />
        ) : (
          <div style={hsWeightPendingStyle}>loading...</div>
        )}
      </div>
    </section>
  );
}

function HsAreaGrid({
  source,
  headerExtraRows,
  selected,
  editable,
  cornerLabel,
  columnLabel,
  heatmapCounts,
  maxHeatmapCount,
  showHeatmap,
  showHitCounts,
  heatmapPoints,
  onSelectHeatmapImages,
  heatmapLoading,
  heatmapFailed,
  onCellPreview,
  onCellCommit,
  onCellSourceJump,
}: {
  source: HsAreaSource | null;
  headerExtraRows: number;
  selected: HsAreaSelection;
  editable: boolean;
  cornerLabel: string;
  columnLabel: string;
  heatmapCounts: number[][];
  maxHeatmapCount: number;
  showHeatmap: boolean;
  showHitCounts: boolean;
  heatmapPoints: HsAreaHeatmapPoint[];
  onSelectHeatmapImages?: (paths: string[], options?: { toggle?: boolean; focusPath?: string }) => void;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onCellPreview?: (target: HsAreaCellTarget, value: string) => void;
  onCellCommit?: (target: HsAreaCellTarget, value: string) => boolean | void;
  onCellSourceJump?: (field: FieldEntry, target: HsAreaCellTarget, value: string) => void;
}) {
  const rowCount = Math.max(1, source?.rowCount ?? 1);
  const columnCount = Math.max(1, source?.columnCount ?? 1);

  return (
    <div style={hsDarkAreaTableWrapStyle}>
      <div style={{ ...hsDarkAreaGridStyle(columnCount, headerExtraRows, rowCount), height: "100%" }}>
        <div style={{
          ...hsDarkAreaCornerStyle,
          background: faceBvDrCornerCellStyle.background,
          color: faceBvDrCornerCellStyle.color,
        }} title={cornerLabel} aria-label={cornerLabel}>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 100 100" preserveAspectRatio="none" style={faceBvDrCornerDiagonalStyle}>
            <line x1="0" y1="0" x2="100" y2="100" stroke="var(--colorNeutralStroke1)" vectorEffect="non-scaling-stroke" />
          </svg>
          <span style={faceBvDrCornerBvStyle}>BV</span>
          <span style={faceBvDrCornerDrStyle}>{columnLabel}</span>
        </div>
        {Array.from({ length: columnCount }, (_, columnIndex) => {
          const field = source?.columnHeaderFields[columnIndex] ?? null;
          const value = source?.columnHeaders[columnIndex] ?? NaN;
          return (
            <HsWeightEditableCell
              key={`column:${columnIndex}`}
              value={field?.value ?? formatHsAreaAxisValue(value, columnIndex, "C")}
              editable={editable && Boolean(field)}
              title=""
              style={faceBvDrColumnHeaderStyle(selected.columnIndexes.has(columnIndex))}
              onPreview={(nextValue) => onCellPreview?.({ kind: "columnHeader", columnIndex }, nextValue)}
              onCommit={(nextValue) => onCellCommit?.({ kind: "columnHeader", columnIndex }, nextValue)}
              onSourceJump={field && onCellSourceJump
                ? (currentValue) => onCellSourceJump(field, { kind: "columnHeader", columnIndex }, currentValue)
                : undefined}
            />
          );
        })}
        {Array.from({ length: rowCount }, (_, rowIndex) => {
          const rowField = source?.rowHeaderFields[rowIndex] ?? null;
          const rowValue = source?.rowHeaders[rowIndex] ?? NaN;
          return (
            <Fragment key={`row:${rowIndex}`}>
              <HsWeightEditableCell
                value={rowField?.value ?? formatHsAreaAxisValue(rowValue, rowIndex, "R")}
                editable={editable && Boolean(rowField)}
                title=""
                style={hsDarkAreaRowHeaderStyle(selected.rowIndexes.has(rowIndex))}
                onPreview={(nextValue) => onCellPreview?.({ kind: "rowHeader", rowIndex }, nextValue)}
                onCommit={(nextValue) => onCellCommit?.({ kind: "rowHeader", rowIndex }, nextValue)}
                onSourceJump={rowField && onCellSourceJump
                  ? (currentValue) => onCellSourceJump(rowField, { kind: "rowHeader", rowIndex }, currentValue)
                  : undefined}
              />
              {Array.from({ length: columnCount }, (_, columnIndex) => {
                const field = source?.valueFields[rowIndex]?.[columnIndex] ?? null;
                const value = source?.values[rowIndex]?.[columnIndex] ?? NaN;
                const active = selected.rowIndexes.has(rowIndex) && selected.columnIndexes.has(columnIndex);
                const hitCount = heatmapCounts[rowIndex]?.[columnIndex] ?? 0;
                const heatmapStatus = heatmapLoading ? "统计中" : heatmapFailed ? "读取失败" : `${hitCount} 张图片命中`;
                if (showHeatmap && showHitCounts) return (
                  <button
                    key={`cell:${rowIndex}:${columnIndex}`}
                    type="button"
                    style={{
                      ...faceBvDrHeatCellStyle(hitCount, maxHeatmapCount, active),
                      appearance: "none", borderTop: 0, borderLeft: 0, font: "inherit", cursor: "pointer",
                    }}
                    title={heatmapStatus}
                    aria-label={`HS Area BV 第 ${rowIndex + 1} 行，${columnLabel} 第 ${columnIndex + 1} 列，${heatmapStatus}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (source && !heatmapLoading && !heatmapFailed) {
                        onSelectHeatmapImages?.(hsAreaHitPaths(source, heatmapPoints, rowIndex, columnIndex));
                      }
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (field && onCellSourceJump) {
                        onCellSourceJump(field, { kind: "value", rowIndex, columnIndex }, field.value);
                      }
                    }}
                  >
                    {heatmapLoading ? "…" : heatmapFailed ? "-" : hitCount}
                  </button>
                );
                return (
                  <HsWeightEditableCell
                    key={`cell:${rowIndex}:${columnIndex}`}
                    value={field?.value ?? formatHsAreaCellValue(value)}
                    editable={editable && Boolean(field)}
                    title={showHeatmap ? heatmapStatus : ""}
                    style={showHeatmap ? faceBvDrHeatCellStyle(hitCount, maxHeatmapCount, active) : hsDarkAreaDataCellStyle(active)}
                    onPreview={(nextValue) => onCellPreview?.({ kind: "value", rowIndex, columnIndex }, nextValue)}
                    onCommit={(nextValue) => onCellCommit?.({ kind: "value", rowIndex, columnIndex }, nextValue)}
                    onSourceJump={field && onCellSourceJump
                      ? (currentValue) => onCellSourceJump(field, { kind: "value", rowIndex, columnIndex }, currentValue)
                      : undefined}
                  />
                );
              })}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function ThresholdCompactReadout({ label, value, fillHeight = false }: { label: string; value: string; fillHeight?: boolean }) {
  return (
    <div style={compactReadoutStyle(fillHeight)}>
      <span style={compactReadoutLabelStyle}>{label}</span>
      <span style={compactReadoutValueStyle}>{value}</span>
    </div>
  );
}

function BindingIconButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      style={bindingIconButtonStyle}
    >
      <TableLink24Regular className="h-4 w-4" />
    </button>
  );
}

function BindingEditorPanel({
  title,
  entries,
  loading,
  message,
  onClose,
  onApply,
  onReset,
  onSourceJump,
}: {
  title: string;
  entries: BindingEntry[];
  loading: boolean;
  message: string | null;
  onClose: () => void;
  onApply: (entries: BindingEntry[]) => void | Promise<void>;
  onReset: () => void;
  onSourceJump?: (entry: BindingEntry) => void;
}) {
  const [draftEntries, setDraftEntries] = useState(entries);

  useEffect(() => {
    setDraftEntries(entries);
  }, [entries]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [onClose]);

  const updatePath = (id: string, path: string) => {
    setDraftEntries((current) =>
      current.map((entry) => entry.id === id ? { ...entry, path } : entry),
    );
  };

  return (
    <div style={bindingPanelBackdropStyle}>
      <div style={bindingPanelStyle}>
        <div style={bindingPanelHeaderStyle}>
          <strong>{title}</strong>
          <button type="button" onClick={onClose} style={bindingCloseButtonStyle}>×</button>
        </div>
        <div style={bindingPanelBodyStyle}>
          {draftEntries.map((entry) => {
            const path = entry.path.trim();
            const canJump = Boolean(onSourceJump && path);
            const jumpLabel = path ? `进入源码映射更换 paths：${path}` : "请先填写 paths";
            return (
              <div key={entry.id} style={bindingEntryStyle}>
                <div style={bindingEntryLabelStyle}>{entry.label}</div>
                <input
                  value={entry.path}
                  onChange={(event) => updatePath(entry.id, event.target.value)}
                  spellCheck={false}
                  style={bindingPathInputStyle}
                />
                <button
                  type="button"
                  aria-label={jumpLabel}
                  disabled={!canJump}
                  onClick={() => {
                    if (!canJump) return;
                    onSourceJump?.({ ...entry, path });
                  }}
                  style={bindingSourceJumpButtonStyle(canJump)}
                >
                  <Code24Regular className="h-4 w-4" />
                </button>
                <div style={bindingValuesStyle}>
                  [{entry.values.length > 0 ? entry.values.slice(0, 8).join(", ") : "-"}{entry.values.length > 8 ? ", ..." : ""}]
                </div>
              </div>
            );
          })}
        </div>
        <div style={bindingPanelFooterStyle}>
          <span style={bindingMessageStyle}>{message}</span>
          <button type="button" onClick={onReset} disabled={loading} style={bindingSecondaryButtonStyle}>恢复默认</button>
          <button type="button" onClick={() => void onApply(draftEntries)} disabled={loading} style={bindingPrimaryButtonStyle}>
            {loading ? "应用中..." : "应用"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ThresholdEditableCell({
  label,
  value,
  highlighted,
  editable,
  heatmapCount,
  showHitCounts,
  onSelectHeatmapImages,
  maxHeatmapCount,
  heatmapLoading,
  heatmapFailed,
  onCommit,
  onSourceJump,
}: {
  label: MainTargetThresholdRow["label"];
  value: string;
  highlighted: boolean;
  editable: boolean;
  heatmapCount?: number;
  showHitCounts: boolean;
  onSelectHeatmapImages?: () => void;
  maxHeatmapCount: number;
  heatmapLoading: boolean;
  heatmapFailed: boolean;
  onCommit: (value: string) => boolean;
  onSourceJump?: (value: string) => void;
}) {
  const heatmapStyle = label !== "BV" && heatmapCount !== undefined
    ? faceBvDrHeatCellStyle(heatmapCount, maxHeatmapCount, false) : undefined;
  const heatmapStatus = heatmapCount === undefined ? "" : heatmapLoading ? "，统计中"
    : heatmapFailed ? "，读取失败" : `，${heatmapCount} 张图片命中`;

  return (
    <td
      style={{
        ...thresholdValueCellStyle(label, highlighted, editable && !showHitCounts),
        ...(heatmapStyle ? {
          background: heatmapStyle.background,
          boxShadow: highlighted ? "inset 0 0 0 1px var(--colorBrandStroke1)" : undefined,
        } : {}),
      }}
      onClick={(event) => {
        if (showHitCounts) {
          event.stopPropagation();
          if (!heatmapLoading && !heatmapFailed) onSelectHeatmapImages?.();
        }
      }}
      onContextMenu={(event) => {
        if (showHitCounts) {
          event.preventDefault();
          event.stopPropagation();
          onSourceJump?.(value);
          return;
        }
        if (event.target !== event.currentTarget || !onSourceJump) return;
        event.preventDefault();
        onSourceJump(value);
      }}
    >
      {showHitCounts ? (
        <div
          aria-label={`${label}${heatmapStatus}，左键筛选命中图片`}
          style={{
            ...thresholdCellInputStyle(false),
            cursor: onSelectHeatmapImages && !heatmapLoading && !heatmapFailed ? "pointer" : "default",
            color: highlighted ? "var(--colorBrandForeground1)"
              : heatmapStyle?.color,
          }}
        >
          {heatmapLoading ? "…" : heatmapFailed ? "-" : heatmapCount ?? 0}
        </div>
      ) : (
        <EditableNumberTableCell
          value={value}
          editable={editable}
          ariaLabel={`${label} ${value}${heatmapStatus}`}
          frameStyle={({ focused }) => ({ width: "100%", outline: focused ? "1.5px solid var(--colorBrandForeground1)" : undefined })}
          inputStyle={() => ({
            ...thresholdCellInputStyle(editable),
            color: highlighted ? "var(--colorBrandForeground1)"
              : heatmapStyle?.color ?? "inherit",
          })}
          onCommit={onCommit}
          onSourceJump={onSourceJump}
          commitBeforeSourceJump
        />
      )}
    </td>
  );
}

function ThresholdMetricButton({
  label,
  value,
  title,
  tooltipPositioning,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  value: string;
  title?: string;
  tooltipPositioning?: "below-center" | "above-center";
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const pulse = () => {
    setPressed(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setPressed(false);
      timerRef.current = null;
    }, 150);
  };

  const button = (
    <button
      type="button"
      disabled={disabled}
      aria-label={title ?? label}
      onClick={onClick && !disabled ? () => {
        pulse();
        onClick();
      } : undefined}
      onMouseDown={onClick && !disabled ? pulse : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={metricButtonStyle(active, pressed, hovered, Boolean(onClick), disabled)}
    >
      <span style={metricButtonLabelStyle(disabled)}>{label}</span>
      <span style={metricButtonValueStyle(disabled)}>{value}</span>
    </button>
  );

  if (!title) return button;
  return (
    <HoverTooltip content={title} positioning={tooltipPositioning ?? "below-center"} inline>
      {button}
    </HoverTooltip>
  );
}

function MidRatioChart({
  baseValue,
  expValue,
  thdMaxValue,
  midValue,
  corrDrMidratio,
  midCurvePoints,
  resetKey,
}: {
  baseValue: number;
  expValue: number;
  thdMaxValue: number;
  midValue: number;
  corrDrMidratio: number;
  midCurvePoints: Array<{ x: number; y: number }>;
  resetKey: number;
}) {
  const [draggedStartX, setDraggedStartX] = useState<number | null>(null);
  const [draggedEndX, setDraggedEndX] = useState<number | null>(null);
  const [draggedCurrentPoint, setDraggedCurrentPoint] = useState<{ x: number; y: number } | null>(null);
  const [draggingPoint, setDraggingPoint] = useState<"start" | "end" | "current" | null>(null);

  useEffect(() => {
    setDraggedStartX(null);
    setDraggedEndX(null);
    setDraggedCurrentPoint(null);
  }, [baseValue, expValue, thdMaxValue, corrDrMidratio, resetKey]);

  const valid = Number.isFinite(baseValue) && Number.isFinite(expValue) && Number.isFinite(thdMaxValue);
  const xMin = 0;
  const xMax = 1024;
  const yBase = Number.isFinite(baseValue) ? baseValue : 0;
  const safeThdMax = Number.isFinite(thdMaxValue) ? thdMaxValue : yBase;
  const startX = clamp(draggedStartX ?? 400, xMin, draggedEndX ?? 800);
  const endX = clamp(draggedEndX ?? 800, startX, xMax);
  const segmentMidPoints = useMemo(
    () => buildSegmentedMidPoints(midCurvePoints, startX, endX),
    [midCurvePoints, startX, endX],
  );
  const yAt = (x: number) => {
    return computeSegmentedThd(x, yBase, expValue, safeThdMax, segmentMidPoints, midValue, startX, endX);
  };
  const defaultCurrentX = Number.isFinite(corrDrMidratio) ? clamp(corrDrMidratio, xMin, xMax) : startX;
  const currentPointX = draggedCurrentPoint?.x ?? defaultCurrentX;
  const rawCurrentPointY = yAt(currentPointX);
  const currentPointY = Number.isFinite(rawCurrentPointY) ? rawCurrentPointY : yBase;
  const segmentCollapsed = Math.abs(endX - startX) < 0.5;
  const curvePoints = segmentCollapsed
    ? [
      { x: xMin, y: yBase },
      { x: startX, y: yBase },
      { x: startX, y: safeThdMax },
      { x: xMax, y: safeThdMax },
    ]
    : uniqueSortedNumbers([
      xMin,
      startX,
      ...Array.from({ length: 161 }, (_, idx) => startX + ((endX - startX) * idx) / 160),
      endX,
      currentPointX,
      xMax,
      ...segmentMidPoints.map((point) => point.x),
    ])
      .filter((x) => x >= xMin && x <= xMax)
      .map((x) => ({ x, y: yAt(x) }))
      .filter((point) => Number.isFinite(point.y));
  const yValues = curvePoints.map((point) => point.y).filter(Number.isFinite);
  const yGap = Math.max(Math.abs(safeThdMax - yBase), Math.abs(currentPointY - yBase), 1);
  const yMin = Math.max(0, Math.min(yBase, currentPointY, ...yValues) - yGap * 0.65);
  const yMax = Math.max(safeThdMax, currentPointY, ...yValues, 1) + yGap * 0.42;
  const chart = {
    left: 66,
    top: 20,
    right: 28,
    bottom: 38,
    width: 420,
    height: 190,
  };
  const plotW = chart.width - chart.left - chart.right;
  const plotH = chart.height - chart.top - chart.bottom;
  const xToPx = (x: number) => chart.left + (clamp(x, xMin, xMax) - xMin) / (xMax - xMin) * plotW;
  const yToPx = (y: number) => {
    const span = yMax === yMin ? 1 : yMax - yMin;
    return chart.top + (1 - (y - yMin) / span) * plotH;
  };
  const curvePath = valid ? buildSvgPath(curvePoints, xToPx, yToPx) : "";
  const baseY = yToPx(yBase);
  const maxY = yToPx(safeThdMax);
  const axisY = chart.top + plotH;
  const firstPointX = xToPx(startX);
  const endPointX = xToPx(endX);
  const currentX = xToPx(currentPointX);
  const currentY = yToPx(currentPointY);
  const currentLabelX = clamp(currentX, chart.left + 30, chart.left + plotW - 30);
  const currentLabelY = Math.max(chart.top + 24, currentY - 9);
  const boundaryXs = segmentCollapsed
    ? [{ key: "joint" as const, value: startX, x: firstPointX, y: baseY, label: formatRatioTick(startX) }]
    : [
      { key: "start" as const, value: startX, x: firstPointX, y: baseY, label: formatRatioTick(startX) },
      { key: "end" as const, value: endX, x: endPointX, y: maxY, label: formatRatioTick(endX) },
    ];
  const boundaryLabelX = (x: number) => {
    const leftGuard = chart.left + 6;
    const rightGuard = chart.left + plotW - 6;
    return x <= chart.left + 52
      ? clamp(x + 6, leftGuard, rightGuard)
      : clamp(x - 6, leftGuard, rightGuard);
  };
  const boundaryLabelAnchor = (x: number) => x <= chart.left + 52 ? "start" : "end";
  const axisLabelX = chart.width - 12;
  const clientToChartValue = (clientX: number, clientY: number, svg: SVGSVGElement | null) => {
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * chart.width;
    const svgY = ((clientY - rect.top) / rect.height) * chart.height;
    return {
      x: xMin + ((svgX - chart.left) / plotW) * (xMax - xMin),
      y: yMin + (1 - (svgY - chart.top) / plotH) * (yMax - yMin),
    };
  };
  const updateBoundaryFromClientX = (kind: "start" | "end", clientX: number, svg: SVGSVGElement | null) => {
    const value = clientToChartValue(clientX, 0, svg);
    if (!value) return;
    if (kind === "start") {
      setDraggedStartX(clamp(value.x, xMin, endX));
    } else {
      setDraggedEndX(clamp(value.x, startX, xMax));
    }
  };
  const updateCurrentPointFromClient = (clientX: number, clientY: number, svg: SVGSVGElement | null) => {
    const value = clientToChartValue(clientX, clientY, svg);
    if (!value) return;
    const nextX = clamp(value.x, xMin, xMax);
    setDraggedCurrentPoint({
      x: nextX,
      y: yAt(nextX),
    });
  };
  const releasePointer = (event: PointerEvent<SVGCircleElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingPoint(null);
  };

  return (
    <div style={chartWrapStyle}>
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={{
        ...chartSvgStyle,
        border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
        borderRadius: 8,
        overflow: "hidden",
        boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
      }} role="img" aria-label="Main THD chart">
        <text x={12} y={17} textAnchor="start" style={chartTitleTextStyle}>Main THD</text>
        <line x1={chart.left} y1={axisY} x2={chart.left} y2={chart.top + 16} style={chartAxisLineStyle} />
        <line x1={chart.left} y1={axisY} x2={chart.left + plotW + 10} y2={axisY} style={chartAxisLineStyle} />
        <path d={`M ${chart.left} ${chart.top + 10} L ${chart.left - 4} ${chart.top + 17} L ${chart.left + 4} ${chart.top + 17} Z`} style={chartArrowStyle} />
        <path d={`M ${chart.left + plotW + 15} ${axisY} L ${chart.left + plotW + 7} ${axisY - 4} L ${chart.left + plotW + 7} ${axisY + 4} Z`} style={chartArrowStyle} />
        <line x1={chart.left} y1={maxY} x2={endPointX} y2={maxY} style={chartMaxLineStyle} />
        {boundaryXs.map((item) => (
          <g key={item.value}>
            <line x1={item.x} y1={item.y} x2={item.x} y2={axisY} style={chartBoundaryLineStyle} />
            <text x={boundaryLabelX(item.x)} y={axisY + 14} textAnchor={boundaryLabelAnchor(item.x)} style={chartAxisTextStyle}>{item.label}</text>
          </g>
        ))}
        {curvePath && <path d={curvePath} style={chartCurveStyle} />}
        <line x1={chart.left} y1={currentY} x2={currentX} y2={currentY} style={chartCurrentGuideLineStyle} />
        <line x1={currentX} y1={currentY} x2={currentX} y2={axisY} style={chartCurrentGuideLineStyle} />
        <text x={currentX} y={axisY + 28} textAnchor="middle" style={chartCurrentValueTextStyle}>
          {formatRatioTick(currentPointX)}
        </text>
        <text x={currentLabelX} y={currentLabelY} textAnchor="middle" style={chartCurrentValueTextStyle}>
          {formatThresholdNumber(currentPointY)}
        </text>
        <circle cx={firstPointX} cy={baseY} r={3.8} style={chartDragPointStyle(draggingPoint === "start")} />
        <circle cx={endPointX} cy={maxY} r={3.8} style={chartDragPointStyle(draggingPoint === "end")} />
        <circle cx={currentX} cy={currentY} r={3.4} style={chartCurrentPointStyle} />
        <circle
          cx={firstPointX}
          cy={baseY}
          r={12}
          style={chartHorizontalDragHitStyle}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDraggingPoint("start");
            updateBoundaryFromClientX("start", event.clientX, event.currentTarget.ownerSVGElement);
          }}
          onPointerMove={(event) => {
            if (draggingPoint !== "start") return;
            updateBoundaryFromClientX("start", event.clientX, event.currentTarget.ownerSVGElement);
          }}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
        />
        <circle
          cx={endPointX}
          cy={maxY}
          r={12}
          style={chartHorizontalDragHitStyle}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDraggingPoint("end");
            updateBoundaryFromClientX("end", event.clientX, event.currentTarget.ownerSVGElement);
          }}
          onPointerMove={(event) => {
            if (draggingPoint !== "end") return;
            updateBoundaryFromClientX("end", event.clientX, event.currentTarget.ownerSVGElement);
          }}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
        />
        <circle
          cx={currentX}
          cy={currentY}
          r={13}
          style={chartFreeDragHitStyle}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDraggingPoint("current");
            updateCurrentPointFromClient(event.clientX, event.clientY, event.currentTarget.ownerSVGElement);
          }}
          onPointerMove={(event) => {
            if (draggingPoint !== "current") return;
            updateCurrentPointFromClient(event.clientX, event.clientY, event.currentTarget.ownerSVGElement);
          }}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
        />
        <text x={chart.left - 10} y={maxY + 4} textAnchor="end" style={chartValueTextStyle}>{formatThresholdNumber(safeThdMax)}</text>
        <text x={chart.left - 10} y={baseY + 4} textAnchor="end" style={chartValueTextStyle}>{formatThresholdNumber(yBase)}</text>
        <text x={axisLabelX} y={axisY - 7} textAnchor="end" style={chartAxisTextStyle}>corr_dr_midratio</text>
      </svg>
    </div>
  );
}

function B2dRatioChart({
  points,
  b2dValue,
  titleText,
  formulaText,
  maxReferenceValue,
  xAxisLabel = "B2D",
  xMaxFloor = 12000,
  showFormula = true,
}: {
  points: Array<{ x: number; y: number }>;
  b2dValue: number;
  titleText: string;
  formulaText: (ratio: number) => string;
  maxReferenceValue?: number;
  xAxisLabel?: string;
  xMaxFloor?: number;
  showFormula?: boolean;
}) {
  const sourcePoints = points
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .sort((a, b) => a.x - b.x)
    .slice(0, 2);
  const [draggedPoints, setDraggedPoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [draggedCurrentX, setDraggedCurrentX] = useState<number | null>(null);
  const [draggingPoint, setDraggingPoint] = useState<"current" | null>(null);

  useEffect(() => {
    setDraggedPoints(null);
    setDraggedCurrentX(null);
    setDraggingPoint(null);
  }, [b2dValue, points]);

  const keyPoints = normalizeB2dKeyPoints(draggedPoints ?? sourcePoints);
  const valid = keyPoints.length === 2;
  const [leftPoint, rightPoint] = valid ? keyPoints : [{ x: 0, y: 1024 }, { x: 1024, y: 1024 }];
  const currentXValue = draggedCurrentX ?? (Number.isFinite(b2dValue) ? b2dValue : leftPoint.x);
  const currentYValue = valid ? b2dFunctionValue(currentXValue, leftPoint, rightPoint) : NaN;
  const sourceMaxX = Math.max(1024, currentXValue, ...sourcePoints.map((point) => point.x));
  const sourceMaxY = Math.max(1024, currentYValue, maxReferenceValue ?? 0, ...sourcePoints.map((point) => point.y));
  const xMin = 0;
  const xMax = Math.max(xMaxFloor, sourceMaxX * 1.18, rightPoint.x * 1.12, 1024);
  const yMin = 0;
  const yMax = Math.max(sourceMaxY * 1.12, leftPoint.y, rightPoint.y, 1024);
  const chart = {
    left: 50,
    top: showFormula ? 44 : 30,
    right: 18,
    bottom: 28,
    width: 460,
    height: 210,
  };
  const plotW = chart.width - chart.left - chart.right;
  const plotH = chart.height - chart.top - chart.bottom;
  const axisY = chart.top + plotH;
  const visualP1X = chart.left + plotW * 0.18;
  const visualP2X = chart.left + plotW * 0.64;
  const visualHighY = chart.top + plotH * 0.14;
  const yVisualHighValue = Math.max(leftPoint.y, rightPoint.y);
  const yVisualLowValue = Math.min(leftPoint.y, rightPoint.y);
  const lowValueOnAxis = yVisualLowValue <= yMin + 0.0001;
  const visualLowY = lowValueOnAxis ? axisY : axisY - plotH * 0.22;
  const xToPx = (x: number) => {
    if (!valid) return chart.left + (clamp(x, xMin, xMax) - xMin) / Math.max(1, xMax - xMin) * plotW;
    if (x <= leftPoint.x) {
      return chart.left + (clamp(x, xMin, leftPoint.x) - xMin) / Math.max(1, leftPoint.x - xMin) * (visualP1X - chart.left);
    }
    if (x >= rightPoint.x) {
      return visualP2X + (clamp(x, rightPoint.x, xMax) - rightPoint.x) / Math.max(1, xMax - rightPoint.x) * (chart.left + plotW - visualP2X);
    }
    return visualP1X + (x - leftPoint.x) / Math.max(1, rightPoint.x - leftPoint.x) * (visualP2X - visualP1X);
  };
  const yToPx = (y: number) => {
    if (!valid || yVisualHighValue === yVisualLowValue) {
      return chart.top + (1 - (y - yMin) / Math.max(1, yMax - yMin)) * plotH;
    }
    const ratio = (clamp(y, yVisualLowValue, yVisualHighValue) - yVisualLowValue) / Math.max(1, yVisualHighValue - yVisualLowValue);
    return visualLowY - ratio * (visualLowY - visualHighY);
  };
  const shouldShowPointYTick = (value: number) => Number.isFinite(value) && Math.abs(value - yMin) > 0.0001;
  const curvePoints = valid
    ? [
      { x: xMin, y: leftPoint.y },
      leftPoint,
      rightPoint,
      { x: xMax, y: rightPoint.y },
    ]
    : [];
  const curvePath = valid ? buildSvgPath(curvePoints, xToPx, yToPx) : "";
  const currentX = xToPx(clamp(currentXValue, xMin, xMax));
  const currentY = yToPx(currentYValue);
  const currentLabelToRight = Number.isFinite(currentX) ? currentX < chart.left + plotW * 0.72 : true;
  const currentLabelX = Number.isFinite(currentX)
    ? clamp(currentX + (currentLabelToRight ? 22 : -22), chart.left + 30, chart.left + plotW - 30)
    : chart.left + plotW / 2;
  const currentLabelY = Number.isFinite(currentY)
    ? currentY > chart.top + 28
      ? currentY - 16
      : currentY + 22
    : chart.top + 32;
  const currentLabelAnchor = currentLabelToRight ? "start" : "end";
  const clientToChartValue = (clientX: number, clientY: number, svg: SVGSVGElement | null) => {
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * chart.width;
    const svgY = ((clientY - rect.top) / rect.height) * chart.height;
    const x = !valid
      ? xMin + ((svgX - chart.left) / plotW) * (xMax - xMin)
      : svgX <= visualP1X
        ? xMin + ((svgX - chart.left) / Math.max(1, visualP1X - chart.left)) * (leftPoint.x - xMin)
        : svgX >= visualP2X
          ? rightPoint.x + ((svgX - visualP2X) / Math.max(1, chart.left + plotW - visualP2X)) * (xMax - rightPoint.x)
          : leftPoint.x + ((svgX - visualP1X) / Math.max(1, visualP2X - visualP1X)) * (rightPoint.x - leftPoint.x);
    const y = !valid || yVisualHighValue === yVisualLowValue
      ? yMin + (1 - (svgY - chart.top) / plotH) * (yMax - yMin)
      : yVisualLowValue + ((visualLowY - svgY) / Math.max(1, visualLowY - visualHighY)) * (yVisualHighValue - yVisualLowValue);
    return {
      x,
      y,
    };
  };
  const updateCurrentPointFromClient = (clientX: number, svg: SVGSVGElement | null) => {
    const value = clientToChartValue(clientX, 0, svg);
    if (!value || !valid) return;
    setDraggedCurrentX(clamp(value.x, xMin, xMax));
  };
  const releasePointer = (event: PointerEvent<SVGCircleElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingPoint(null);
  };
  const formula = showFormula ? formulaText(currentYValue) : "";

  return (
    <div style={chartWrapStyle}>
      <svg viewBox={`0 0 ${chart.width} ${chart.height}`} style={chartSvgStyle} role="img" aria-label={`${titleText} chart`}>
        <text x={12} y={18} textAnchor="start" style={b2dChartTitleTextStyle}>{titleText}</text>
        {showFormula && (
          <foreignObject x={chart.left + 84} y={5} width={chart.width - chart.left - chart.right - 86} height={38}>
            <div style={b2dFormulaTextStyle}>{formula}</div>
          </foreignObject>
        )}
        <line x1={chart.left} y1={axisY} x2={chart.left} y2={chart.top + 8} style={b2dAxisLineStyle} />
        <line x1={chart.left} y1={axisY} x2={chart.left + plotW + 10} y2={axisY} style={b2dAxisLineStyle} />
        <path d={`M ${chart.left} ${chart.top + 2} L ${chart.left - 4} ${chart.top + 10} L ${chart.left + 4} ${chart.top + 10} Z`} style={b2dArrowStyle} />
        <path d={`M ${chart.left + plotW + 15} ${axisY} L ${chart.left + plotW + 7} ${axisY - 4} L ${chart.left + plotW + 7} ${axisY + 4} Z`} style={b2dArrowStyle} />
        {curvePath ? (
          <>
            <line x1={xToPx(leftPoint.x)} y1={yToPx(leftPoint.y)} x2={xToPx(leftPoint.x)} y2={axisY} style={b2dGuideLineStyle} />
            {shouldShowPointYTick(rightPoint.y) && (
              <line x1={chart.left} y1={yToPx(rightPoint.y)} x2={xToPx(rightPoint.x)} y2={yToPx(rightPoint.y)} style={b2dGuideLineStyle} />
            )}
            <line x1={xToPx(rightPoint.x)} y1={yToPx(rightPoint.y)} x2={xToPx(rightPoint.x)} y2={axisY} style={b2dGuideLineSoftStyle} />
            <path d={curvePath} style={b2dCurveStyle} />
            {keyPoints.map((point, index) => (
              <g key={`${point.x}:${point.y}:${index}`}>
                <circle cx={xToPx(point.x)} cy={yToPx(point.y)} r={3.6} style={chartDragPointStyle(false)} />
              </g>
            ))}
          </>
        ) : (
          <text x={chart.left + plotW / 2} y={chart.top + plotH / 2} textAnchor="middle" style={chartAxisTextStyle}>
            No B2D source data
          </text>
        )}
        {Number.isFinite(currentXValue) && Number.isFinite(currentYValue) && (
          <>
            <line x1={chart.left} y1={currentY} x2={currentX} y2={currentY} style={chartCurrentGuideLineStyle} />
            <line x1={currentX} y1={currentY} x2={currentX} y2={axisY} style={chartCurrentGuideLineStyle} />
            <circle cx={currentX} cy={currentY} r={3.6} style={chartCurrentPointStyle} />
            <text x={currentX} y={axisY + 27} textAnchor="middle" style={chartCurrentValueTextStyle}>
              {formatComputedNumber(currentXValue)}
            </text>
            <text x={currentLabelX} y={currentLabelY} textAnchor={currentLabelAnchor} style={chartCurrentValueTextStyle}>
              {formatRatioTick(currentYValue)}
            </text>
          </>
        )}
        {valid && (
          <>
            {shouldShowPointYTick(leftPoint.y) && (
              <text x={chart.left - 8} y={yToPx(leftPoint.y) + 4} textAnchor="end" style={b2dTickTextStyle}>
                {formatRatioPercent(leftPoint.y)}
              </text>
            )}
            {shouldShowPointYTick(rightPoint.y) && Math.abs(rightPoint.y - leftPoint.y) > 0.0001 && (
              <text x={chart.left - 8} y={yToPx(rightPoint.y) + 4} textAnchor="end" style={b2dTickTextStyle}>
                {formatRatioPercent(rightPoint.y)}
              </text>
            )}
            <text x={xToPx(leftPoint.x)} y={axisY + 16} textAnchor="middle" style={b2dTickTextStyle}>
              {formatComputedNumber(leftPoint.x)}
            </text>
            <text x={xToPx(rightPoint.x)} y={axisY + 16} textAnchor="middle" style={b2dTickTextStyle}>
              {formatComputedNumber(rightPoint.x)}
            </text>
          </>
        )}
        <text x={chart.left - 8} y={axisY + 4} textAnchor="end" style={b2dTickTextStyle}>{formatRatioPercent(yMin)}</text>
        <text x={chart.width - 12} y={axisY - 7} textAnchor="end" style={b2dXAxisLabelStyle}>{xAxisLabel}</text>
        {valid && Number.isFinite(currentX) && Number.isFinite(currentY) && (
          <circle
            cx={currentX}
            cy={currentY}
            r={13}
            style={chartFreeDragHitStyle}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDraggingPoint("current");
              updateCurrentPointFromClient(event.clientX, event.currentTarget.ownerSVGElement);
            }}
            onPointerMove={(event) => {
              if (draggingPoint !== "current") return;
              updateCurrentPointFromClient(event.clientX, event.currentTarget.ownerSVGElement);
            }}
            onPointerUp={releasePointer}
            onPointerCancel={releasePointer}
          />
        )}
      </svg>
    </div>
  );
}

function ThresholdValueControl({
  label,
  value,
  valueTitle,
  labelButtonTitle,
  labelActive = false,
  valueActive = false,
  editable = false,
  onChange,
  onWheelStep,
  onLabelClick,
  onValueClick,
  onValueContextMenu,
  showSteppers = false,
}: {
  label: string;
  value: string;
  valueTitle?: string;
  labelButtonTitle?: string;
  labelActive?: boolean;
  valueActive?: boolean;
  editable?: boolean;
  onChange?: (value: string) => void;
  onWheelStep?: (delta: number) => void;
  onLabelClick?: () => void;
  onValueClick?: () => void;
  onValueContextMenu?: () => void;
  showSteppers?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [pressedStep, setPressedStep] = useState<StepperDirection | null>(null);
  const [labelPressed, setLabelPressed] = useState(false);
  const [valuePressed, setValuePressed] = useState(false);
  const valueAreaRef = useRef<HTMLSpanElement>(null);
  const onWheelStepRef = useRef(onWheelStep);
  const stepPressTimerRef = useRef<number | null>(null);
  const labelPressTimerRef = useRef<number | null>(null);
  const valuePressTimerRef = useRef<number | null>(null);

  const pulseStep = (direction: StepperDirection) => {
    setPressedStep(direction);
    if (stepPressTimerRef.current !== null) {
      window.clearTimeout(stepPressTimerRef.current);
    }
    stepPressTimerRef.current = window.setTimeout(() => {
      setPressedStep(null);
      stepPressTimerRef.current = null;
    }, 130);
  };
  const pulseLabel = () => {
    setLabelPressed(true);
    if (labelPressTimerRef.current !== null) {
      window.clearTimeout(labelPressTimerRef.current);
    }
    labelPressTimerRef.current = window.setTimeout(() => {
      setLabelPressed(false);
      labelPressTimerRef.current = null;
    }, 160);
  };
  const pulseValue = () => {
    setValuePressed(true);
    if (valuePressTimerRef.current !== null) {
      window.clearTimeout(valuePressTimerRef.current);
    }
    valuePressTimerRef.current = window.setTimeout(() => {
      setValuePressed(false);
      valuePressTimerRef.current = null;
    }, 140);
  };

  useEffect(() => {
    onWheelStepRef.current = onWheelStep;
  }, [onWheelStep]);

  useEffect(() => {
    return () => {
      if (stepPressTimerRef.current !== null) {
        window.clearTimeout(stepPressTimerRef.current);
      }
      if (labelPressTimerRef.current !== null) {
        window.clearTimeout(labelPressTimerRef.current);
      }
      if (valuePressTimerRef.current !== null) {
        window.clearTimeout(valuePressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const valueArea = valueAreaRef.current;
    if (!editable || !valueArea) return;

    const handleWheel = (event: globalThis.WheelEvent) => {
      const stepHandler = onWheelStepRef.current;
      if (!stepHandler) return;
      event.preventDefault();
      event.stopPropagation();
      const direction: StepperDirection = event.deltaY < 0 ? "up" : "down";
      pulseStep(direction);
      stepHandler(direction === "up" ? 1 : -1);
    };

    valueArea.addEventListener("wheel", handleWheel, { capture: true, passive: false });
    return () => {
      valueArea.removeEventListener("wheel", handleWheel, { capture: true });
    };
  }, [editable]);

  const step = (delta: number) => {
    if (!editable || !onWheelStep) return;
    pulseStep(delta > 0 ? "up" : "down");
    onWheelStep(delta);
  };

  const valueArea = (
    <span
      ref={valueAreaRef}
      style={thresholdValueAreaStyle(editable, focused, valuePressed, Boolean(onValueClick || onValueContextMenu), valueActive)}
      onClick={onValueClick ? () => {
        pulseValue();
        onValueClick();
      } : undefined}
      onContextMenu={onValueContextMenu ? (event) => {
        event.preventDefault();
        pulseValue();
        onValueContextMenu();
      } : undefined}
    >
      <input
        aria-label={label}
        value={value}
        readOnly={!editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(event) => onChange?.(event.target.value)}
        inputMode="decimal"
        style={thresholdInputStyle}
      />
      {showSteppers && (
        <span style={stepperWrapStyle}>
          <button
            type="button"
            aria-label="increase bv"
            onMouseDown={(event) => {
              event.preventDefault();
              pulseStep("up");
            }}
            onClick={() => step(1)}
            style={stepperButtonStyle("up", pressedStep === "up")}
          >
            <span style={stepperTriangleStyle("up")} />
          </button>
          <button
            type="button"
            aria-label="decrease bv"
            onMouseDown={(event) => {
              event.preventDefault();
              pulseStep("down");
            }}
            onClick={() => step(-1)}
            style={stepperButtonStyle("down", pressedStep === "down")}
          >
            <span style={stepperTriangleStyle("down")} />
          </button>
        </span>
      )}
    </span>
  );

  return (
    <div style={thresholdControlStyle}>
      {onLabelClick ? (
        <button
          type="button"
          title={labelButtonTitle}
          aria-label={labelButtonTitle ?? label}
          onClick={() => {
            pulseLabel();
            onLabelClick();
          }}
          style={thresholdControlLabelButtonStyle(labelPressed, labelActive)}
        >
          {label}
        </button>
      ) : (
        <span style={thresholdControlLabelStyle}>{label}</span>
      )}
      {valueTitle ? (
        <HoverTooltip content={valueTitle} positioning="above-center" inline>
          {valueArea}
        </HoverTooltip>
      ) : valueArea}
    </div>
  );
}

function groupRows(fields: FieldEntry[]): ChartRow[] {
  const byLine = new Map<number, FieldEntry[]>();
  for (const field of fields) {
    const current = byLine.get(field.line) ?? [];
    current.push(field);
    byLine.set(field.line, current);
  }

  return Array.from(byLine.entries()).map(([line, rowFields]) => {
    rowFields.sort((a, b) => a.index - b.index || a.path.localeCompare(b.path));
    const first = rowFields[0];
    return {
      id: `${line}:${first.path}`,
      line,
      label: cleanLabel(first.comment) || pathTail(first.path) || `L${line}`,
      path: first.path,
      values: rowFields.map((field) => field.value),
    };
  });
}

function buildMtwvRows(path: string, fields: FieldEntry[]): MtwvTableRow[] {
  const byLine = new Map<number, FieldEntry[]>();
  for (const field of fields) {
    const current = byLine.get(field.line) ?? [];
    current.push(field);
    byLine.set(field.line, current);
  }

  const rows = Array.from(byLine.entries())
    .sort(([leftLine], [rightLine]) => leftLine - rightLine)
    .map(([line, rowFields], rowIndex) => {
      rowFields.sort((a, b) => a.index - b.index || a.path.localeCompare(b.path));
      const first = rowFields[0];
      return {
        id: `${path}:${line}:${rowIndex}`,
        line,
        path: first?.path ?? path,
        values: rowFields.map((field) => field.value),
        fields: rowFields,
      };
    });

  return rows.length > 0
    ? rows
    : [{ id: `${path}:empty`, line: 0, path, values: ["-"], fields: [] }];
}

function buildMtwvMatrix(rows: MtwvTableRow[], maxColumns: number): number[][] {
  return rows.map((row) =>
    Array.from({ length: maxColumns }, (_, cellIndex) => parseFiniteNumber(row.values[cellIndex])),
  );
}

function summariseMtwvMatrix(matrix: number[][]): {
  rowCount: number;
  columnCount: number;
  sum: number;
  min: number;
  max: number;
  average: number;
  center: number;
} {
  const rowCount = matrix.length;
  const columnCount = Math.max(0, ...matrix.map((row) => row.length));
  const values = matrix.flat().filter(Number.isFinite);
  const sum = values.reduce((total, value) => total + value, 0);
  const min = values.length > 0 ? Math.min(...values) : NaN;
  const max = values.length > 0 ? Math.max(...values) : NaN;
  const average = values.length > 0 ? sum / values.length : NaN;
  const center = matrix[Math.floor(rowCount / 2)]?.[Math.floor(columnCount / 2)] ?? NaN;
  return { rowCount, columnCount, sum, min, max, average, center };
}

function mtwvCellIntensity(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  if (max <= min) return 0.72;
  return clamp((value - min) / (max - min), 0, 1);
}

function positiveLength(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? Math.max(1, Math.trunc(value)) : null;
}

function positiveIntegerFieldValue(fields: FieldEntry[]): number | null {
  for (const field of numericFieldEntries(fields)) {
    const value = positiveLength(parseFiniteNumber(field.value));
    if (value !== null) return value;
  }
  return null;
}

function inferHsAreaMatrixShape(
  fields: FieldEntry[],
  valuePath: string,
): { rowCount: number | null; columnCount: number | null } {
  let maxRowIndex = -1;
  let maxColumnIndex = -1;
  for (const field of fields) {
    const location = hsAreaMatrixFieldLocation(field.path, valuePath);
    if (!location) continue;
    maxRowIndex = Math.max(maxRowIndex, location.rowIndex);
    maxColumnIndex = Math.max(maxColumnIndex, location.columnIndex);
  }
  return {
    rowCount: maxRowIndex >= 0 ? maxRowIndex + 1 : null,
    columnCount: maxColumnIndex >= 0 ? maxColumnIndex + 1 : null,
  };
}

function buildHsAreaAxis(
  fields: FieldEntry[],
  count: number,
): { values: number[]; fields: Array<FieldEntry | null> } {
  return {
    values: Array.from({ length: count }, (_, index) => parseFiniteNumber(fields[index]?.value)),
    fields: Array.from({ length: count }, (_, index): FieldEntry | null => fields[index] ?? null),
  };
}

function buildHsAreaMatrix(
  fields: FieldEntry[],
  rowCount: number,
  columnCount: number,
  valuePath: string,
): { values: number[][]; fields: Array<Array<FieldEntry | null>> } {
  const values = Array.from({ length: rowCount }, () =>
    Array.from({ length: columnCount }, () => NaN),
  );
  const matrixFields: Array<Array<FieldEntry | null>> = Array.from({ length: rowCount }, () =>
    Array.from({ length: columnCount }, (): FieldEntry | null => null),
  );
  let usedStructuredPath = false;

  for (const field of fields) {
    const location = hsAreaMatrixFieldLocation(field.path, valuePath);
    if (!location) continue;
    const { rowIndex, columnIndex } = location;
    if (rowIndex < 0 || rowIndex >= rowCount || columnIndex < 0 || columnIndex >= columnCount) continue;
    values[rowIndex][columnIndex] = parseFiniteNumber(field.value);
    matrixFields[rowIndex][columnIndex] = field;
    usedStructuredPath = true;
  }

  if (!usedStructuredPath) {
    fields.slice(0, rowCount * columnCount).forEach((field, index) => {
      const rowIndex = Math.floor(index / columnCount);
      const columnIndex = index % columnCount;
      values[rowIndex][columnIndex] = parseFiniteNumber(field.value);
      matrixFields[rowIndex][columnIndex] = field;
    });
  }

  return { values, fields: matrixFields };
}

function hsAreaMatrixFieldLocation(path: string, valuePath: string): { rowIndex: number; columnIndex: number } | null {
  const indexes = childIndexesAfterPrefix(path, valuePath);
  const directIndex = directValueIndex(path);
  if (indexes.length >= 2) {
    return { rowIndex: indexes[0], columnIndex: indexes[1] };
  }
  if (indexes.length === 1 && directIndex >= 0) {
    return { rowIndex: indexes[0], columnIndex: directIndex };
  }
  return null;
}

interface HsWeightSelection {
  bvIndexes: Set<number>;
  drIndexesByBv: Map<number, Set<number>>;
  midIndexes: Set<number>;
}

interface HsAreaSelection {
  rowIndexes: Set<number>;
  columnIndexes: Set<number>;
}

function numericFieldEntries(fields: FieldEntry[]): FieldEntry[] {
  return fields
    .slice()
    .sort(compareFieldEntries)
    .filter((field) => Number.isFinite(parseFiniteNumber(field.value)));
}

function firstNumericFieldEntry(fields: FieldEntry[]): FieldEntry | null {
  return numericFieldEntries(fields)[0] ?? null;
}

function firstNumericFieldEntryValue(fields: FieldEntry[]): number {
  const field = firstNumericFieldEntry(fields);
  return parseFiniteNumber(field?.value);
}

function buildHsWeightValues(
  valueFields: FieldEntry[],
  bvCount: number,
  midCount: number,
): {
  values: number[][][][];
  fields: Array<Array<Array<Array<FieldEntry | null>>>>;
} {
  const channelCount = HS_WEIGHT_CHANNELS.length;
  const structured: Array<{
    bvIndex: number;
    drIndex: number;
    midIndex: number;
    channelIndex: number;
    value: number;
    field: FieldEntry;
  }> = [];
  let maxBvIndex = -1;
  let maxDrIndex = -1;
  let maxMidIndex = -1;

  for (const field of valueFields) {
    const indexes = childIndexesAfterPrefix(field.path, HS_WEIGHT_VALUE_PATH);
    const channelIndex = directValueIndex(field.path);
    const value = parseFiniteNumber(field.value);
    if (indexes.length < 3 || channelIndex < 0 || channelIndex >= channelCount || !Number.isFinite(value)) continue;
    const [bvIndex, drIndex, midIndex] = indexes;
    structured.push({ bvIndex, drIndex, midIndex, channelIndex, value, field });
    maxBvIndex = Math.max(maxBvIndex, bvIndex);
    maxDrIndex = Math.max(maxDrIndex, drIndex);
    maxMidIndex = Math.max(maxMidIndex, midIndex);
  }

  if (structured.length > 0) {
    const resolvedBvCount = Math.max(bvCount, maxBvIndex + 1);
    const resolvedMidCount = Math.max(midCount, maxMidIndex + 1);
    const drCounts = Array.from({ length: resolvedBvCount }, () => 0);
    for (const item of structured) {
      drCounts[item.bvIndex] = Math.max(drCounts[item.bvIndex] ?? 0, item.drIndex + 1);
    }
    const fallbackDrCount = Math.max(1, maxDrIndex + 1);
    const values = Array.from({ length: resolvedBvCount }, (_, bvIndex) =>
      Array.from({ length: Math.max(1, drCounts[bvIndex] || fallbackDrCount) }, () =>
        Array.from({ length: resolvedMidCount }, () =>
          Array.from({ length: channelCount }, () => NaN),
        ),
      ),
    );
    const fields: Array<Array<Array<Array<FieldEntry | null>>>> = Array.from({ length: resolvedBvCount }, (_, bvIndex) =>
      Array.from({ length: Math.max(1, drCounts[bvIndex] || fallbackDrCount) }, () =>
        Array.from({ length: resolvedMidCount }, () =>
          Array.from({ length: channelCount }, (): FieldEntry | null => null),
        ),
      ),
    );
    for (const item of structured) {
      values[item.bvIndex][item.drIndex][item.midIndex][item.channelIndex] = item.value;
      fields[item.bvIndex][item.drIndex][item.midIndex][item.channelIndex] = item.field;
    }
    return { values, fields };
  }

  const valueEntries = numericFieldEntries(valueFields);
  const valueFlat = valueEntries.map((field) => parseFiniteNumber(field.value));
  const drPerBv = Math.max(1, Math.floor(valueFlat.length / Math.max(1, bvCount * midCount * channelCount)));
  const values = Array.from({ length: bvCount }, (_, bvIndex) =>
    Array.from({ length: drPerBv }, (_, drIndex) =>
      Array.from({ length: midCount }, (_, midIndex) => {
        const base = ((bvIndex * drPerBv + drIndex) * midCount + midIndex) * channelCount;
        return Array.from({ length: channelCount }, (_, channelIndex) => valueFlat[base + channelIndex] ?? NaN);
      }),
    ),
  );
  const fields: Array<Array<Array<Array<FieldEntry | null>>>> = Array.from({ length: bvCount }, (_, bvIndex) =>
    Array.from({ length: drPerBv }, (_, drIndex) =>
      Array.from({ length: midCount }, (_, midIndex) => {
        const base = ((bvIndex * drPerBv + drIndex) * midCount + midIndex) * channelCount;
        return Array.from({ length: channelCount }, (_, channelIndex): FieldEntry | null =>
          valueEntries[base + channelIndex] ?? null,
        );
      }),
    ),
  );
  return { values, fields };
}

function buildHsDrB2dRows(
  drFields: FieldEntry[],
  values: number[][][][],
): {
  rows: number[][];
  fields: Array<Array<FieldEntry | null>>;
} {
  const bvCount = values.length;
  const rowCounts = values.map((bvRows) => Math.max(1, bvRows.length));
  const maxRowCount = Math.max(1, ...rowCounts);
  const flatEntries = numericFieldEntries(drFields);
  const flat = flatEntries.map((field) => parseFiniteNumber(field.value));
  const grouped = new Map<number, FieldEntry[]>();

  for (const field of drFields) {
    const indexes = childIndexesAfterPrefix(field.path, HS_WEIGHT_DR_B2D_PATH);
    if (indexes.length === 0) continue;
    const groupIndex = indexes[0];
    if (!grouped.has(groupIndex)) grouped.set(groupIndex, []);
    grouped.get(groupIndex)?.push(field);
  }

  if (grouped.size >= bvCount) {
    const entriesByRow = Array.from({ length: bvCount }, (_, bvIndex) => numericFieldEntries(grouped.get(bvIndex) ?? []));
    return {
      rows: entriesByRow.map((entries, bvIndex) =>
        padHsNumericRow(entries.map((field) => parseFiniteNumber(field.value)), rowCounts[bvIndex]),
      ),
      fields: entriesByRow.map((entries, bvIndex) => padHsFieldRow(entries, rowCounts[bvIndex])),
    };
  }

  if (grouped.size === 1 && bvCount > 1) {
    const commonEntries = numericFieldEntries(Array.from(grouped.values())[0] ?? []);
    const common = commonEntries.map((field) => parseFiniteNumber(field.value));
    if (common.length >= maxRowCount) {
      return {
        rows: rowCounts.map((rowCount) => common.slice(0, rowCount)),
        fields: rowCounts.map((rowCount) => commonEntries.slice(0, rowCount)),
      };
    }
  }

  const totalRows = rowCounts.reduce((sum, count) => sum + count, 0);
  if (flat.length >= totalRows) {
    let offset = 0;
    const rows = rowCounts.map((rowCount) => {
      const row = flat.slice(offset, offset + rowCount);
      offset += rowCount;
      return row;
    });
    offset = 0;
    const fields = rowCounts.map((rowCount) => {
      const row = flatEntries.slice(offset, offset + rowCount);
      offset += rowCount;
      return row;
    });
    return { rows, fields };
  }

  if (flat.length >= maxRowCount) {
    return {
      rows: rowCounts.map((rowCount) => flat.slice(0, rowCount)),
      fields: rowCounts.map((rowCount) => flatEntries.slice(0, rowCount)),
    };
  }

  return {
    rows: rowCounts.map((rowCount, bvIndex) => padHsNumericRow(flat.slice(bvIndex, bvIndex + 1), rowCount)),
    fields: rowCounts.map((rowCount, bvIndex) => padHsFieldRow(flatEntries.slice(bvIndex, bvIndex + 1), rowCount)),
  };
}

function padHsNumericRow(row: number[], targetLength: number): number[] {
  return Array.from({ length: Math.max(1, targetLength) }, (_, index) => row[index] ?? NaN);
}

function padHsFieldRow(row: FieldEntry[], targetLength: number): Array<FieldEntry | null> {
  return Array.from({ length: Math.max(1, targetLength) }, (_, index) => row[index] ?? null);
}

function childIndexesAfterPrefix(path: string, prefix: string): number[] {
  if (!isPathUnder(path, prefix)) return [];
  const indexes: number[] = [];
  const tail = path.slice(prefix.length);
  for (const match of tail.matchAll(/\[(\d+)\]/g)) {
    indexes.push(Number.parseInt(match[1], 10));
  }
  return indexes.filter(Number.isFinite);
}

function directValueIndex(path: string): number {
  const match = path.match(/\.(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : -1;
}

function compareFieldEntries(a: FieldEntry, b: FieldEntry): number {
  const aIndexes = numericPathOrder(a.path);
  const bIndexes = numericPathOrder(b.path);
  const count = Math.max(aIndexes.length, bIndexes.length);
  for (let i = 0; i < count; i += 1) {
    const diff = (aIndexes[i] ?? -1) - (bIndexes[i] ?? -1);
    if (diff !== 0) return diff;
  }
  return a.line - b.line || a.index - b.index || a.path.localeCompare(b.path);
}

function numericPathOrder(path: string): number[] {
  const order: number[] = [];
  for (const match of path.matchAll(/\[(\d+)\]|\.(\d+)/g)) {
    order.push(Number.parseInt(match[1] ?? match[2], 10));
  }
  return order.filter(Number.isFinite);
}

function getHsWeightCell(source: HsWeightSource, bvIndex: number, drIndex: number, midIndex: number, channelIndex: number): number {
  return source.values[bvIndex]?.[drIndex]?.[midIndex]?.[channelIndex] ?? NaN;
}

function interpolateHsWeightSource(source: HsWeightSource, channelIndex: number, bv: number, drB2d: number, mid: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(drB2d) || !Number.isFinite(mid)) return NaN;
  const bvBounds = boundsForAxis(bv, source.bvAxis);
  const midBounds = boundsForAxis(mid, source.midAxis);
  let total = 0;
  let weightTotal = 0;

  for (const bvPoint of bvBounds.points) {
    const drAxis = source.drB2dRows[bvPoint.index] ?? [];
    const drBounds = boundsForAxis(drB2d, drAxis);
    for (const drPoint of drBounds.points) {
      for (const midPoint of midBounds.points) {
        const value = getHsWeightCell(source, bvPoint.index, drPoint.index, midPoint.index, channelIndex);
        if (!Number.isFinite(value)) continue;
        const weight = bvPoint.weight * drPoint.weight * midPoint.weight;
        total += value * weight;
        weightTotal += weight;
      }
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

function locateHsWeightSelection(source: HsWeightSource | null, bv: number, drB2d: number, mid: number): HsWeightSelection {
  if (!source) return { bvIndexes: new Set(), drIndexesByBv: new Map(), midIndexes: new Set() };
  const bvBounds = boundsForAxis(bv, source.bvAxis);
  const midBounds = boundsForAxis(mid, source.midAxis);
  const drIndexesByBv = new Map<number, Set<number>>();
  for (const bvPoint of bvBounds.points) {
    drIndexesByBv.set(
      bvPoint.index,
      new Set(boundsForAxis(drB2d, source.drB2dRows[bvPoint.index] ?? []).points.map((point) => point.index)),
    );
  }
  return {
    bvIndexes: new Set(bvBounds.points.map((point) => point.index)),
    drIndexesByBv,
    midIndexes: new Set(midBounds.points.map((point) => point.index)),
  };
}

function getHsAreaCell(source: HsAreaSource, rowIndex: number, columnIndex: number): number {
  return source.values[rowIndex]?.[columnIndex] ?? NaN;
}

function interpolateHsAreaSource(source: HsAreaSource, bv: number, axisValue: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(axisValue)) return NaN;
  const rowBounds = boundsForTableAxis(bv, source.rowHeaders);
  const columnBounds = boundsForTableAxis(axisValue, source.columnHeaders);
  let total = 0;
  let weightTotal = 0;

  for (const rowPoint of rowBounds.points) {
    for (const columnPoint of columnBounds.points) {
      const value = getHsAreaCell(source, rowPoint.index, columnPoint.index);
      if (!Number.isFinite(value)) continue;
      const weight = rowPoint.weight * columnPoint.weight;
      total += value * weight;
      weightTotal += weight;
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

function interpolateFaceBvDrTableSource(source: FaceBvDrTableSource, bv: number, dr: number): number {
  if (!Number.isFinite(bv) || !Number.isFinite(dr)) return NaN;
  const rowBounds = boundsForTableAxis(bv, source.rowHeaders);
  const columnBounds = boundsForTableAxis(dr, source.columnHeaders);
  let total = 0;
  let weightTotal = 0;

  for (const rowPoint of rowBounds.points) {
    for (const columnPoint of columnBounds.points) {
      const value = source.values[rowPoint.index]?.[columnPoint.index] ?? NaN;
      if (!Number.isFinite(value)) continue;
      const weight = rowPoint.weight * columnPoint.weight;
      total += value * weight;
      weightTotal += weight;
    }
  }

  return weightTotal > 0 ? total / weightTotal : NaN;
}

function locateHsAreaSelection(source: HsAreaSource | null, bv: number, axisValue: number): HsAreaSelection {
  if (!source) return { rowIndexes: new Set(), columnIndexes: new Set() };
  const rowBounds = boundsForTableAxis(bv, source.rowHeaders);
  const columnBounds = boundsForTableAxis(axisValue, source.columnHeaders);
  return {
    rowIndexes: new Set(rowBounds.points.map((point) => point.index)),
    columnIndexes: new Set(columnBounds.points.map((point) => point.index)),
  };
}

function boundsForTableAxis(value: number, axis: readonly number[]): { points: Array<{ index: number; value: number; weight: number }> } {
  const points = axis
    .map((axisValue, index) => ({ index, value: axisValue }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => a.value - b.value);
  if (points.length === 0) return { points: [] };
  const exact = Number.isFinite(value) ? points.find((point) => point.value === value) : undefined;
  if (exact) return { points: [{ ...exact, weight: 1 }] };
  if (!Number.isFinite(value) || points.length === 1 || value <= points[0].value) {
    return { points: [{ ...points[0], weight: 1 }] };
  }
  const last = points[points.length - 1];
  if (value >= last.value) return { points: [{ ...last, weight: 1 }] };
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (value <= right.value) {
      if (right.value === left.value) return { points: [{ ...left, weight: 1 }] };
      const rightWeight = (value - left.value) / (right.value - left.value);
      const leftWeight = 1 - rightWeight;
      return {
        points: [
          { ...left, weight: leftWeight },
          { ...right, weight: rightWeight },
        ],
      };
    }
  }
  return { points: [{ ...last, weight: 1 }] };
}

function selectFaceProbActiveColumns(
  value: number,
  axis: readonly number[],
  points: ReadonlyArray<{ index: number }>,
): Set<number> {
  const active = new Set(points.map((point) => point.index));
  if (!Number.isFinite(value) || active.size !== 1) return active;

  const finitePoints = axis
    .map((axisValue, index) => ({ index, value: axisValue }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => a.value - b.value);
  if (finitePoints.length < 2) return active;

  const selectedIndex = points[0]?.index;
  const selectedOrder = finitePoints.findIndex((point) => point.index === selectedIndex);
  if (selectedOrder < 0) return active;

  // Outside the table range there is no interpolation interval: only the
  // nearest boundary column should be highlighted. Interior values retain the
  // two columns used for interpolation.
  if (value <= finitePoints[0].value || value >= finitePoints[finitePoints.length - 1].value) return active;
  active.add(finitePoints[Math.min(selectedOrder + 1, finitePoints.length - 1)].index);

  return active;
}

function interpolateFaceProbRows(
  rows: readonly FaceProbTableRow[],
  points: ReadonlyArray<{ index: number; weight: number }>,
): number[] {
  return rows.slice(1).map((row) => {
    let total = 0;
    let weightTotal = 0;
    for (const point of points) {
      const value = parseFiniteNumber(row.values[point.index]);
      if (!Number.isFinite(value)) continue;
      total += value * point.weight;
      weightTotal += point.weight;
    }
    return weightTotal > 0 ? total / weightTotal : NaN;
  });
}

function selectFaceFddrRa(source: FaceProbSource | null, fddr: number) {
  const axis = source?.rows[0]?.values.map(parseFiniteNumber) ?? [];
  const points = Number.isFinite(fddr) ? boundsForTableAxis(fddr, axis).points : [];
  const interpolated = source ? interpolateFaceProbRows(source.rows, points)[0] ?? NaN : NaN;
  const result = Number.isFinite(interpolated) ? Number(interpolated.toFixed(1)) : NaN;
  return { axis, points, result };
}

function boundsForAxis(value: number, axis: readonly number[]): { points: Array<{ index: number; value: number; weight: number }> } {
  if (axis.length === 0) return { points: [] };
  if (!Number.isFinite(value) || axis.length === 1 || value <= axis[0]) {
    return { points: [{ index: 0, value: axis[0], weight: 1 }] };
  }
  const last = axis[axis.length - 1];
  if (value >= last) return { points: [{ index: axis.length - 1, value: last, weight: 1 }] };
  for (let i = 1; i < axis.length; i += 1) {
    const left = axis[i - 1];
    const right = axis[i];
    if (value <= right) {
      if (right === left) return { points: [{ index: i - 1, value: left, weight: 1 }] };
      const rightWeight = (value - left) / (right - left);
      const leftWeight = 1 - rightWeight;
      return {
        points: [
          { index: i - 1, value: left, weight: leftWeight },
          { index: i, value: right, weight: rightWeight },
        ],
      };
    }
  }
  return { points: [{ index: axis.length - 1, value: last, weight: 1 }] };
}

function formatHsSelectedPoint(bv: number, b2d: number, mid: number): string {
  return `BV ${formatComputedNumber(bv)} / B2D ${formatComputedNumber(b2d)} / Mid ${formatComputedNumber(mid)}`;
}

function formatHsWeightCell(value: number): string {
  if (!Number.isFinite(value)) return "-";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatHsAreaReadoutValue(value: string | null): string {
  const parsed = parseFiniteNumber(value);
  return Number.isFinite(parsed) ? formatComputedNumber(parsed) : "-";
}

function formatHsAreaAxisValue(value: number, index: number, prefix: "R" | "C"): string {
  return Number.isFinite(value) ? formatComputedNumber(value) : `${prefix}${index + 1}`;
}

function formatHsAreaCellValue(value: number): string {
  return Number.isFinite(value) ? formatComputedNumber(value) : "-";
}

function isHsWeightZeroCellText(value: string): boolean {
  const text = value.trim();
  if (!isSourceNumberText(text)) return false;

  const unsignedText = text.replace(/^[-+]/, "");
  if (/^0x/i.test(unsignedText)) {
    return /^0x0+$/i.test(unsignedText);
  }

  const mantissa = unsignedText.split(/[eE]/, 1)[0] ?? "";
  return mantissa.includes("0") && /^[0.]+$/.test(mantissa);
}

function formatHsWeightInterpolatedValue(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : "-";
}

function formatHsWeightWetValue(value: string | null): string {
  const parsed = parseFiniteNumber(value);
  return Number.isFinite(parsed) ? formatComputedNumber(parsed) : "-";
}

function formatHsTargetTitleValue(value: string | null): string {
  const parsed = parseFiniteNumber(value);
  return Number.isFinite(parsed) ? formatComputedNumber(parsed) : "-";
}

function interpolateTouchMeterTarget(bv: number, yLow: number, yHigh: number): number {
  if (!Number.isFinite(yLow) || !Number.isFinite(yHigh)) return NaN;
  if (!Number.isFinite(bv)) return NaN;
  if (bv <= TOUCH_METER_TARGET_BV_LOW) return yLow;
  if (bv >= TOUCH_METER_TARGET_BV_HIGH) return yHigh;
  const ratio = (bv - TOUCH_METER_TARGET_BV_LOW) / (TOUCH_METER_TARGET_BV_HIGH - TOUCH_METER_TARGET_BV_LOW);
  return yLow + (yHigh - yLow) * ratio;
}

function cleanLabel(comment: string): string {
  return comment
    .replace(/^[/\s*]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pathTail(path: string): string {
  const match = path.match(/(?:\[|\.)\d+\]?$/);
  return match?.[0] ?? path;
}

function isPathUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`);
}

function readTomlValue(tomlData: Record<string, string>, key: string | undefined): string | null {
  if (!key) return null;
  const value = tomlData[key] ?? tomlData[key.toLowerCase()] ?? findCaseInsensitiveTomlValue(tomlData, key);
  if (value === undefined || value === null || value === "") return null;
  return Number.isFinite(parseFiniteNumber(value)) ? String(value).trim() : null;
}

function readFirstTomlValue(tomlData: Record<string, string>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = readTomlValue(tomlData, key);
    if (value !== null) return value;
  }
  return null;
}

function findCaseInsensitiveTomlValue(tomlData: Record<string, string>, key: string): string | undefined {
  const lowerKey = key.toLowerCase();
  for (const [candidate, value] of Object.entries(tomlData)) {
    if (candidate.toLowerCase() === lowerKey) return value;
  }
  return undefined;
}

function firstNumericString(values: string[] | undefined): string | null {
  const found = values?.find((value) => Number.isFinite(parseFiniteNumber(value)));
  return found === undefined ? null : found.trim();
}

function parseFiniteNumber(value: string | undefined | null): number {
  if (value === undefined || value === null) return NaN;
  const parsed = Number.parseFloat(String(value).trim());
  return Number.isFinite(parsed) ? parsed : NaN;
}

function isSourceNumberText(value: string): boolean {
  if (!value) return false;
  SOURCE_NUMBER_RE.lastIndex = 0;
  const match = SOURCE_NUMBER_RE.exec(value);
  return Boolean(match && match[0] === value);
}

function interpolateTableValue(
  x: number,
  xValues: string[] | undefined,
  yValues: string[] | undefined,
): number {
  if (!Number.isFinite(x) || !xValues || !yValues) return NaN;
  const count = Math.min(xValues.length, yValues.length);
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const px = parseFiniteNumber(xValues[i]);
    const py = parseFiniteNumber(yValues[i]);
    if (Number.isFinite(px) && Number.isFinite(py)) {
      points.push({ x: px, y: py });
    }
  }
  if (points.length === 0) return NaN;
  points.sort((a, b) => a.x - b.x);
  if (points.length === 1 || x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x <= right.x) {
      if (right.x === left.x) return left.y;
      const ratio = (x - left.x) / (right.x - left.x);
      return left.y + (right.y - left.y) * ratio;
    }
  }
  return last.y;
}

function interpolateNumericCurve(x: number, xValues: number[], yValues: number[]): number {
  if (!Number.isFinite(x) || xValues.length === 0 || yValues.length === 0) return NaN;
  const count = Math.min(xValues.length, yValues.length);
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const px = xValues[i];
    const py = yValues[i];
    if (Number.isFinite(px) && Number.isFinite(py)) {
      points.push({ x: px, y: py });
    }
  }
  if (points.length === 0) return NaN;
  points.sort((a, b) => a.x - b.x);
  if (points.length === 1 || x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x <= right.x) {
      if (right.x === left.x) return left.y;
      const ratio = (x - left.x) / (right.x - left.x);
      return left.y + (right.y - left.y) * ratio;
    }
  }
  return last.y;
}

function locateLinearInterpolationIndexes(x: number, xValues: number[]): Set<number> {
  const result = new Set<number>();
  if (!Number.isFinite(x) || xValues.length === 0) return result;
  const points = xValues
    .map((value, index) => ({ value, index }))
    .filter((point) => Number.isFinite(point.value))
    .sort((a, b) => a.value - b.value);
  if (points.length === 0) return result;
  const exact = points.find((point) => point.value === x);
  if (exact) {
    result.add(exact.index);
    return result;
  }
  if (points.length === 1 || x <= points[0].value) {
    result.add(points[0].index);
    return result;
  }
  const last = points[points.length - 1];
  if (x >= last.value) {
    result.add(last.index);
    return result;
  }
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x < right.value) {
      result.add(left.index);
      result.add(right.index);
      return result;
    }
  }
  result.add(last.index);
  return result;
}

function buildMidCurvePoints(source: MidCurveSource | null): Array<{ x: number; y: number }> {
  if (!source) return [];
  const points: Array<{ x: number; y: number }> = [];
  appendCurvePairs(points, source.x1, source.y1);
  appendCurvePairs(points, source.x2, source.y2);
  const byX = new Map<number, number>();
  for (const point of points) {
    byX.set(point.x, point.y);
  }
  return Array.from(byX.entries())
    .map(([x, y]) => ({ x, y }))
    .sort((a, b) => a.x - b.x);
}

function buildB2dCurvePoints(source: B2dCurveSource | null): Array<{ x: number; y: number }> {
  if (!source) return [];
  const points: Array<{ x: number; y: number }> = [];
  appendCurvePairs(points, source.x, source.y);
  return points.sort((a, b) => a.x - b.x);
}

function buildB2dCorrCurvePoints(source: B2dCorrCurveSource | null): Array<{ x: number; y: number }> {
  if (!source) return [];
  const points: Array<{ x: number; y: number }> = [];
  const p1x = parseFiniteNumber(firstNumericString(source.x1));
  const p1y = parseFiniteNumber(firstNumericString(source.y1));
  const p2x = parseFiniteNumber(firstNumericString(source.x2));
  const p2y = parseFiniteNumber(firstNumericString(source.y2));
  if (Number.isFinite(p1x) && Number.isFinite(p1y)) points.push({ x: p1x, y: p1y });
  if (Number.isFinite(p2x) && Number.isFinite(p2y)) points.push({ x: p2x, y: p2y });
  return points.sort((a, b) => a.x - b.x);
}

function buildSegmentedMidPoints(
  sourcePoints: Array<{ x: number; y: number }>,
  startX = 400,
  endX = 800,
): Array<{ x: number; y: number }> {
  const left = Math.min(startX, endX);
  const right = Math.max(startX, endX);
  const span = right - left;
  const byX = new Map<number, number>();
  for (const point of sourcePoints) {
    if (point.x < 400 || point.x > 800) continue;
    const ratio = (point.x - 400) / 400;
    const mappedX = span === 0 ? left : left + ratio * span;
    byX.set(mappedX, clamp(point.y, 0, 1024));
  }
  // The final THD curve must connect Base at the left boundary and THD_MAX at the right boundary.
  byX.set(left, 0);
  byX.set(right, 1024);
  return Array.from(byX.entries())
    .map(([x, y]) => ({ x, y }))
    .sort((a, b) => a.x - b.x);
}

function appendCurvePairs(target: Array<{ x: number; y: number }>, xValues: string[], yValues: string[]) {
  const count = Math.min(xValues.length, yValues.length);
  for (let i = 0; i < count; i += 1) {
    const x = parseFiniteNumber(xValues[i]);
    const y = parseFiniteNumber(yValues[i]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      target.push({ x, y });
    }
  }
}

function midValueAtCorr(x: number, points: Array<{ x: number; y: number }>, fallback: number): number {
  const fromSource = interpolatePointValue(x, points);
  if (Number.isFinite(fromSource)) return clamp(fromSource, 0, 1024);
  return Number.isFinite(fallback) ? clamp(fallback, 0, 1024) : NaN;
}

function computeSegmentedThd(
  corrDrMidratio: number,
  baseValue: number,
  expValue: number,
  thdMaxValue: number,
  midPoints: Array<{ x: number; y: number }>,
  fallbackMid: number,
  startX = 400,
  endX = 800,
): number {
  if (!Number.isFinite(corrDrMidratio) || !Number.isFinite(baseValue) || !Number.isFinite(expValue)) return NaN;
  const left = Math.min(startX, endX);
  const right = Math.max(startX, endX);
  if (corrDrMidratio < left) return baseValue;
  if (corrDrMidratio > right) return Number.isFinite(thdMaxValue) ? thdMaxValue : NaN;
  const mid = midValueAtCorr(corrDrMidratio, midPoints, fallbackMid);
  return Number.isFinite(mid)
    ? baseValue * 2 ** ((expValue / 1000) * (mid / 1024))
    : NaN;
}

function interpolatePointValue(x: number, points: Array<{ x: number; y: number }>): number {
  if (!Number.isFinite(x) || points.length === 0) return NaN;
  if (points.length === 1 || x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x <= right.x) {
      if (right.x === left.x) return left.y;
      const ratio = (x - left.x) / (right.x - left.x);
      return left.y + (right.y - left.y) * ratio;
    }
  }
  return last.y;
}

function normalizeB2dKeyPoints(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  return points
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .slice(0, 2)
    .sort((a, b) => a.x - b.x);
}

function b2dFunctionValue(x: number, left: { x: number; y: number }, right: { x: number; y: number }): number {
  if (!Number.isFinite(x)) return NaN;
  if (x < left.x) return left.y;
  if (x > right.x) return right.y;
  if (right.x === left.x) return (left.y + right.y) / 2;
  const ratio = (x - left.x) / (right.x - left.x);
  return left.y + (right.y - left.y) * ratio;
}

function computeRatioFromKeyPoints(x: number, points: Array<{ x: number; y: number }>): number {
  const keyPoints = normalizeB2dKeyPoints(points);
  if (keyPoints.length !== 2) return NaN;
  return b2dFunctionValue(x, keyPoints[0], keyPoints[1]);
}

function updateThresholdRowsCell(
  rows: MainTargetThresholdRow[],
  label: MainTargetThresholdRow["label"],
  cellIndex: number,
  value: string,
): MainTargetThresholdRow[] {
  return rows.map((row) => {
    if (row.label !== label) return row;
    const values = [...row.values];
    values[cellIndex] = value;
    const fields = row.fields.map((field, index) => index === cellIndex ? { ...field, value } : field);
    return { ...row, values, fields };
  });
}

function updateMtwvRowsCell(
  rows: MtwvTableRow[],
  rowId: string,
  cellIndex: number,
  value: string,
): MtwvTableRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const values = [...row.values];
    values[cellIndex] = value;
    const fields = row.fields.map((field, index) => index === cellIndex ? { ...field, value } : field);
    return { ...row, values, fields };
  });
}

function nsTableHasUnsavedChanges(
  source: NsProbabilityCurveSource | NsNorTSource | null,
  draftText: string | null | undefined,
  savedText: string | null | undefined,
): boolean {
  if (!source || !draftText || !savedText) return false;
  const numericFields = "bvValues" in source ? nsNumericSourceFields(source) : source.fields;
  if ("bvValues" in source && source.skySuppressionField) {
    const field = source.skySuppressionField;
    const current = locateNsSkySuppressionToken(draftText, field, true)?.value;
    const saved = locateNsSkySuppressionToken(savedText, field, true)?.value;
    if (saved !== undefined && (current !== saved || field.value !== saved)) return true;
  }
  const pending: Array<{ value: number; field: FieldEntry | null | undefined }> = [];
  const curves = "bv" in source ? [source.bv, source.cdf] : [source.flatProb, ...(source.skyProb ? [source.skyProb] : [])];
  for (const curve of curves) {
    for (const id of NS_PROBABILITY_CURVE_FIELD_ORDER) pending.push({ value: curve[id], field: curve.fields[id] });
  }
  if ("bvValues" in source) {
    pending.push(
      ...source.bvValues.map((value, index) => ({ value, field: source.bvFields[index] })),
      ...source.thdValues.map((value, index) => ({ value, field: source.thdFields[index] })),
      ...source.nsEvdIntervalValues.map((value, index) => ({ value, field: source.nsEvdIntervalFields[index] })),
      ...source.nsEvdDefineValues.map((value, index) => ({ value, field: source.nsEvdDefineFields[index] })),
      ...Object.values(source.flatSettings).map(({ value, field }) => ({ value, field })),
    );
  }
  return pending.some(({ field, value }) => {
    if (!field) return false;
    const draft = sourceFieldNumber(draftText, field, numericFields);
    const saved = sourceFieldNumber(savedText, field, numericFields);
    return Number.isFinite(saved) && ((Number.isFinite(draft) && draft !== saved) || (Number.isFinite(value) && value !== saved));
  });
}

function getNsProbabilityTargetField(
  source: NsProbabilityCurveSource,
  target: NsProbabilityCurveCellTarget,
): FieldEntry | null {
  return source[target.curveId].fields[target.fieldId] ?? null;
}

function previewNsProbabilitySourceTarget(
  source: NsProbabilityCurveSource,
  target: NsProbabilityCurveCellTarget,
  value: string,
): NsProbabilityCurveSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  return {
    ...source,
    [target.curveId]: {
      ...source[target.curveId],
      [target.fieldId]: numericValue,
    },
  };
}

function updateNsProbabilitySourceField(
  source: NsProbabilityCurveSource,
  field: FieldEntry,
  value: string,
): NsProbabilityCurveSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateCurve = (curve: NsProbabilityCurve): NsProbabilityCurve => {
    const nextCurve = { ...curve, fields: { ...curve.fields } };
    for (const fieldId of NS_PROBABILITY_CURVE_FIELD_ORDER) {
      if (!sameFieldEntry(curve.fields[fieldId], field)) continue;
      nextCurve.fields[fieldId] = updateField(curve.fields[fieldId]);
      if (Number.isFinite(numericValue)) nextCurve[fieldId] = numericValue;
    }
    return nextCurve;
  };

  return {
    ...source,
    bv: updateCurve(source.bv),
    cdf: updateCurve(source.cdf),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function getNsNorTTargetField(source: NsNorTSource, target: NsNorTCellTarget): FieldEntry | null {
  if (target.kind === "thdTable") {
    return target.row === "bv"
      ? source.bvFields[target.index] ?? null
      : source.thdFields[target.index] ?? null;
  }
  if (target.kind === "evdDefine") {
    return target.row === "interval"
      ? source.nsEvdIntervalFields[target.index] ?? null
      : source.nsEvdDefineFields[target.index] ?? null;
  }
  if (target.kind === "flatSetting") return source.flatSettings[target.id].field;
  return source[target.kind]?.fields[target.fieldId] ?? null;
}

function previewNsNorTSourceTarget(source: NsNorTSource, target: NsNorTCellTarget, value: string): NsNorTSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  if (target.kind === "thdTable") {
    return target.row === "bv"
      ? { ...source, bvValues: source.bvValues.map((item, index) => index === target.index ? numericValue : item) }
      : { ...source, thdValues: source.thdValues.map((item, index) => index === target.index ? numericValue : item) };
  }
  if (target.kind === "evdDefine") {
    return target.row === "interval"
      ? {
          ...source,
          nsEvdIntervalValues: source.nsEvdIntervalValues.map((item, index) => index === target.index ? numericValue : item),
        }
      : {
          ...source,
          nsEvdDefineValues: source.nsEvdDefineValues.map((item, index) => index === target.index ? numericValue : item),
        };
  }
  if (target.kind === "flatSetting") {
    return {
      ...source,
      flatSettings: {
        ...source.flatSettings,
        [target.id]: {
          ...source.flatSettings[target.id],
          value: numericValue,
        },
      },
    };
  }
  const curve = source[target.kind];
  if (!curve) return source;
  return {
    ...source,
    [target.kind]: {
      ...curve,
      [target.fieldId]: numericValue,
    },
  };
}

function updateNsNorTSourceTarget(
  source: NsNorTSource,
  target: NsNorTCellTarget,
  field: FieldEntry,
  value: string,
): NsNorTSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateValue = (candidate: number, candidateField: FieldEntry | null): number =>
    candidateField && sameFieldEntry(candidateField, field) && Number.isFinite(numericValue) ? numericValue : candidate;
  const nextSource = previewNsNorTSourceTarget(source, target, value);
  const nextFlatSettings = Object.fromEntries(
    (Object.entries(nextSource.flatSettings) as Array<[NsNorTFlatSettingId, NsNorTSource["flatSettings"][NsNorTFlatSettingId]]>)
      .map(([id, setting]) => [
        id,
        {
          ...setting,
          value: updateValue(setting.value, setting.field),
          field: updateField(setting.field),
        },
      ]),
  ) as NsNorTSource["flatSettings"];
  const updateCurve = (curve: NsProbabilityCurve): NsProbabilityCurve => {
    const next = { ...curve, fields: { ...curve.fields } };
    for (const fieldId of NS_PROBABILITY_CURVE_FIELD_ORDER) {
      const candidate = next.fields[fieldId];
      if (!sameFieldEntry(candidate, field)) continue;
      next.fields[fieldId] = updateField(candidate);
      if (Number.isFinite(numericValue)) next[fieldId] = numericValue;
    }
    return next;
  };

  return {
    ...nextSource,
    bvValues: nextSource.bvValues.map((item, index) => updateValue(item, nextSource.bvFields[index] ?? null)),
    thdValues: nextSource.thdValues.map((item, index) => updateValue(item, nextSource.thdFields[index] ?? null)),
    nsEvdIntervalValues: nextSource.nsEvdIntervalValues.map((item, index) => updateValue(item, nextSource.nsEvdIntervalFields[index] ?? null)),
    nsEvdDefineValues: nextSource.nsEvdDefineValues.map((item, index) => updateValue(item, nextSource.nsEvdDefineFields[index] ?? null)),
    bvFields: nextSource.bvFields.map(updateField),
    thdFields: nextSource.thdFields.map(updateField),
    nsEvdIntervalFields: nextSource.nsEvdIntervalFields.map(updateField),
    nsEvdDefineFields: nextSource.nsEvdDefineFields.map(updateField),
    flatSettings: nextFlatSettings,
    flatProb: updateCurve(nextSource.flatProb),
    skyProb: nextSource.skyProb ? updateCurve(nextSource.skyProb) : undefined,
    fields: nextSource.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function previewNsNorTSourceFromDraft(
  source: NsNorTSource | null,
  draftText: string | null | undefined,
  preview: NsAreaCellPreview | null = null,
): NsNorTSource | null {
  if (!source) return null;
  const rawToken = source.skySuppressionField && draftText
    ? locateNsSkySuppressionToken(draftText, source.skySuppressionField, true) : null;
  const rawChanged = rawToken && rawToken.value !== source.skySuppressionField?.value;
  const skySuppressionField = source.skySuppressionField && rawChanged
    ? { ...source.skySuppressionField, value: rawToken.value, column_start: rawToken.columnStart, column_end: rawToken.columnEnd }
    : source.skySuppressionField;
  const draft = hsDraftProjection(nsNumericSourceFields({ ...source, skySuppressionField }), draftText);
  const previewValue = parseFiniteNumber(preview?.value);
  const hasPreview = preview && Number.isFinite(previewValue)
    && source.fields.some((field) => sameFieldEntry(field, preview.field));
  if (!draft && !hasPreview && !rawChanged) return source;
  // A focused preview changes numeric inputs, but keeps committed field text so
  // Escape can restore it. Committed draft tokens update both value and metadata.
  const field = (entry: FieldEntry | null) => draft ? draft.field(entry) : entry;
  const value = (original: number, entry: FieldEntry | null | undefined) =>
    hasPreview && sameFieldEntry(entry, preview.field) ? previewValue : draft ? draft.value(original, entry) : original;
  const curve = (input: NsProbabilityCurve): NsProbabilityCurve => ({
    ...input,
    x0: value(input.x0, input.fields.x0), x1: value(input.x1, input.fields.x1),
    y0: value(input.y0, input.fields.y0), y1: value(input.y1, input.fields.y1),
    fields: { x0: field(input.fields.x0), x1: field(input.fields.x1), y0: field(input.fields.y0), y1: field(input.fields.y1) },
  });
  return {
    ...source,
    skySuppressionField,
    bvValues: source.bvValues.map((item, index) => value(item, source.bvFields[index])),
    thdValues: source.thdValues.map((item, index) => value(item, source.thdFields[index])),
    bvFields: source.bvFields.map(field), thdFields: source.thdFields.map(field),
    nsEvdIntervalValues: source.nsEvdIntervalValues.map((item, index) => value(item, source.nsEvdIntervalFields[index])),
    nsEvdDefineValues: source.nsEvdDefineValues.map((item, index) => value(item, source.nsEvdDefineFields[index])),
    nsEvdIntervalFields: source.nsEvdIntervalFields.map(field), nsEvdDefineFields: source.nsEvdDefineFields.map(field),
    flatSettings: Object.fromEntries(Object.entries(source.flatSettings).map(([id, setting]) => [
      id, { ...setting, value: value(setting.value, setting.field), field: field(setting.field) },
    ])) as NsNorTSource["flatSettings"],
    flatProb: curve(source.flatProb),
    skyProb: source.skyProb ? curve(source.skyProb) : undefined,
    fields: draft ? source.fields.map((entry) => draft.field(entry)!) : source.fields,
  };
}

function nsNumericSourceFields(source: NsNorTSource): FieldEntry[] {
  const raw = source.skySuppressionField;
  return raw && isSourceNumberText(raw.value) ? [...source.fields, raw].sort(compareFieldEntries) : source.fields;
}

function isNsSourceScalarText(value: string): boolean {
  return isSourceNumberText(value)
    || /^(?:[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*|"(?:[^"\\\r\n]|\\[^\r\n])*"|'(?:[^'\\\r\n]|\\[^\r\n])*')$/.test(value);
}

function locateNsSkySuppressionToken(text: string, field: FieldEntry, allowChanged = false) {
  const line = faceSourceLines(text)[field.line - 1];
  if (line === undefined) return null;
  const encoder = new TextEncoder();
  const tokens = Array.from(line.matchAll(/\/\/.*|\/\*.*?\*\/|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[-+]?(?:0[xX][\da-fA-F]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?[uUlLfF]*|[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*/g))
    .filter((match) => !match[0].startsWith("//") && !match[0].startsWith("/*"))
    .map((match) => ({ value: match[0], start: match.index!, end: match.index! + match[0].length,
      columnStart: encoder.encode(line.slice(0, match.index)).length,
      columnEnd: encoder.encode(line.slice(0, match.index! + match[0].length)).length }));
  const exact = tokens.find((token) => token.columnStart === field.column_start && (allowChanged || token.value === field.value));
  const matches = tokens.filter((token) => token.value === field.value);
  const token = exact ?? (matches.length === 1 ? matches[0] : null);
  return token && isNsSourceScalarText(token.value) ? { ...token, line } : null;
}

function replaceNsSkySuppressionValue(text: string, field: FieldEntry, value: string) {
  const trimmed = value.trim();
  if (!isNsSourceScalarText(trimmed)) return null;
  const token = locateNsSkySuppressionToken(text, field);
  if (!token) return null;
  const lines = [...faceSourceLines(text)];
  lines[field.line - 1] = token.line.slice(0, token.start) + trimmed + token.line.slice(token.end);
  return { text: lines.join("\n"), field: { ...field, value: trimmed, column_start: token.columnStart,
    column_end: token.columnStart + new TextEncoder().encode(trimmed).length } };
}

function getHsWeightTargetField(source: HsWeightSource, target: HsWeightCellTarget): FieldEntry | null {
  if (target.kind === "bv") return source.bvAxisFields[target.bvIndex] ?? null;
  if (target.kind === "dr") return source.drB2dFields[target.bvIndex]?.[target.drIndex] ?? null;
  if (target.kind === "mid") return source.midAxisFields[target.midIndex] ?? null;
  return source.valueFields[target.bvIndex]?.[target.drIndex]?.[target.midIndex]?.[target.channelIndex] ?? null;
}

function hsWeightHasUnsavedChanges(
  source: HsWeightSource | null,
  draftText: string | null | undefined,
  savedText: string | null | undefined,
): boolean {
  if (!source || !draftText || !savedText) return false;
  // Include in-focus previews: clicking Save blurs/commits the input before
  // invoking the shared source save handler, so the latest value is saved.
  const pendingValues = [
    ...source.bvAxis.map((value, index) => ({ value, field: source.bvAxisFields[index] })),
    ...source.midAxis.map((value, index) => ({ value, field: source.midAxisFields[index] })),
    ...source.drB2dRows.flatMap((row, bv) => row.map((value, dr) => ({ value, field: source.drB2dFields[bv]?.[dr] }))),
    ...source.values.flatMap((rows, bv) => rows.flatMap((mids, dr) => mids.flatMap((channels, mid) =>
      channels.map((value, channel) => ({ value, field: source.valueFields[bv]?.[dr]?.[mid]?.[channel] }))))),
  ];
  return pendingValues.some(({ field, value }) => {
    if (!field) return false;
    const draft = sourceFieldNumber(draftText, field, source.fields);
    const saved = sourceFieldNumber(savedText, field, source.fields);
    return Number.isFinite(saved) && ((Number.isFinite(draft) && draft !== saved) || (Number.isFinite(value) && value !== saved));
  });
}

function previewHsWeightSourceTarget(source: HsWeightSource, target: HsWeightCellTarget, value: string): HsWeightSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  if (target.kind === "bv") {
    return {
      ...source,
      bvAxis: source.bvAxis.map((item, index) => index === target.bvIndex ? numericValue : item),
    };
  }
  if (target.kind === "dr") {
    return {
      ...source,
      drB2dRows: source.drB2dRows.map((row, bvIndex) =>
        bvIndex === target.bvIndex
          ? row.map((item, drIndex) => drIndex === target.drIndex ? numericValue : item)
          : row,
      ),
    };
  }
  if (target.kind === "mid") {
    return {
      ...source,
      midAxis: source.midAxis.map((item, index) => index === target.midIndex ? numericValue : item),
    };
  }
  return {
    ...source,
    values: source.values.map((bvRows, bvIndex) =>
      bvIndex === target.bvIndex
        ? bvRows.map((drRows, drIndex) =>
            drIndex === target.drIndex
              ? drRows.map((midRows, midIndex) =>
                  midIndex === target.midIndex
                    ? midRows.map((item, channelIndex) => channelIndex === target.channelIndex ? numericValue : item)
                    : midRows,
                )
              : drRows,
          )
        : bvRows,
    ),
  };
}

// Project a draft in one pass, retaining parser field coordinates and the loaded
// snapshot. HS, NS DT and Normal Target consume this same projection.
function hsDraftProjection(fields: FieldEntry[], draftText: string | null | undefined) {
  if (!draftText) return null;
  const key = (field: FieldEntry) => `${field.path}\u0000${field.line}\u0000${field.index}`;
  const changed = new Map<string, FieldEntry>();
  for (const field of fields) {
    const token = sourceFieldToken(draftText, field, fields);
    if (token !== null && isSourceNumberText(token) && token !== field.value) {
      changed.set(key(field), { ...field, value: token });
    }
  }
  if (changed.size === 0) return null;
  const field = (entry: FieldEntry | null) => entry ? changed.get(key(entry)) ?? entry : null;
  const value = (original: number, entry: FieldEntry | null | undefined) => {
    const updated = entry ? changed.get(key(entry)) : null;
    return updated ? parseFiniteNumber(updated.value) : original;
  };
  return { field, value, fields: fields.map((entry) => changed.get(key(entry)) ?? entry) };
}

function previewHsWeightSourceFromDraft(source: HsWeightSource | null, draftText: string | null | undefined): HsWeightSource | null {
  if (!source) return null;
  const draft = hsDraftProjection(source.fields, draftText);
  if (!draft) return source;
  return {
    ...source,
    bvAxis: source.bvAxis.map((value, index) => draft.value(value, source.bvAxisFields[index])),
    bvAxisFields: source.bvAxisFields.map(draft.field),
    midAxis: source.midAxis.map((value, index) => draft.value(value, source.midAxisFields[index])),
    midAxisFields: source.midAxisFields.map(draft.field),
    drB2dRows: source.drB2dRows.map((row, bv) => row.map((value, dr) => draft.value(value, source.drB2dFields[bv]?.[dr]))),
    drB2dFields: source.drB2dFields.map((row) => row.map(draft.field)),
    values: source.values.map((rows, bv) => rows.map((mids, dr) => mids.map((channels, mid) =>
      channels.map((value, channel) => draft.value(value, source.valueFields[bv]?.[dr]?.[mid]?.[channel]))))),
    valueFields: source.valueFields.map((rows) => rows.map((mids) => mids.map((channels) => channels.map(draft.field)))),
    fields: draft.fields,
  };
}

function previewHsAreaSourceFromDraft(source: HsAreaSource | null, draftText: string | null | undefined): HsAreaSource | null {
  if (!source) return null;
  const draft = hsDraftProjection(source.fields, draftText);
  if (!draft) return source;
  return {
    ...source,
    rowHeaders: source.rowHeaders.map((value, index) => draft.value(value, source.rowHeaderFields[index])),
    rowHeaderFields: source.rowHeaderFields.map(draft.field),
    columnHeaders: source.columnHeaders.map((value, index) => draft.value(value, source.columnHeaderFields[index])),
    columnHeaderFields: source.columnHeaderFields.map(draft.field),
    values: source.values.map((row, r) => row.map((value, c) => draft.value(value, source.valueFields[r]?.[c]))),
    valueFields: source.valueFields.map((row) => row.map(draft.field)),
    fields: draft.fields,
  };
}

function updateHsWeightSourceField(source: HsWeightSource, field: FieldEntry, value: string): HsWeightSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateValue = (candidate: number, candidateField: FieldEntry | null): number =>
    candidateField && sameFieldEntry(candidateField, field) && Number.isFinite(numericValue) ? numericValue : candidate;

  return {
    ...source,
    bvAxis: source.bvAxis.map((item, index) => updateValue(item, source.bvAxisFields[index] ?? null)),
    bvAxisFields: source.bvAxisFields.map(updateField),
    drB2dRows: source.drB2dRows.map((row, bvIndex) =>
      row.map((item, drIndex) => updateValue(item, source.drB2dFields[bvIndex]?.[drIndex] ?? null)),
    ),
    drB2dFields: source.drB2dFields.map((row) => row.map(updateField)),
    midAxis: source.midAxis.map((item, index) => updateValue(item, source.midAxisFields[index] ?? null)),
    midAxisFields: source.midAxisFields.map(updateField),
    values: source.values.map((bvRows, bvIndex) =>
      bvRows.map((drRows, drIndex) =>
        drRows.map((midRows, midIndex) =>
          midRows.map((item, channelIndex) =>
            updateValue(item, source.valueFields[bvIndex]?.[drIndex]?.[midIndex]?.[channelIndex] ?? null),
          ),
        ),
      ),
    ),
    valueFields: source.valueFields.map((bvRows) =>
      bvRows.map((drRows) =>
        drRows.map((midRows) => midRows.map(updateField)),
      ),
    ),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function getHsAreaTargetField(source: HsAreaSource, target: HsAreaCellTarget): FieldEntry | null {
  if (target.kind === "rowHeader") return source.rowHeaderFields[target.rowIndex] ?? null;
  if (target.kind === "columnHeader") return source.columnHeaderFields[target.columnIndex] ?? null;
  return source.valueFields[target.rowIndex]?.[target.columnIndex] ?? null;
}

function previewHsAreaSourceTarget(source: HsAreaSource, target: HsAreaCellTarget, value: string): HsAreaSource {
  const numericValue = parseFiniteNumber(value);
  if (!Number.isFinite(numericValue)) return source;
  if (target.kind === "rowHeader") {
    return {
      ...source,
      rowHeaders: source.rowHeaders.map((item, index) => index === target.rowIndex ? numericValue : item),
    };
  }
  if (target.kind === "columnHeader") {
    return {
      ...source,
      columnHeaders: source.columnHeaders.map((item, index) => index === target.columnIndex ? numericValue : item),
    };
  }
  return {
    ...source,
    values: source.values.map((row, rowIndex) =>
      rowIndex === target.rowIndex
        ? row.map((item, columnIndex) => columnIndex === target.columnIndex ? numericValue : item)
        : row,
    ),
  };
}

function updateHsAreaSourceField(source: HsAreaSource, field: FieldEntry, value: string): HsAreaSource {
  const numericValue = parseFiniteNumber(value);
  const updateField = (candidate: FieldEntry | null): FieldEntry | null =>
    candidate && sameFieldEntry(candidate, field) ? { ...candidate, value } : candidate;
  const updateValue = (candidate: number, candidateField: FieldEntry | null): number =>
    candidateField && sameFieldEntry(candidateField, field) && Number.isFinite(numericValue) ? numericValue : candidate;

  return {
    ...source,
    rowHeaders: source.rowHeaders.map((item, index) => updateValue(item, source.rowHeaderFields[index] ?? null)),
    rowHeaderFields: source.rowHeaderFields.map(updateField),
    columnHeaders: source.columnHeaders.map((item, index) => updateValue(item, source.columnHeaderFields[index] ?? null)),
    columnHeaderFields: source.columnHeaderFields.map(updateField),
    values: source.values.map((row, rowIndex) =>
      row.map((item, columnIndex) => updateValue(item, source.valueFields[rowIndex]?.[columnIndex] ?? null)),
    ),
    valueFields: source.valueFields.map((row) => row.map(updateField)),
    fields: source.fields.map((item) => sameFieldEntry(item, field) ? { ...item, value } : item),
  };
}

function replaceHsWeightCellInSourceText(
  sourceText: string,
  source: HsWeightSource,
  field: FieldEntry,
  nextValue: string,
): string | null {
  return replaceSourceFieldInSourceText(sourceText, source.fields, field, nextValue);
}

function replaceHsAreaCellInSourceText(
  sourceText: string,
  source: HsAreaSource,
  field: FieldEntry,
  nextValue: string,
): string | null {
  return replaceSourceFieldInSourceText(sourceText, source.fields, field, nextValue);
}

function replaceNsProbabilityCellInSourceText(
  sourceText: string,
  source: NsProbabilityCurveSource,
  field: FieldEntry,
  nextValue: string,
): string | null {
  return replaceSourceFieldInSourceText(sourceText, source.fields, field, nextValue);
}

function replaceNsNorTCellInSourceText(
  sourceText: string,
  source: NsNorTSource,
  field: FieldEntry,
  nextValue: string,
): string | null {
  return replaceSourceFieldInSourceText(sourceText, nsNumericSourceFields(source), field, nextValue);
}

function replaceSourceFieldInSourceText(
  sourceText: string,
  fields: FieldEntry[],
  field: FieldEntry,
  nextValue: string,
): string | null {
  if (!sourceText) return null;
  const lines = sourceText.split("\n");
  const lineIndex = field.line - 1;
  const line = lines[lineIndex];
  if (line === undefined) return null;

  const ordinalOnLine = orderedSourceFieldsOnLine(fields, field.line).findIndex((item) => sameFieldEntry(item, field));
  const replaced = replaceNumericTokenInLine(line, ordinalOnLine, field.value, nextValue);
  if (replaced === null || replaced === line) return null;
  lines[lineIndex] = replaced;
  return lines.join("\n");
}

function sameFieldEntry(left: FieldEntry | null | undefined, right: FieldEntry | null | undefined): boolean {
  return Boolean(left && right && left.path === right.path && left.line === right.line && left.index === right.index);
}

const faceFieldsByLineCache = new WeakMap<FieldEntry[], Map<number, FieldEntry[]>>();

function orderedSourceFieldsOnLine(fields: FieldEntry[], line: number): FieldEntry[] {
  let byLine = faceFieldsByLineCache.get(fields);
  if (!byLine) {
    byLine = new Map();
    faceFieldsByLineCache.set(fields, byLine);
  }
  const cached = byLine.get(line);
  if (cached) return cached;
  const ordered = fields
    .filter((item) => item.line === line)
    .sort((left, right) => left.index - right.index || left.path.localeCompare(right.path))
    .filter((item, index, all) => all.findIndex((candidate) => sameFieldEntry(candidate, item)) === index);
  byLine.set(line, ordered);
  return ordered;
}

function sourceJumpDetails(fields: FieldEntry[], field: FieldEntry, value: string): ChartSourceJumpDetails {
  const ordinal = orderedSourceFieldsOnLine(fields, field.line)
    .findIndex((item) => sameFieldEntry(item, field));
  return {
    selection: {
      line: field.line,
      value,
      ordinal,
    },
  };
}

const faceSourceLinesCache = new Map<string, string[]>();
const faceSourceTokensCache = new Map<string, string[]>();

function faceSourceLines(sourceText: string): string[] {
  const cached = faceSourceLinesCache.get(sourceText);
  if (cached) return cached;
  const lines = sourceText.split("\n");
  if (faceSourceLinesCache.size >= 3) faceSourceLinesCache.delete(faceSourceLinesCache.keys().next().value!);
  faceSourceLinesCache.set(sourceText, lines);
  return lines;
}

function faceSourceTokens(line: string): string[] {
  const cached = faceSourceTokensCache.get(line);
  if (cached) return cached;
  const commentStart = findLineCommentStart(line);
  const code = commentStart < 0 ? line : line.slice(0, commentStart);
  SOURCE_NUMBER_RE.lastIndex = 0;
  const tokens = Array.from(code.matchAll(SOURCE_NUMBER_RE), (match) => match[0]);
  if (faceSourceTokensCache.size >= 512) faceSourceTokensCache.clear();
  faceSourceTokensCache.set(line, tokens);
  return tokens;
}

function sourceFieldToken(sourceText: string | null | undefined, field: FieldEntry | null | undefined, fields: FieldEntry[]): string | null {
  if (!sourceText || !field) return null;
  const line = faceSourceLines(sourceText)[field.line - 1];
  if (line === undefined) return null;
  const ordered = orderedSourceFieldsOnLine(fields, field.line);
  const ordinal = ordered.findIndex((item) => sameFieldEntry(item, field));
  return faceSourceTokens(line)[ordinal] ?? null;
}

function sourceFieldNumber(sourceText: string | null | undefined, field: FieldEntry | null | undefined, fields: FieldEntry[]): number {
  return parseFiniteNumber(sourceFieldToken(sourceText, field, fields));
}

function sourceFieldDelta(sourceText: string | null | undefined, field: FieldEntry | null | undefined, fields: FieldEntry[], currentValue: string): number | undefined {
  const historical = sourceFieldNumber(sourceText, field, fields);
  const current = parseFiniteNumber(currentValue);
  return Number.isFinite(historical) && Number.isFinite(current) ? current - historical : undefined;
}

function faceTableHasUnsavedChanges(
  source: FaceProbSource | FaceBvDrTableSource | null,
  draftText: string | null | undefined,
  savedText: string | null | undefined,
): boolean {
  if (!source || !draftText || !savedText) return false;
  const pendingValues: Array<{ field: FieldEntry | null; value: number }> = "rows" in source
    ? source.rows.flatMap((row) => row.values.map((value, index) => ({ field: row.fields[index] ?? null, value: parseFiniteNumber(value) })))
    : [
        ...source.rowHeaders.map((value, index) => ({ field: source.rowHeaderFields[index] ?? null, value })),
        ...source.columnHeaders.map((value, index) => ({ field: source.columnHeaderFields[index] ?? null, value })),
        ...source.values.flatMap((row, rowIndex) => row.map((value, columnIndex) => ({
          field: source.valueFields[rowIndex]?.[columnIndex] ?? null, value,
        }))),
      ];
  return pendingValues.some(({ field, value }) => {
    if (!field) return false;
    const draft = sourceFieldNumber(draftText, field, source.fields);
    const saved = sourceFieldNumber(savedText, field, source.fields);
    return Number.isFinite(saved) && ((Number.isFinite(draft) && draft !== saved) || (Number.isFinite(value) && value !== saved));
  });
}

function FaceTableSaveButton({
  dirty, hideWhenClean = false, onSave,
}: {
  dirty: boolean;
  hideWhenClean?: boolean;
  onSave?: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (hideWhenClean && !dirty) return null;
  return (
    <button
      type="button"
      style={{ ...groupSourceButtonStyle(Boolean(dirty && onSave)), opacity: dirty ? 1 : 0.45, position: "relative" }}
      disabled={!dirty || !onSave || saving}
      title={error ?? (dirty ? "保存表格修改" : "表格未修改")}
      aria-label={dirty ? "保存表格修改" : "表格未修改"}
      onClick={() => {
        if (!onSave) return;
        setSaving(true);
        setError(null);
        void onSave().catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
          .finally(() => setSaving(false));
      }}
    >
      <Save24Regular className="h-4 w-4" />
      {dirty && <span style={{ position: "absolute", top: -4, right: -2, color: "var(--colorPaletteRedForeground1)", fontWeight: 700 }}>*</span>}
    </button>
  );
}

function replaceThresholdCellInSourceText(
  sourceText: string,
  row: MainTargetThresholdRow,
  cellIndex: number,
  nextValue: string,
): string | null {
  const field = row.fields[cellIndex];
  if (!field || !sourceText) return null;
  const lines = sourceText.split("\n");
  const lineIndex = field.line - 1;
  const line = lines[lineIndex];
  if (line === undefined) return null;

  const fieldsOnLine = row.fields
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.line === field.line)
    .sort((a, b) => a.item.index - b.item.index || a.item.path.localeCompare(b.item.path));
  const ordinalOnLine = fieldsOnLine.findIndex(({ index }) => index === cellIndex);
  const replaced = replaceNumericTokenInLine(line, ordinalOnLine, field.value, nextValue);
  if (replaced === null || replaced === line) return null;
  lines[lineIndex] = replaced;
  return lines.join("\n");
}

function replaceMtwvCellInSourceText(
  sourceText: string,
  row: MtwvTableRow,
  cellIndex: number,
  nextValue: string,
): string | null {
  const field = row.fields[cellIndex];
  if (!field || !sourceText) return null;
  const lines = sourceText.split("\n");
  const lineIndex = field.line - 1;
  const line = lines[lineIndex];
  if (line === undefined) return null;

  const fieldsOnLine = row.fields
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.line === field.line)
    .sort((a, b) => a.item.index - b.item.index || a.item.path.localeCompare(b.item.path));
  const ordinalOnLine = fieldsOnLine.findIndex(({ index }) => index === cellIndex);
  const replaced = replaceNumericTokenInLine(line, ordinalOnLine, field.value, nextValue);
  if (replaced === null || replaced === line) return null;
  lines[lineIndex] = replaced;
  return lines.join("\n");
}

function replaceNumericTokenInLine(line: string, ordinalOnLine: number, oldValue: string, nextValue: string): string | null {
  const commentStart = findLineCommentStart(line);
  const codePart = commentStart < 0 ? line : line.slice(0, commentStart);
  const commentPart = commentStart < 0 ? "" : line.slice(commentStart);
  SOURCE_NUMBER_RE.lastIndex = 0;
  const tokenMatches = Array.from(codePart.matchAll(SOURCE_NUMBER_RE));
  if (tokenMatches.length === 0) return null;

  const ordinalMatch = ordinalOnLine >= 0 ? tokenMatches[ordinalOnLine] : undefined;
  if (ordinalMatch?.index !== undefined) {
    return replaceRange(codePart, ordinalMatch.index, ordinalMatch.index + ordinalMatch[0].length, nextValue) + commentPart;
  }

  const oldNormalized = oldValue.trim();
  const fallbackMatch = tokenMatches.find((match) => match[0] === oldNormalized);
  if (fallbackMatch?.index === undefined) return null;
  return replaceRange(codePart, fallbackMatch.index, fallbackMatch.index + fallbackMatch[0].length, nextValue) + commentPart;
}

function findLineCommentStart(line: string): number {
  const slash = line.indexOf("//");
  const block = line.indexOf("/*");
  if (slash < 0) return block;
  if (block < 0) return slash;
  return Math.min(slash, block);
}

function replaceRange(text: string, start: number, end: number, value: string): string {
  return `${text.slice(0, start)}${value}${text.slice(end)}`;
}

function interpolationColumnIndexes(x: number, xValues: string[] | undefined): Set<number> {
  const result = new Set<number>();
  if (!Number.isFinite(x) || !xValues) return result;
  const points = xValues
    .map((raw, index) => ({ x: parseFiniteNumber(raw), index }))
    .filter((point) => Number.isFinite(point.x))
    .sort((a, b) => a.x - b.x);
  if (points.length === 0) return result;
  const exact = points.find((point) => point.x === x);
  if (exact) {
    result.add(exact.index);
    return result;
  }
  if (points.length === 1 || x <= points[0].x) {
    result.add(points[0].index);
    return result;
  }
  const last = points[points.length - 1];
  if (x >= last.x) {
    result.add(last.index);
    return result;
  }
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1];
    const right = points[i];
    if (x < right.x) {
      result.add(left.index);
      result.add(right.index);
      return result;
    }
  }
  result.add(last.index);
  return result;
}

function formatComputedNumber(value: number): string {
  if (!Number.isFinite(value)) return "-";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function formatOneDecimalNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(1) : "-";
}

function normaliseNsProbability(value: number): number {
  return Number.isFinite(value) ? value / 1024 : NaN;
}

function formatNsProbabilityPercent(value: number): string {
  const ratio = normaliseNsProbability(value);
  return Number.isFinite(ratio) ? `${(ratio * 100).toFixed(1)}%` : "-";
}

function formatNsProbabilityReadout(value: number): string {
  return `P:${formatProbabilityReadoutNumber(value)}(${formatNsProbabilityPercent(value)})`;
}

function formatNsDtPcntPercent(value: number): string {
  return Number.isFinite(value) ? `${(value / 1000 * 100).toFixed(1)}%` : "-";
}

function formatProbabilityReadoutNumber(value: number): string {
  return formatOneDecimalNumber(value);
}

function formatThresholdNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : "-";
}

function formatRoundedNumber(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value)) : "-";
}

function formatExponentCoefficient(value: number): string {
  return Number.isFinite(value) ? (value / 1000).toFixed(3).replace(/\.?0+$/, "") : "-";
}

function formatMidRatioFactor(value: number): string {
  return Number.isFinite(value) ? (value / 1024).toFixed(2) : "-";
}

function formatInputNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function limitNumber(value: number, low: number, high: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(low) || !Number.isFinite(high)) return NaN;
  return clamp(value, Math.min(low, high), Math.max(low, high));
}

function blendFaceMetric(normalValue: number, nsValue: number, nsProb: number): number {
  if (!Number.isFinite(normalValue) || !Number.isFinite(nsValue) || !Number.isFinite(nsProb)) return NaN;
  return (nsValue * nsProb + normalValue * (1024 - nsProb)) / 1024;
}

function layoutNsProbabilityPointLabel({ width, axisY, pointX, pointY, axisLabel, input, probability, obstacles }: {
  width: number; axisY: number; pointX: number; pointY: number;
  axisLabel: string; input: string; probability: string;
  obstacles: Array<{ left: number; right: number; top: number; bottom: number }>;
}) {
  // Monospaced 12px text uses a conservative glyph width. Colon and value
  // columns are shared by both rows, so short names such as P stay aligned.
  const glyph = 7.5, margin = 8;
  const availableWidth = Math.max(1, width - margin * 2);
  const colonX = Math.max(axisLabel.length, 1) * glyph + 2;
  const stackedWidth = colonX + 9 + Math.max(input.length, probability.length) * glyph;
  const xPoint = Number.isFinite(pointX) ? pointX : width / 2;
  const yPoint = Number.isFinite(pointY) ? pointY : axisY;
  const blocked = [...obstacles, { left: xPoint - 6, right: xPoint + 6, top: yPoint - 6, bottom: yPoint + 6 }];
  const positions = (labelWidth: number) => [xPoint - labelWidth / 2, xPoint + 12, xPoint - labelWidth - 12]
    .map((x) => clamp(x, margin, Math.max(margin, width - labelWidth - margin)));
  const clear = (x: number, y: number, w: number, h: number) => !blocked.some((obstacle) =>
    rectsOverlap({ left: x, right: x + w, top: y, bottom: y + h }, obstacle));
  const stackedY = yPoint - 42;
  if (stackedY >= 6 && stackedWidth <= availableWidth) {
    const x = positions(stackedWidth).find((x) => clear(x, stackedY, stackedWidth, 32));
    if (x !== undefined) return { mode: "stacked" as const, x, y: stackedY, width: stackedWidth, height: 32, colonX, fontSize: 12, text: "" };
  }
  const text = `${axisLabel},P:${input},${probability}`;
  const naturalWidth = text.length * glyph;
  const labelWidth = Math.min(naturalWidth, availableWidth);
  const fontSize = 12 * Math.min(1, availableWidth / Math.max(1, naturalWidth));
  const ys = [clamp(yPoint - 26, 6, Math.max(6, axisY - 20)), clamp(yPoint + 12, 6, Math.max(6, axisY - 20))];
  const candidates = ys.flatMap((y) => positions(labelWidth).map((x) => ({ x, y })));
  const position = candidates.find(({ x, y }) => clear(x, y, labelWidth, 16)) ?? candidates[0];
  return { mode: "compact" as const, ...position, width: labelWidth, height: 16, colonX: 0, fontSize, text };
}

function rectsOverlap(
  left: { left: number; right: number; top: number; bottom: number },
  right: { left: number; right: number; top: number; bottom: number },
): boolean {
  return left.left < right.right
    && left.right > right.left
    && left.top < right.bottom
    && left.bottom > right.top;
}

function uniqueSortedNumbers(values: number[]): number[] {
  return Array.from(new Set(values.filter(Number.isFinite))).sort((a, b) => a - b);
}

function buildSvgPath(
  points: Array<{ x: number; y: number }>,
  xToPx: (x: number) => number,
  yToPx: (y: number) => number,
): string {
  const commands: string[] = [];
  for (const point of points) {
    const px = xToPx(point.x);
    const py = yToPx(point.y);
    if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
    commands.push(`${commands.length === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return commands.join(" ");
}

function formatRatioTick(value: number): string {
  if (!Number.isFinite(value)) return "-";
  const pct = Math.round((value / 1024) * 100);
  return `${formatComputedNumber(value)}(${pct}%)`;
}

function formatRatioPercent(value: number): string {
  if (!Number.isFinite(value)) return "-";
  return `${Math.round((value / 1024) * 100)}%`;
}

function formatMidReadout(value: number, mode: "value" | "percent"): string {
  if (!Number.isFinite(value)) return "-";
  if (mode === "percent") return `${Math.round((value / 1024) * 100)}%`;
  return formatComputedNumber(value);
}

const canvasStyle: CSSProperties = {
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground1)",
};

const innerCanvasStyle: CSSProperties = {
  minWidth: 0,
  background: "transparent",
  border: "none",
  borderRadius: 0,
  padding: 0,
};

const thresholdCardStyle: CSSProperties = {
  position: "relative",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "12px 12px 0 0",
  margin: "0 0 12px",
  padding: 0,
  background: "var(--colorNeutralBackground1)",
  overflow: "hidden",
  boxShadow: "0 10px 26px rgba(0, 0, 0, 0.10)",
};

const hsMetricCardStyle: CSSProperties = {
  ...thresholdCardStyle,
  borderRadius: 12,
};

function metricCardDragWrapStyle(draggable: boolean, dragging: boolean): CSSProperties {
  return {
    opacity: dragging ? 0.58 : 1,
    cursor: draggable ? "grab" : "default",
    touchAction: draggable ? "none" : "auto",
    userSelect: draggable ? "none" : "auto",
    transition: "opacity 120ms ease, transform 160ms ease, filter 160ms ease",
  };
}

const thresholdHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  minHeight: 42,
  padding: "0 12px",
  background: "var(--colorNeutralBackground2)",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
};

const thresholdTitleStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 700,
  lineHeight: "18px",
};

const thresholdFormulaStyle: CSSProperties = {
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 12,
  padding: "9px 12px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
};

// Face table semantics: green axes/labels, neutral values, purple current hits.
const nsCardPalette = {
  sectionHeader: "var(--colorNeutralBackground2)",
  nestedHeader: "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))",
  labelBackground: "var(--hs-weight-bv-bg)",
  labelForeground: "var(--hs-weight-cell-fg)",
  valueBackground: "var(--colorNeutralBackground1)",
  valueForeground: "var(--colorNeutralForeground1)",
  activeBackground: "color-mix(in srgb, var(--colorBrandBackground2) 24%, var(--colorNeutralBackground1))",
  accentForeground: "color-mix(in srgb, var(--colorBrandForeground2) 70%, var(--colorNeutralForeground1))",
  gridBorder: "1px solid var(--colorNeutralStroke2)",
  frameBorder: "1px solid var(--colorNeutralStroke1)",
};

const nsSectionHeaderStyle: CSSProperties = {
  ...thresholdHeaderStyle,
  background: nsCardPalette.sectionHeader,
};

const nsNestedResultStyle: CSSProperties = {
  color: nsCardPalette.accentForeground,
  fontVariantNumeric: "tabular-nums",
};

const hsTargetFormulaRowStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  position: "relative",
  alignItems: "center",
  flexWrap: "nowrap",
  cursor: "context-menu",
};

const hsTargetFormulaTextStyle: CSSProperties = {
  flex: "1 1 auto",
  minWidth: 0,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "clip",
};

const hsTargetFormulaMeasureStyle: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  height: 0,
  overflow: "hidden",
  visibility: "hidden",
  pointerEvents: "none",
  whiteSpace: "nowrap",
};

const thresholdDualControlStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
  gap: 12,
  minWidth: 0,
  padding: 0,
};

const mtwvControlWrapStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 12,
  minWidth: 0,
  padding: 12,
};

const mtwvOverviewStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(300px, 1.15fr) minmax(260px, 0.85fr)",
  gap: 10,
  minWidth: 0,
  padding: 10,
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
};

const mtwvFormulaPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  minWidth: 0,
  padding: 12,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: "8px 8px 0 0",
  background: "var(--colorNeutralBackground2)",
};

const mtwvFormulaTitleStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 800,
};

const mtwvFormulaTextStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 6,
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
  lineHeight: "18px",
};

const mtwvFormulaAccentStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontWeight: 900,
};

const touchTabGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 12,
  minWidth: 0,
};

const touchFormulaStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  alignItems: "center",
  fontSize: 13,
  fontWeight: 850,
};

const touchTargetBodyStyle: CSSProperties = {
  display: "flex",
  alignItems: "stretch",
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const touchChartWrapStyle: CSSProperties = {
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "1 1 auto",
  minWidth: 0,
  minHeight: 312,
  padding: "2px 6px 6px",
  background: "var(--colorNeutralBackground1)",
};

const touchChartSvgStyle: CSSProperties = {
  display: "block",
  width: "100%",
  height: "100%",
  minHeight: 304,
  background: "var(--colorNeutralBackground1)",
  boxSizing: "border-box",
};

const touchAxisStyle: CSSProperties = {
  stroke: "rgb(125, 73, 0)",
  strokeWidth: 4,
  fill: "none",
};

const touchAxisArrowStyle: CSSProperties = {
  fill: "rgb(125, 73, 0)",
};

const touchChartAxisLabelStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 17,
  fontWeight: 900,
};

const touchChartSmallLabelStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground2)",
  fontSize: 13,
  fontWeight: 800,
};

const touchChartAxisTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground2)",
  fontSize: 13,
  fontWeight: 800,
};

const touchChartGuideStyle: CSSProperties = {
  stroke: "#ef1d1d",
  strokeWidth: 3,
  strokeDasharray: "6 4",
};

const touchChartCurrentGuideStyle: CSSProperties = {
  stroke: "rgba(126, 71, 196, 0.78)",
  strokeWidth: 1.6,
  strokeDasharray: "4 4",
};

const touchChartCurrentLabelStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 4,
  paintOrder: "stroke",
  fontSize: 14,
  fontWeight: 900,
};

const touchChartCurrentAxisTextStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 3,
  paintOrder: "stroke",
  fontSize: 13,
  fontWeight: 850,
};

const touchMeterTargetLineStyle: CSSProperties = {
  fill: "none",
  stroke: "#16aee3",
  strokeWidth: 5,
  strokeLinecap: "butt",
  strokeLinejoin: "round",
};

const touchMeterParamGridStyle: CSSProperties = {
  position: "absolute",
  top: 8,
  right: 10,
  zIndex: 2,
  display: "grid",
  gridTemplateColumns: "40px 48px",
  overflow: "hidden",
  border: "1px solid color-mix(in srgb, var(--colorBrandForeground1) 36%, var(--colorNeutralStroke2))",
  borderRadius: 6,
  background: "color-mix(in srgb, var(--colorNeutralBackground1) 92%, var(--colorBrandBackground2))",
  boxShadow: "0 1px 4px rgba(0, 0, 0, 0.10)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 10,
  fontWeight: 820,
};

const touchMeterParamLabelCellStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 20,
  padding: "2px 5px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  color: "var(--colorNeutralForeground2)",
  background: "color-mix(in srgb, var(--colorNeutralForeground1) 4%, var(--colorNeutralBackground1))",
};

function touchMeterParamInputStyle(jumpable: boolean, focused: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 20,
    minWidth: 0,
    width: 48,
    padding: "2px 5px",
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : "none",
    outlineOffset: -2,
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderTop: "none",
    borderLeft: "none",
    color: jumpable ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground1)",
    background: focused
      ? "color-mix(in srgb, var(--colorBrandBackground2) 30%, var(--colorNeutralBackground1))"
      : "var(--colorNeutralBackground1)",
    boxShadow: focused
      ? "inset 0 0 0 1px var(--colorBrandForeground1)"
      : "none",
    cursor: "text",
    font: "inherit",
    fontFamily: "var(--luxe-font-monospace)",
    fontWeight: 850,
    textAlign: "center",
    boxSizing: "border-box",
    transition: "outline-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease",
  };
}

const touchCalcTableWrapStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 10,
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const touchCalcRowStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  minWidth: 0,
  padding: "10px 12px",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 78%, transparent)",
  borderRadius: "8px 8px 0 0",
  background: "color-mix(in srgb, var(--colorNeutralForeground1) 3%, var(--colorNeutralBackground1))",
};

const touchCalcHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  minWidth: 0,
};

const touchCalcLabelStyle: CSSProperties = {
  flex: "0 0 auto",
  maxWidth: "34%",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 900,
};

const touchCalcHeaderDetailStyle: CSSProperties = {
  flex: "1 1 auto",
  minWidth: 0,
  overflowX: "auto",
  overflowY: "hidden",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground3)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 10,
  lineHeight: "15px",
  textAlign: "right",
};

const touchCalcFormulaTextStyle: CSSProperties = {
  minWidth: 0,
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  lineHeight: "18px",
  fontWeight: 650,
};

const touchCalcValueStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 16,
  fontWeight: 950,
};

const touchStableBodyStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(320px, 1fr) minmax(360px, 0.95fr)",
  gap: 12,
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
  fontFamily: "var(--luxe-font-interface)",
};

const touchStableExplainStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  minWidth: 0,
  padding: 14,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: "10px 10px 0 0",
  background: "color-mix(in srgb, #fff7e6 58%, var(--colorNeutralBackground1))",
};

const touchStableLeadStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontSize: 15,
  lineHeight: "22px",
  fontWeight: 850,
};

const touchStableBulletStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "78px minmax(0, 1fr)",
  gap: 8,
  color: "var(--colorNeutralForeground2)",
  fontSize: 13,
  lineHeight: "20px",
};

const touchStableFormulaBoxStyle: CSSProperties = {
  marginTop: 2,
  padding: "10px 12px",
  borderLeft: "4px solid #f59e0b",
  borderRadius: "8px 8px 0 0",
  background: "color-mix(in srgb, #fef3c7 74%, var(--colorNeutralBackground1))",
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 13,
  fontWeight: 850,
  overflowWrap: "anywhere",
};

const touchStableParamPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 12,
  minWidth: 0,
};

const touchStableParamGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 10,
  minWidth: 0,
};

const touchStableParamStyle: CSSProperties = {
  minWidth: 0,
  padding: "10px 12px",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 74%, transparent)",
  borderRadius: "9px 9px 0 0",
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.05)",
};

const touchStableParamLabelStyle: CSSProperties = {
  color: "var(--colorNeutralForeground2)",
  fontSize: 11,
  fontWeight: 800,
};

const touchStableParamValueStyle: CSSProperties = {
  display: "block",
  marginTop: 4,
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 18,
  fontWeight: 950,
};

const touchStableParamHintStyle: CSSProperties = {
  marginTop: 3,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground3)",
  fontSize: 10,
};

const touchStableTableStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(120px, 0.75fr) minmax(0, 1.25fr)",
  minWidth: 0,
  overflow: "hidden",
  border: "1px solid color-mix(in srgb, #f59e0b 42%, var(--colorNeutralStroke2))",
  borderRadius: "10px 10px 0 0",
  background: "var(--colorNeutralBackground1)",
};

const touchStableTableHeadStyle: CSSProperties = {
  padding: "8px 10px",
  background: "#f59e0b",
  color: "white",
  fontSize: 13,
  fontWeight: 900,
};

const touchStableTableCellStyle: CSSProperties = {
  padding: "8px 10px",
  borderTop: "1px solid color-mix(in srgb, #f59e0b 22%, var(--colorNeutralStroke2))",
  background: "color-mix(in srgb, #fed7aa 38%, var(--colorNeutralBackground1))",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  lineHeight: "18px",
  fontWeight: 750,
};

const mtwvFlowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
  minWidth: 0,
};

function mtwvFlowBoxStyle(kind: "block" | "weight" | "sum"): CSSProperties {
  const tone = kind === "block"
    ? "var(--colorPaletteBlueBackground2)"
    : kind === "weight"
      ? "color-mix(in srgb, #f59e0b 24%, var(--colorNeutralBackground1))"
      : "var(--colorNeutralBackground1)";
  return {
    minWidth: 82,
    padding: "8px 10px",
    border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 76%, transparent)",
    borderRadius: "8px 8px 0 0",
    background: tone,
    color: "var(--colorNeutralForeground1)",
    textAlign: "center",
    fontSize: 12,
    fontWeight: 800,
  };
}

const mtwvFlowOperatorStyle: CSSProperties = {
  color: "var(--colorNeutralForeground3)",
  fontSize: 18,
  fontWeight: 900,
  lineHeight: 1,
};

const mtwvStatsGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 8,
  minWidth: 0,
};

function mtwvStatStyle(strong: boolean): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    minWidth: 0,
    minHeight: 58,
    padding: "8px 10px",
    border: strong
      ? "1px solid color-mix(in srgb, var(--colorBrandForeground1) 45%, var(--colorNeutralStroke2))"
      : "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderRadius: "8px 8px 0 0",
    background: strong
      ? "color-mix(in srgb, var(--colorBrandBackground2) 34%, var(--colorNeutralBackground1))"
      : "var(--colorNeutralBackground2)",
  };
}

const mtwvStatLabelStyle: CSSProperties = {
  color: "var(--colorNeutralForeground3)",
  fontSize: 11,
  fontWeight: 700,
};

function mtwvStatValueStyle(strong: boolean): CSSProperties {
  return {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: strong ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: strong ? 17 : 13,
    fontWeight: 900,
  };
}

const mainTargetBlankStyle: CSSProperties = {
  minHeight: 96,
  borderTop: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
};

const hsTargetBodyStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 12,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const hsTargetTermGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(190px, 1fr))",
  gap: 10,
  minWidth: 0,
};

function hsTargetTermDragWrapStyle(dragging: boolean): CSSProperties {
  return {
    minWidth: 0,
    opacity: dragging ? 0.62 : 1,
    cursor: dragging ? "grabbing" : "grab",
    touchAction: "none",
    userSelect: "none",
    transition: "opacity 120ms ease, transform 120ms ease",
  };
}

function hsTargetTermCardStyle(hasMissing: boolean, active: boolean): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    minWidth: 0,
    padding: 12,
    border: `1px solid ${hasMissing ? "var(--colorPaletteRedBorder2)" : active ? "var(--colorBrandStroke1)" : "var(--colorNeutralStroke2)"}`,
    borderRadius: 8,
    background: hasMissing
      ? "color-mix(in srgb, var(--colorPaletteRedBackground2) 42%, var(--colorNeutralBackground1))"
      : active
        ? "color-mix(in srgb, var(--colorBrandBackground2) 22%, var(--colorNeutralBackground1))"
        : "color-mix(in srgb, var(--colorNeutralForeground1) 9%, var(--colorNeutralBackground2))",
    boxShadow: active
      ? "0 1px 2px color-mix(in srgb, var(--colorBrandForeground1) 14%, transparent)"
      : "inset 0 0 0 1px color-mix(in srgb, var(--colorNeutralForeground1) 5%, transparent)",
    transition: "border-color 120ms ease, box-shadow 120ms ease, transform 120ms ease",
  };
}

function nsTargetTermCardStyle(hasMissing: boolean, active: boolean): CSSProperties {
  const style = hsTargetTermCardStyle(hasMissing, active);
  return hasMissing || active ? style : { ...style, background: nsCardPalette.sectionHeader };
}

const hsTargetTermHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minWidth: 0,
};

const hsTargetTermTitleStyle: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 800,
};

const hsTargetTermTitleValueStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontWeight: 900,
};

function hsTargetStatusBadgeStyle(hasMissing: boolean, active: boolean): CSSProperties {
  return {
    flex: "0 0 auto",
    maxWidth: "62%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    padding: "2px 7px",
    border: `1px solid ${hasMissing ? "var(--colorPaletteRedBorder2)" : active ? "var(--colorBrandStroke1)" : "var(--colorNeutralStroke2)"}`,
    borderRadius: 999,
    background: hasMissing
      ? "var(--colorPaletteRedBackground2)"
      : active
        ? "var(--colorBrandBackground2)"
        : "var(--colorNeutralBackground1)",
    color: hasMissing
      ? "var(--colorPaletteRedForeground1)"
      : active
        ? "var(--colorBrandForeground1)"
        : "var(--colorNeutralForeground2)",
    fontSize: 10,
    fontWeight: 900,
  };
}

const hsTargetTermEquationStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) max-content",
  alignItems: "baseline",
  gap: 10,
  minWidth: 0,
};

const hsTargetTermFormulaStyle: CSSProperties = {
  color: "var(--colorNeutralForeground3)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const hsTargetTermValueStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 18,
  fontWeight: 900,
};

const hsTargetMetricRowsStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 6,
  minWidth: 0,
};

const nsTargetMetricRowsStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 6,
  minWidth: 0,
};

function nsLowBndRangeStyle(clamped: boolean): CSSProperties {
  return {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: clamped ? "var(--colorPaletteRedForeground1)" : "var(--colorNeutralForeground3)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 11,
    fontWeight: 800,
  };
}

const nsTargetDerivedThdStyle: CSSProperties = {
  minWidth: 0,
  minHeight: 14,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground3)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  fontWeight: 800,
};

function hsTargetMetricRowStyle(kind: "cwv" | "thd" | "y" | "wet", missing: boolean, active: boolean): CSSProperties {
  const background = missing
    ? "color-mix(in srgb, var(--colorPaletteRedBackground2) 70%, var(--colorNeutralBackground1))"
    : kind === "cwv"
      ? `color-mix(in srgb, var(--colorBrandBackground2) ${active ? 72 : 54}%, var(--colorNeutralBackground1))`
    : kind === "thd"
      ? `color-mix(in srgb, var(--colorPaletteBlueBackground2) ${active ? 72 : 54}%, var(--colorNeutralBackground1))`
      : kind === "y"
        ? `color-mix(in srgb, var(--normal-sheet-palegreen-bg) ${active ? 72 : 54}%, var(--colorNeutralBackground1))`
        : `color-mix(in srgb, var(--normal-sheet-yellow-bg) ${active ? 72 : 54}%, var(--colorNeutralBackground1))`;
  const border = missing
    ? "var(--colorPaletteRedBorder2)"
    : kind === "cwv"
      ? "color-mix(in srgb, var(--colorBrandForeground1) 42%, var(--colorNeutralStroke2))"
    : kind === "thd"
      ? "color-mix(in srgb, var(--colorPaletteBlueForeground2) 42%, var(--colorNeutralStroke2))"
      : kind === "y"
        ? "color-mix(in srgb, var(--normal-sheet-palegreen-fg) 42%, var(--colorNeutralStroke2))"
        : "color-mix(in srgb, var(--normal-sheet-yellow-fg) 48%, var(--colorNeutralStroke2))";
  const valueColor = missing
    ? "var(--colorPaletteRedForeground1)"
    : kind === "cwv"
      ? "var(--colorBrandForeground1)"
    : kind === "thd"
      ? "var(--colorPaletteBlueForeground2)"
      : kind === "y"
        ? "var(--normal-sheet-palegreen-fg)"
        : "var(--normal-sheet-yellow-fg)";
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    minWidth: 0,
    padding: "6px 8px",
    border: `1px solid ${border}`,
    borderRadius: 6,
    background,
    boxShadow: "0 1px 0 color-mix(in srgb, var(--colorNeutralForeground1) 6%, transparent), inset 0 1px 0 color-mix(in srgb, var(--colorNeutralForeground1) 10%, transparent)",
    color: valueColor,
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 11,
    fontWeight: 800,
  };
}

function hsTargetContributionStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
    paddingTop: 2,
    color: active ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForeground3)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 12,
    fontWeight: 900,
  };
}

const nsNorTSummaryStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
};

const nsAreaFormulaStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  flexDirection: "column",
  alignItems: "stretch",
  gap: 8,
};

const nsAreaFormulaHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 10,
  minWidth: 0,
};

const nsNorTOeReadoutStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "flex-end",
  flexWrap: "wrap",
  gap: 4,
  minWidth: 0,
  marginLeft: "auto",
  color: "var(--colorNeutralForeground2)",
  fontSize: 13,
};

const nsNorTPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  minWidth: 0,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: "8px 8px 0 0",
  background: "var(--colorNeutralBackground2)",
  overflow: "hidden",
};

const nsNorTPanelHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 38,
  padding: "8px 10px",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  background: "var(--colorNeutralBackground2)",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 850,
};

const nsNestedPanelHeaderStyle: CSSProperties = {
  ...nsNorTPanelHeaderStyle,
  background: nsCardPalette.nestedHeader,
};

const nsProbabilityPanelHeaderStyle: CSSProperties = {
  ...nsNestedPanelHeaderStyle,
  borderRadius: "6px 6px 0 0",
};

const nsNorTTableWrapStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  overflow: "hidden",
  padding: 10,
  flex: "1 1 auto",
  background: "var(--colorNeutralBackground1)",
};

const nsNorTCurveTableBorder = nsCardPalette.gridBorder;
const nsNorTParamTableBorder = nsCardPalette.gridBorder;
const nsNorTGroupedTableBorder = nsCardPalette.gridBorder;

const nsNorTParamTablesStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1.3fr)",
  gridTemplateRows: "repeat(4, minmax(28px, auto))",
  alignItems: "stretch",
  gap: 0,
  marginTop: 10,
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  alignSelf: "center",
  border: nsCardPalette.frameBorder,
  borderRadius: 6,
  background: "var(--colorNeutralBackground1)",
  overflow: "hidden",
};

const nsBtParamSideTableStyle: CSSProperties = {
  display: "grid",
  gridRow: "1 / -1",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gridTemplateRows: "subgrid",
  minWidth: 0,
};

const nsSkyBvTableStyle: CSSProperties = {
  display: "grid",
  gridColumn: "1 / -1",
  gridRow: "3 / 5",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gridTemplateRows: "subgrid",
  minWidth: 0,
};

const nsNorTParamStackStyle: CSSProperties = {
  display: "grid",
  gridRow: "1 / -1",
  gridTemplateRows: "subgrid",
  gap: 0,
  minWidth: 0,
  borderRight: nsNorTGroupedTableBorder,
};

function nsNorTParamTableStyle(minWidth: number): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(76px, 1fr) minmax(58px, 0.56fr)",
    gridAutoRows: "26px",
    width: "100%",
    minWidth,
    height: 52,
    boxSizing: "border-box",
    overflow: "hidden",
    border: nsCardPalette.frameBorder,
    background: "var(--colorNeutralBackground1)",
    boxShadow: "0 1px 0 color-mix(in srgb, var(--colorNeutralForeground1) 8%, transparent)",
  };
}

const nsNorTEvdDefineTableStyle: CSSProperties = {
  display: "grid",
  gridRow: "1 / -1",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gridTemplateRows: "subgrid",
  width: "100%",
  minWidth: 0,
  justifySelf: "stretch",
  boxSizing: "border-box",
  overflow: "hidden",
  borderRight: nsNorTGroupedTableBorder,
  background: "var(--colorNeutralBackground1)",
};

const nsFlatProbabilityTableStyle: CSSProperties = {
  ...nsNorTEvdDefineTableStyle,
  gridTemplateColumns: "minmax(0, 1.1fr) repeat(2, minmax(0, 1fr))",
  borderRight: "none",
};

const nsNorTEvdDefineHeaderCellStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  boxSizing: "border-box",
  padding: "4px 3px",
  borderRight: nsNorTGroupedTableBorder,
  borderBottom: nsNorTGroupedTableBorder,
  background: nsCardPalette.labelBackground,
  color: nsCardPalette.labelForeground,
  fontSize: 11,
  lineHeight: "14px",
  fontWeight: 500,
  overflowWrap: "anywhere",
};

const nsNorTEvdDefineNoteStyle: CSSProperties = {
  gridColumn: "1 / -1",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  boxSizing: "border-box",
  padding: "0 4px",
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 600,
};

const nsNorTParamTitleStyle: CSSProperties = {
  gridColumn: "1 / -1",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 8px",
  borderBottom: nsNorTParamTableBorder,
  background: nsCardPalette.nestedHeader,
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 500,
};

const nsNorTGroupedTitleStyle: CSSProperties = {
  ...nsNorTParamTitleStyle,
  boxSizing: "border-box",
  padding: "4px 6px",
  borderBottom: nsNorTGroupedTableBorder,
  background: nsCardPalette.nestedHeader,
  lineHeight: "16px",
  textAlign: "center",
  overflowWrap: "anywhere",
};

const nsProbabilityInterpolationTitleStyle: CSSProperties = {
  ...nsNorTGroupedTitleStyle,
  borderRadius: "6px 6px 0 0",
};

function nsNorTGroupedValueCellFrameStyle(focused: boolean, lastColumn: boolean, lastRow = false, active = false, axisHeader = false): CSSProperties {
  return {
    ...nsNorTParamValueCellFrameStyle(focused, active, axisHeader),
    borderRight: lastColumn ? "none" : nsNorTGroupedTableBorder,
    borderBottom: lastRow ? "none" : nsNorTGroupedTableBorder,
  };
}

function nsPlainParameterCellStyle(style: CSSProperties): CSSProperties {
  return { ...style, background: "transparent", color: "inherit" };
}

const nsNorTParamLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 8px",
  borderRight: nsNorTParamTableBorder,
  borderBottom: nsNorTParamTableBorder,
  background: nsCardPalette.labelBackground,
  color: nsCardPalette.labelForeground,
  fontSize: 12,
  fontWeight: 500,
};

function nsNorTParamValueCellFrameStyle(focused: boolean, active = false, axisHeader = false): CSSProperties {
  return {
    position: "relative",
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    padding: 0,
    borderBottom: nsNorTParamTableBorder,
    background: axisHeader ? nsCardPalette.labelBackground : active ? nsCardPalette.activeBackground : nsCardPalette.valueBackground,
    outline: focused ? `2px solid ${nsCardPalette.accentForeground}` : "none",
    outlineOffset: -2,
    boxShadow: "none",
    color: active || focused ? nsCardPalette.accentForeground : axisHeader ? nsCardPalette.labelForeground : nsCardPalette.valueForeground,
    fontWeight: active ? 700 : 500,
  };
}

function nsNorTParamValueCellInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    height: "100%",
    minWidth: 0,
    padding: "0 6px",
    border: "none",
    outline: "none",
    background: "transparent",
    color: "inherit",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 12,
    fontWeight: "inherit",
    textAlign: "center",
    cursor: editable ? "text" : "default",
    boxSizing: "border-box",
  };
}

function nsNorTCurveGridStyle(columnCount: number): CSSProperties {
  const count = Math.max(1, columnCount);
  return {
    display: "grid",
    gridTemplateColumns: `minmax(42px, 0.58fr) repeat(${count}, minmax(0, 1fr))`,
    gridAutoRows: "22px",
    width: "100%",
    minWidth: 0,
    alignSelf: "center",
    boxSizing: "border-box",
    overflow: "hidden",
    border: nsCardPalette.frameBorder,
    borderRadius: "6px 6px 0 0",
    background: "var(--colorNeutralBackground1)",
    boxShadow: "0 1px 0 color-mix(in srgb, var(--colorNeutralForeground1) 8%, transparent)",
  };
}

function nsNorTCurveTitleCellStyle(columnCount: number): CSSProperties {
  return {
    gridColumn: `1 / span ${Math.max(1, columnCount) + 1}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    padding: "0 8px",
    borderBottom: nsNorTCurveTableBorder,
    background: nsCardPalette.nestedHeader,
    color: "var(--colorNeutralForeground1)",
    fontSize: 12,
    fontWeight: 600,
  };
}

function nsNorTRowHeaderStyle(_strong: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    padding: "0 4px",
    borderRight: nsNorTCurveTableBorder,
    borderBottom: nsNorTCurveTableBorder,
    background: nsCardPalette.labelBackground,
    color: nsCardPalette.labelForeground,
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 11,
    fontWeight: 650,
  };
}

function NsNorTParamTable({
  title,
  transparentTitle = false,
  compact = false,
  lastRow = false,
  roundedTop = false,
  roundedBottom = false,
  label,
  value,
  editable,
  valueAriaLabel,
  minWidth,
  onPreview,
  onCommit,
  onSourceJump,
}: {
  title: string;
  transparentTitle?: boolean;
  compact?: boolean;
  lastRow?: boolean;
  roundedTop?: boolean;
  roundedBottom?: boolean;
  label: string;
  value: string;
  editable: boolean;
  valueAriaLabel: string;
  minWidth: number;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onSourceJump?: (value: string) => void;
}) {
  return (
    <div style={{ ...nsNorTParamTableStyle(minWidth),
      borderRadius: `${roundedTop ? 6 : 0}px ${roundedTop ? 6 : 0}px ${roundedBottom ? 6 : 0}px ${roundedBottom ? 6 : 0}px`, ...(compact ? {
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 0.65fr)", gridRow: "span 2", gridTemplateRows: "subgrid",
      height: "auto", border: "none", boxShadow: "none",
    } : {}) }}>
      <div style={{ ...(compact ? nsNorTGroupedTitleStyle : nsNorTParamTitleStyle),
        ...(transparentTitle ? { background: "transparent" } : {}),
        ...(roundedTop ? { borderRadius: "5px 5px 0 0" } : {}) }}>{title}</div>
      <div style={{ ...nsNorTParamLabelStyle, ...(compact ? { fontSize: 11, padding: "4px 3px", lineHeight: "14px",
        borderRight: nsNorTGroupedTableBorder, borderBottom: lastRow ? "none" : nsNorTGroupedTableBorder } : {}),
        ...(roundedBottom ? { borderBottomLeftRadius: 5 } : {}) }}>{label}</div>
      <EditableNumberTableCell
        value={value}
        editable={editable}
        ariaLabel={valueAriaLabel}
        frameStyle={({ focused }) => ({ ...(compact ? nsNorTGroupedValueCellFrameStyle(focused, true, lastRow) : nsNorTParamValueCellFrameStyle(focused)),
          ...(roundedBottom ? { borderBottomRightRadius: 5 } : {}) })}
        inputStyle={({ editable: cellEditable }) => nsNorTParamValueCellInputStyle(cellEditable)}
        onPreview={onPreview}
        onCommit={onCommit}
        onSourceJump={onSourceJump}
        commitBeforeSourceJump={Boolean(onSourceJump)}
        commitPreviewedValue={Boolean(onSourceJump)}
      />
    </div>
  );
}

interface NsProbabilityTableEditProps {
  editable?: boolean;
  onCellPreview?: (fieldId: NsProbabilityCurveFieldId, value: string) => void;
  onCellCommit?: (fieldId: NsProbabilityCurveFieldId, value: string) => boolean | void;
}

function nsProbabilityTableActiveIndexes(curve: NsProbabilityCurve | null, currentValue: number): Set<number> {
  return curve && isFiniteNsProbabilityCurve(curve)
    ? locateLinearInterpolationIndexes(currentValue, [curve.x0, curve.x1])
    : new Set<number>();
}

function NsProbabilityTableValueCell({ fieldId, field, value, ariaLabel, sourceLabel, sourceFields, onSourceJump,
  editable = false, onCellPreview, onCellCommit, lastRow = false, grouped = false, lastColumn = false, active = false, axisHeader = false, plainBackground = false, plainValue = false,
}: NsProbabilityTableEditProps & {
  fieldId: NsProbabilityCurveFieldId;
  field: FieldEntry | null | undefined;
  value: number;
  ariaLabel: string;
  sourceLabel: string;
  sourceFields: FieldEntry[];
  onSourceJump?: Props["onSourceJump"];
  lastRow?: boolean;
  grouped?: boolean;
  lastColumn?: boolean;
  active?: boolean;
  axisHeader?: boolean;
  plainBackground?: boolean;
  plainValue?: boolean;
}) {
  return <EditableNumberTableCell
    ariaLabel={ariaLabel}
    value={field?.value ?? formatInputNumber(value)}
    editable={editable && Boolean(field)}
    active={active}
    frameStyle={({ focused }) => ({ ...(grouped ? nsNorTGroupedValueCellFrameStyle(focused, lastColumn, lastRow, active, axisHeader) : { ...nsNorTParamValueCellFrameStyle(focused, active, axisHeader), borderRight: nsNorTParamTableBorder,
      borderBottom: lastRow ? "none" : nsNorTParamTableBorder }), ...(plainBackground || plainValue ? { background: "transparent" } : {}),
      ...(plainValue ? { color: "inherit" } : {}) })}
    inputStyle={({ editable }) => nsNorTParamValueCellInputStyle(editable)}
    onPreview={(value) => onCellPreview?.(fieldId, value)}
    onCommit={(value) => onCellCommit?.(fieldId, value)}
    onSourceJump={field && field.line > 0 && onSourceJump ? (value) => onSourceJump(sourceLabel,
      { paths: [field.path], jump_to: "first", highlight: "ranges" }, sourceJumpDetails(sourceFields, field, value)) : undefined}
    commitBeforeSourceJump
    commitPreviewedValue
  />;
}

function NsSkyBvTable({ curve, currentValue = NaN, sourceFields = [], onSourceJump, ...editing }: NsProbabilityTableEditProps & {
  curve: NsProbabilityCurve | null;
  currentValue?: number;
  sourceFields?: FieldEntry[];
  onSourceJump?: Props["onSourceJump"];
}) {
  const activeIndexes = nsProbabilityTableActiveIndexes(curve, currentValue);
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: "bv", fields: ["x0", "x1"] },
    { label: "prob", fields: ["y0", "y1"] },
  ];
  return (
    <div role="rowgroup" style={nsSkyBvTableStyle}>
      {rows.map((row, rowIndex) => (
        <div key={row.label} role="row" style={{ display: "contents" }}>
          <div role="rowheader" style={{ ...nsNorTEvdDefineHeaderCellStyle, borderBottom: rowIndex === 0 ? nsNorTGroupedTableBorder : "none" }}>
            {row.label}
          </div>
          {row.fields.map((fieldId, columnIndex) => (
            <div
              key={fieldId}
              role="cell"
              style={{ display: "contents" }}
            >
              <NsProbabilityTableValueCell
                {...editing}
                fieldId={fieldId} field={curve?.fields[fieldId]} value={curve?.[fieldId] ?? NaN}
                ariaLabel={`NS SKY BV Prob.${fieldId}`} sourceLabel={`NS.BT.NS_SKY_BV_Prob.${fieldId}`}
                sourceFields={sourceFields} onSourceJump={onSourceJump} grouped lastColumn={columnIndex === 1} lastRow={rowIndex === 1}
                plainValue
                axisHeader={rowIndex === 0} active={activeIndexes.has(columnIndex)}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function NsFlatProbabilityTable({ curve, currentValue = NaN, sourceFields, onSourceJump, sourceLabel = "NS.NorT", lastGroup = true, ...editing }: NsProbabilityTableEditProps & {
  curve: NsProbabilityCurve;
  currentValue?: number;
  sourceFields: FieldEntry[];
  onSourceJump?: Props["onSourceJump"];
  sourceLabel?: string;
  lastGroup?: boolean;
}) {
  const activeIndexes = nsProbabilityTableActiveIndexes(curve, currentValue);
  const rows: Array<{ label: string; fields: NsProbabilityCurveFieldId[] }> = [
    { label: "EVD", fields: ["x0", "x1"] },
    { label: "Prob", fields: ["y0", "y1"] },
  ];
  return (
    <div role="table" aria-label="NS flat Prob" style={{ ...nsFlatProbabilityTableStyle, borderRight: lastGroup ? "none" : nsNorTGroupedTableBorder }}>
      <div style={nsNorTGroupedTitleStyle}>NS flat Prob</div>
      <div role="row" style={{ display: "contents" }}>
        {["Interval", "EVD_L", "EVD_H"].map((label, index) => (
          <div key={label} role="columnheader" style={{ ...nsNorTEvdDefineHeaderCellStyle,
            borderRight: index === 2 ? "none" : nsNorTGroupedTableBorder }}>{label}</div>
        ))}
      </div>
      {rows.map((row, rowIndex) => (
        <div key={row.label} role="row" style={{ display: "contents" }}>
          <div role="rowheader" style={{ ...nsNorTEvdDefineHeaderCellStyle, borderBottom: rowIndex === 1 ? "none" : nsNorTGroupedTableBorder }}>{row.label}</div>
          {row.fields.map((fieldId, columnIndex) => (
            <div key={fieldId} role="cell" style={{ display: "contents" }}>
              <NsProbabilityTableValueCell
                {...editing}
                fieldId={fieldId} field={curve.fields[fieldId]} value={curve[fieldId]}
                ariaLabel={`NS flat Prob.${fieldId}`} sourceLabel={`${sourceLabel}.NS_Flat_Prob.${fieldId}`}
                sourceFields={sourceFields} onSourceJump={onSourceJump} grouped lastColumn={columnIndex === 1} lastRow={rowIndex === 1}
                plainValue
                axisHeader={rowIndex === 0} active={activeIndexes.has(columnIndex)}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function NsNorTEvdDefineTable({
  intervalDarkestValue,
  intervalBrightestValue,
  intervalDarkestEditable,
  intervalBrightestEditable,
  intervalDarkestAriaLabel,
  intervalBrightestAriaLabel,
  onIntervalDarkestPreview,
  onIntervalDarkestCommit,
  onIntervalBrightestPreview,
  onIntervalBrightestCommit,
  onIntervalDarkestSourceJump,
  onIntervalBrightestSourceJump,
}: {
  intervalDarkestValue: string;
  intervalBrightestValue: string;
  intervalDarkestEditable: boolean;
  intervalBrightestEditable: boolean;
  intervalDarkestAriaLabel: string;
  intervalBrightestAriaLabel: string;
  onIntervalDarkestPreview?: (value: string) => void;
  onIntervalDarkestCommit?: (value: string) => boolean | void;
  onIntervalBrightestPreview?: (value: string) => void;
  onIntervalBrightestCommit?: (value: string) => boolean | void;
  onIntervalDarkestSourceJump?: (value: string) => void;
  onIntervalBrightestSourceJump?: (value: string) => void;
}) {
  return (
    <div style={nsNorTEvdDefineTableStyle}>
      <div style={nsNorTGroupedTitleStyle}>NS EVD define</div>
      <div style={nsNorTEvdDefineHeaderCellStyle}>Interval</div>
      <div style={nsNorTEvdDefineHeaderCellStyle}>Darkest</div>
      <div style={{ ...nsNorTEvdDefineHeaderCellStyle, borderRight: "none" }}>Brightest</div>
      <div style={nsNorTEvdDefineHeaderCellStyle}>Pcnt%</div>
      <EditableNumberTableCell
        value={intervalDarkestValue}
        editable={intervalDarkestEditable}
        ariaLabel={intervalDarkestAriaLabel}
        frameStyle={({ focused }) => nsPlainParameterCellStyle(nsNorTGroupedValueCellFrameStyle(focused, false))}
        inputStyle={({ editable: cellEditable }) => nsNorTParamValueCellInputStyle(cellEditable)}
        onPreview={onIntervalDarkestPreview}
        onCommit={onIntervalDarkestCommit}
        onSourceJump={onIntervalDarkestSourceJump}
        commitBeforeSourceJump={Boolean(onIntervalDarkestSourceJump)}
        commitPreviewedValue={Boolean(onIntervalDarkestSourceJump)}
      />
      <EditableNumberTableCell
        value={intervalBrightestValue}
        editable={intervalBrightestEditable}
        ariaLabel={intervalBrightestAriaLabel}
        frameStyle={({ focused }) => nsPlainParameterCellStyle(nsNorTGroupedValueCellFrameStyle(focused, true))}
        inputStyle={({ editable: cellEditable }) => nsNorTParamValueCellInputStyle(cellEditable)}
        onPreview={onIntervalBrightestPreview}
        onCommit={onIntervalBrightestCommit}
        onSourceJump={onIntervalBrightestSourceJump}
        commitBeforeSourceJump={Boolean(onIntervalBrightestSourceJump)}
        commitPreviewedValue={Boolean(onIntervalBrightestSourceJump)}
      />
      <div style={{ ...nsNorTEvdDefineHeaderCellStyle, borderBottom: "none" }}>Tips</div>
      <div style={{ ...nsNorTEvdDefineNoteStyle, gridColumn: "span 2", padding: "4px", lineHeight: "16px", fontWeight: 500,
        background: "transparent", color: "inherit", overflowWrap: "anywhere", textAlign: "center" }}>1000 base,300=30%</div>
    </div>
  );
}

function nsNorTCellFrameStyle(
  editable: boolean,
  active: boolean,
  focused: boolean,
  variant: "axis" | "curve" | "flat" = "flat",
): CSSProperties {
  if (variant === "curve" || variant === "axis") {
    return {
      position: "relative",
      zIndex: focused ? 2 : active ? 1 : "auto",
      display: "flex",
      alignItems: "stretch",
      minWidth: 0,
      padding: 0,
      border: "none",
      borderRight: nsNorTCurveTableBorder,
      borderBottom: nsNorTCurveTableBorder,
      outline: focused ? `2px solid ${nsCardPalette.accentForeground}` : "none",
      outlineOffset: -2,
      background: variant === "axis" ? nsCardPalette.labelBackground : active ? nsCardPalette.activeBackground : nsCardPalette.valueBackground,
      color: active || focused ? nsCardPalette.accentForeground : variant === "axis" ? nsCardPalette.labelForeground : nsCardPalette.valueForeground,
      boxShadow: "none",
      transition: "background-color 120ms ease, outline-color 120ms ease, box-shadow 120ms ease",
    };
  }

  return {
    position: "relative",
    zIndex: focused ? 2 : active ? 1 : "auto",
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    padding: 0,
    border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderBottom: "none",
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : "none",
    outlineOffset: -2,
    background: active
      ? "color-mix(in srgb, var(--colorBrandBackground2) 42%, var(--colorNeutralBackground1))"
      : editable
        ? "var(--colorNeutralBackground1)"
        : "color-mix(in srgb, var(--colorNeutralForeground1) 4%, var(--colorNeutralBackground1))",
    color: active ? "var(--colorBrandForeground1)" : editable ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForegroundDisabled)",
    boxShadow: focused ? "inset 0 0 0 1px var(--colorBrandForeground1)" : "none",
    transition: "background-color 120ms ease, outline-color 120ms ease, box-shadow 120ms ease",
  };
}

function nsNorTCellInputStyle(editable: boolean, active: boolean, variant: "axis" | "curve" | "flat" = "flat"): CSSProperties {
  return {
    width: "100%",
    height: "100%",
    minWidth: 0,
    padding: variant !== "flat" ? "0 2px" : "0 6px",
    border: "none",
    outline: "none",
    background: "transparent",
    color: "inherit",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: variant === "curve" ? 11 : 11,
    fontWeight: active ? 700 : 500,
    textAlign: "center",
    cursor: editable ? "text" : "default",
    boxSizing: "border-box",
  };
}

const nsProbabilityBodyStyle: CSSProperties = {
  containerType: "inline-size",
  containerName: "ns-probability",
  padding: 0,
  background: "var(--colorNeutralBackground1)",
};

const nsProbabilityChartGridStyle: CSSProperties = {
  display: "grid",
  alignItems: "stretch",
  gap: 0,
  minWidth: 0,
};

const nsProbabilityParameterTablesStyle: CSSProperties = {
  display: "grid",
  alignContent: "start",
  gap: 10,
  padding: "10px 10px 30px",
  minWidth: 0,
};

const nsProbabilityInterpolationTableStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 0.9fr) repeat(2, minmax(0, 1fr))",
  gridTemplateRows: "repeat(4, minmax(28px, auto))",
  minWidth: 0,
  border: nsCardPalette.frameBorder,
  borderRadius: 6,
  overflow: "hidden",
};

const FACE_PROBABILITY_CARD_GAP = 6;

const faceProbabilityCurveGridStyle: CSSProperties = {
  display: "grid",
  alignItems: "stretch",
  gap: FACE_PROBABILITY_CARD_GAP,
  padding: 0,
  background: "transparent",
  minWidth: 0,
};

const faceProbabilityCurveCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  minHeight: 280,
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "8px 8px 0 0",
};

const faceProbabilityAxisTablesStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "flex-start",
  minWidth: 0,
  overflow: "hidden",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "8px 8px 0 0",
  background: "var(--colorNeutralBackground1)",
};

const faceProbabilityAxisTablesBodyStyle: CSSProperties = {
  display: "grid",
  flex: "1 1 auto",
  minHeight: 0,
  minWidth: 0,
};

const faceProbabilityAxisTablesHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  height: 38,
  minHeight: 38,
  boxSizing: "border-box",
  padding: "4px 9px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 800,
  whiteSpace: "nowrap",
  overflow: "hidden",
  flex: "0 0 38px",
};

const faceProbabilityChartWrapStyle: CSSProperties = {
  display: "flex",
  flex: "1 1 auto",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  minHeight: 220,
  width: "100%",
  overflow: "hidden",
};

const faceProbabilityPointTextStyle: CSSProperties = {
  fontSize: 16,
  fontWeight: 900,
  strokeWidth: 3,
  paintOrder: "stroke",
};

const faceProbabilityValuesTableStyle: CSSProperties = {
  display: "grid",
  // Size the label column to its longest title; numeric columns share the remainder.
  gridTemplateColumns: "max-content repeat(2, minmax(0, 1fr))",
  alignSelf: "center",
  minWidth: 0,
  width: "100%",
  overflow: "hidden",
  border: "1px solid var(--colorNeutralStroke1)",
  borderRadius: 4,
  boxShadow: "0 0 0 1px color-mix(in srgb, var(--colorNeutralStroke2) 35%, transparent)",
  fontSize: 10,
  fontVariantNumeric: "tabular-nums",
};

const faceProbabilityValuesSectionHeaderStyle: CSSProperties = {
  ...faceProbabilityAxisTablesHeaderStyle,
  gridColumn: "1 / -1",
  height: 28,
  minHeight: 28,
  padding: "3px 7px",
  borderRadius: "3px 3px 0 0",
  justifyContent: "center",
  textAlign: "center",
  fontSize: 10,
};

const faceProbabilityValuesRowLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  minWidth: 0,
  padding: "4px 4px",
  borderRight: "1px solid var(--colorNeutralStroke2)",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--hs-weight-bv-bg)",
  color: "var(--hs-weight-cell-fg)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  fontSize: 9,
  fontWeight: 800,
};

const faceProbabilityValuesReadOnlyStyle: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  minWidth: 0,
  padding: "4px 1px",
  borderRight: "1px solid var(--colorNeutralStroke2)",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground3)",
  color: "var(--colorNeutralForeground1)",
  fontWeight: 800,
  cursor: "default",
  fontSize: 10,
  overflow: "hidden",
  whiteSpace: "nowrap",
};

const faceProbabilityCurveHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  height: 38,
  minHeight: 38,
  padding: "4px 9px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 800,
  whiteSpace: "nowrap",
  overflow: "hidden",
  flex: "0 0 38px",
};

const faceProbabilityCurrentResultStyle: CSSProperties = {
  marginLeft: "auto",
  color: "var(--colorBrandForeground1)",
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};

const faceProbFormulaStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 3,
  padding: "7px 10px",
  borderTop: "1px solid var(--colorNeutralStroke2)",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground2)",
  fontFamily: thresholdFormulaStyle.fontFamily,
  fontSize: thresholdFormulaStyle.fontSize,
  lineHeight: thresholdFormulaStyle.lineHeight,
  overflowWrap: "anywhere",
};

const nsProbabilityChartCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  minWidth: 0,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: "8px 8px 0 0",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
};

const nsProbabilityEmbeddedCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  minWidth: 0,
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
  borderRadius: 0,
  boxShadow: "none",
};

const nsProbabilityChartPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  position: "relative",
  minWidth: 0,
  flex: "1 1 auto",
  maxWidth: 620,
  margin: "0 auto",
};

const nsProbabilityCurveEditorStyle: CSSProperties = {
  position: "absolute",
  top: 4,
  right: 4,
  display: "grid",
  gridTemplateColumns: "56px repeat(2, 54px)",
  gridTemplateRows: "repeat(2, 22px)",
  gap: 0,
  overflow: "hidden",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: 8,
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
  zIndex: 1,
};

const nsProbabilityFitPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  position: "relative",
  flex: "1 1 auto",
  width: "100%",
  minWidth: 0,
  minHeight: 220,
};

const nsProbabilityOverlayEditorStyle: CSSProperties = {
  right: 8,
  width: "min(166px, calc(100% - 16px))",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
};

const nsProbabilityViewportStyle: CSSProperties = {
  position: "relative",
  flex: "1 1 0",
  minHeight: 220,
  minWidth: 0,
};

const nsProbabilityFitSvgStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  display: "block",
  background: "var(--colorNeutralBackground1)",
};

const nsProbabilityCurveEditorLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 4px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
  background: "color-mix(in srgb, var(--colorNeutralForeground1) 3%, var(--colorNeutralBackground1))",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 10,
  fontWeight: 850,
  textTransform: "none",
};

function nsProbabilityCurveEditorCellStyle(editable: boolean, focused: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    padding: 0,
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    borderColor: focused
      ? "var(--colorBrandForeground1)"
      : "color-mix(in srgb, var(--colorNeutralStroke2) 56%, transparent)",
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : "none",
    outlineOffset: -2,
    background: editable
      ? "var(--colorNeutralBackground1)"
      : "color-mix(in srgb, var(--colorNeutralForeground1) 4%, var(--colorNeutralBackground1))",
    boxShadow: focused
      ? "inset 0 0 0 1px var(--colorBrandForeground1)"
      : "none",
    transition: "border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease",
  };
}

function nsProbabilityCurveEditorInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    height: "100%",
    minWidth: 0,
    padding: "0 4px",
    border: "none",
    outline: "none",
    background: "transparent",
    color: editable ? "var(--colorNeutralForeground1)" : "var(--colorNeutralForegroundDisabled)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 10,
    fontWeight: 800,
    textAlign: "center",
    cursor: editable ? "text" : "default",
    boxSizing: "border-box",
  };
}

const nsProbabilityBoundaryLineStyle: CSSProperties = {
  stroke: "rgba(239, 68, 68, 0.78)",
  strokeWidth: 1,
  strokeDasharray: "4 4",
};

const nsProbabilityCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "#17a8e5",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const nsProbabilityEndpointPointStyle: CSSProperties = {
  fill: "#c97911",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 1.4,
};

const nsProbabilityCurrentGuideLineStyle: CSSProperties = {
  stroke: "rgba(126, 71, 196, 0.7)",
  strokeWidth: 1.2,
  strokeDasharray: "4 4",
};

const nsProbabilityCurrentPointStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 1.5,
};

const nsProbabilityCurrentValueTextStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 4,
  paintOrder: "stroke",
  fontSize: 12,
  fontWeight: 850,
};

const nsAreaPlaceholderBodyStyle: CSSProperties = {
  minHeight: 136,
  borderTop: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
};

const nsDtPanelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  minWidth: 0,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: 8,
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
};

const nsDtSummaryTextStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 13,
  fontWeight: 600,
};

const nsDtTableStackStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  flex: "1 0 auto",
  justifyContent: "center",
  gap: 10,
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const nsDtChartPanelStyle: CSSProperties = {
  position: "relative",
  minWidth: 0,
  minHeight: 200,
  flex: "1 1 auto",
  background: "var(--colorNeutralBackground1)",
};

const nsDtChartOuterFrameStyle: CSSProperties = {
  fill: "color-mix(in srgb, var(--colorNeutralBackground1) 94%, var(--colorNeutralForeground1))",
  stroke: "color-mix(in srgb, var(--colorNeutralForeground1) 28%, var(--colorNeutralStroke2))",
  strokeWidth: 1.2,
  filter: "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.18))",
};

const nsDtChartZoneStyle: CSSProperties = {
  stroke: "var(--colorPaletteGreenForeground1)",
  strokeWidth: 1.2,
};

const nsDtAxisLineStyle: CSSProperties = {
  stroke: "color-mix(in srgb, var(--colorNeutralForeground1) 86%, transparent)",
  strokeWidth: 1.4,
  fill: "none",
};

const nsDtAxisArrowStyle: CSSProperties = {
  fill: "color-mix(in srgb, var(--colorNeutralForeground1) 86%, transparent)",
};

const nsDtDistributionCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "color-mix(in srgb, var(--colorNeutralForeground1) 88%, transparent)",
  strokeWidth: 2.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  filter: "drop-shadow(0 1px 1px rgba(0, 0, 0, 0.28))",
};

const nsDtDarkYLineStyle: CSSProperties = {
  stroke: "var(--colorPaletteGreenForeground1)",
  strokeWidth: 2.6,
};

const nsDtDarkBracketCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "color-mix(in srgb, var(--colorNeutralForeground1) 38%, transparent)",
  strokeWidth: 1,
};

const nsDtAxisLabelStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 10,
  fontWeight: 700,
};

const nsDtGreenLabelStyle: CSSProperties = {
  fill: "var(--colorPaletteGreenForeground1)",
  fontSize: 10,
  fontWeight: 750,
};

const hsWeightBodyStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const HS_WEIGHT_LINE_COLOR = "color-mix(in srgb, var(--normal-sheet-line) 56%, var(--colorNeutralStroke2))";
const HS_WEIGHT_SUBTLE_LINE_COLOR = "color-mix(in srgb, var(--normal-sheet-line) 42%, var(--colorNeutralStroke2))";
const HS_WEIGHT_FRAME_BORDER = `1.5px solid ${HS_WEIGHT_LINE_COLOR}`;
const HS_WEIGHT_MAJOR_BORDER = `1px solid ${HS_WEIGHT_LINE_COLOR}`;
const HS_WEIGHT_GRID_BORDER = `1px solid ${HS_WEIGHT_SUBTLE_LINE_COLOR}`;
const HS_WEIGHT_DASHED_GRID_BORDER = `1px dashed ${HS_WEIGHT_SUBTLE_LINE_COLOR}`;
const HS_WEIGHT_MID_BORDER = "1px solid #000";
const HS_WEIGHT_MID_TEXT_COLOR = "var(--hs-weight-cell-fg, var(--normal-sheet-text))";
const HS_WEIGHT_DR_TEXT_COLOR = "var(--hs-weight-dr-fg, rgb(192, 0, 74))";
const HS_WEIGHT_ZERO_TEXT_COLOR = "var(--hs-weight-zero-fg, rgb(183, 166, 183))";
const HS_WEIGHT_BV_BACKGROUND = "var(--hs-weight-bv-bg)";
const HS_WEIGHT_DR_BACKGROUND = "var(--hs-weight-dr-bg)";

const hsWeightTableWrapStyle: CSSProperties = {
  overflow: "hidden",
  padding: 0,
  border: "none",
  borderRadius: 0,
  background: "transparent",
};

const hsWeightPendingStyle: CSSProperties = {
  minHeight: 112,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "var(--colorNeutralForeground3)",
  fontSize: 12,
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "8px 8px 0 0",
  background: "var(--colorNeutralBackground2)",
};

const hsWeightScaleViewportStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  overflow: "hidden",
};

function hsWeightScaleSlotStyle(width: number, height: number): CSSProperties {
  return {
    position: "relative",
    width: width > 0 ? width + 3 : "max-content",
    height: height > 0 ? height + 3 : 1,
    minWidth: 0,
  };
}

function hsWeightScaledSheetStyle(scale: number): CSSProperties {
  return {
    position: "absolute",
    top: 0,
    left: 0,
    transform: `scale(${scale})`,
    transformOrigin: "top left",
  };
}

function hsWeightCellInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    height: "100%",
    border: "none",
    outline: "none",
    padding: "0 2px",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontWeight: "inherit",
    textAlign: "center",
    cursor: editable ? "text" : "default",
  };
}

function editableCellFrameStyle(baseStyle: CSSProperties, focused: boolean): CSSProperties {
  return {
    ...baseStyle,
    position: focused ? "relative" : baseStyle.position,
    zIndex: focused ? 2 : baseStyle.zIndex,
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : baseStyle.outline ?? "none",
    outlineOffset: -2,
    boxShadow: focused
      ? "inset 0 0 0 1px var(--colorBrandForeground1)"
      : baseStyle.boxShadow,
    transition: `${baseStyle.transition ?? ""}, outline-color 120ms ease, box-shadow 120ms ease`,
  };
}

function hsWeightSheetStyle(midCount: number): CSSProperties {
  const count = Math.max(1, midCount);
  return {
    width: "max-content",
    minWidth: HS_WEIGHT_BV_COLUMN_WIDTH + HS_WEIGHT_DR_COLUMN_WIDTH + count * HS_WEIGHT_MID_COLUMN_WIDTH,
    overflow: "hidden",
    border: HS_WEIGHT_FRAME_BORDER,
    borderRadius: 8,
    boxSizing: "border-box",
    background: "var(--colorNeutralBackground1)",
    boxShadow: "0 1px 2px color-mix(in srgb, var(--colorNeutralForeground1) 6%, transparent)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: 10,
    lineHeight: 1.15,
  };
}

function hsWeightHeaderGridStyle(midCount: number): CSSProperties {
  const count = Math.max(1, midCount);
  return {
    display: "grid",
    gridTemplateColumns: `${HS_WEIGHT_BV_COLUMN_WIDTH}px ${HS_WEIGHT_DR_COLUMN_WIDTH}px repeat(${count}, ${HS_WEIGHT_MID_COLUMN_WIDTH}px)`,
    alignItems: "stretch",
  };
}

function hsWeightAxisHeaderStyle(kind: "bv" | "dr"): CSSProperties {
  return {
    display: "flex",
    gridRow: "span 2",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRight: HS_WEIGHT_MAJOR_BORDER,
    borderBottom: HS_WEIGHT_MAJOR_BORDER,
    background: kind === "bv" ? HS_WEIGHT_BV_BACKGROUND : HS_WEIGHT_DR_BACKGROUND,
    color: kind === "bv" ? "var(--normal-sheet-palegreen-fg)" : "var(--colorPaletteRedForeground1)",
    fontWeight: 900,
  };
}

function hsWeightMidGroupHeaderStyle(midCount: number): CSSProperties {
  return {
    display: "flex",
    gridColumn: `span ${Math.max(1, midCount)}`,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 20,
    borderRight: HS_WEIGHT_MAJOR_BORDER,
    borderBottom: HS_WEIGHT_MID_BORDER,
    background: "color-mix(in srgb, var(--colorPaletteBlueBackground2) 46%, var(--colorNeutralBackground1))",
    color: HS_WEIGHT_MID_TEXT_COLOR,
    fontWeight: 900,
  };
}

function hsWeightMidHeaderStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 20,
    margin: `0 ${HS_WEIGHT_MID_COLUMN_GAP}px`,
    border: HS_WEIGHT_MID_BORDER,
    borderBottomWidth: 1,
    background: active
      ? "color-mix(in srgb, var(--colorBrandBackground2) 42%, var(--colorNeutralBackground1))"
      : "color-mix(in srgb, var(--colorPaletteBlueBackground2) 32%, var(--colorNeutralBackground1))",
    color: HS_WEIGHT_MID_TEXT_COLOR,
    fontWeight: 900,
  };
}

function hsWeightBvGroupGridStyle(midCount: number, separated: boolean): CSSProperties {
  const count = Math.max(1, midCount);
  return {
    display: "grid",
    gridTemplateColumns: `${HS_WEIGHT_BV_COLUMN_WIDTH}px ${HS_WEIGHT_DR_COLUMN_WIDTH}px repeat(${count}, ${HS_WEIGHT_MID_COLUMN_WIDTH}px)`,
    alignItems: "stretch",
    marginTop: separated ? 16 : 0,
  };
}

function hsWeightBvHeaderStyle(active: boolean, rowCount: number): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: Math.max(1, rowCount) * 20,
    padding: "0 4px",
    borderRight: HS_WEIGHT_MAJOR_BORDER,
    borderBottom: HS_WEIGHT_MAJOR_BORDER,
    background: HS_WEIGHT_BV_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : "var(--normal-sheet-palegreen-fg)",
    fontWeight: 900,
  };
}

const hsWeightB2dColumnStyle: CSSProperties = {
  display: "grid",
  gridAutoRows: "20px",
  borderRight: HS_WEIGHT_MAJOR_BORDER,
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
};

function hsWeightB2dCellStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 20,
    borderBottom: HS_WEIGHT_GRID_BORDER,
    background: HS_WEIGHT_DR_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : HS_WEIGHT_DR_TEXT_COLOR,
    fontWeight: 900,
  };
}

function hsWeightMiniTableWrapStyle(_active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: `0 ${HS_WEIGHT_MID_COLUMN_GAP}px`,
    borderRight: "none",
    borderBottom: HS_WEIGHT_MAJOR_BORDER,
    outline: "none",
    background: "var(--colorNeutralBackground1)",
  };
}

const hsWeightMiniTableStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(4, 1fr)",
  width: "100%",
  maxWidth: HS_WEIGHT_MINI_TABLE_WIDTH,
  boxSizing: "border-box",
  border: HS_WEIGHT_GRID_BORDER,
  background: "var(--colorNeutralBackground1)",
};

function hsWeightMiniCellStyle(_tone: HsWeightToneId, active: boolean, columnIndex: number): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 19,
    boxSizing: "border-box",
    borderRight: columnIndex < HS_WEIGHT_CHANNELS.length - 1 ? HS_WEIGHT_GRID_BORDER : "none",
    color: active ? "var(--colorBrandForeground1)" : HS_WEIGHT_MID_TEXT_COLOR,
    background: active ? "color-mix(in srgb, var(--colorBrandBackground2) 24%, transparent)" : "transparent",
    fontWeight: active ? 900 : 700,
  };
}

const hsWeightMiniRowDividerStyle: CSSProperties = {
  gridColumn: "1 / -1",
  height: 0,
  borderBottom: HS_WEIGHT_GRID_BORDER,
};

const hsDarkAreaBodyStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  // Let the rounded table frame meet the outer card edge without an inset gap.
  padding: 0,
  boxSizing: "border-box",
  background: "var(--colorNeutralBackground1)",
};

const hsDarkAreaTableWrapStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  flex: "1 1 auto",
  width: "100%",
  height: "100%",
  minHeight: 0,
  minWidth: 0,
  overflow: "hidden",
};

function hsDarkAreaGridStyle(columnCount: number, headerExtraRows = 0, dataRowCount = 0): CSSProperties {
  const count = Math.max(1, columnCount);
  const compact = count > 7;
  const rowHeight = compact ? 22 : 24;
  const dataRows = Math.max(1, dataRowCount);
  const headerRows = Math.max(0, headerExtraRows);
  return {
    display: "grid",
    gridTemplateColumns: `${compact ? "minmax(50px, 0.85fr)" : "minmax(64px, 0.9fr)"} repeat(${count}, minmax(0, 1fr))`,
    ...(dataRowCount > 0
      ? { gridTemplateRows: `${rowHeight * (1 + headerRows)}px repeat(${dataRows}, ${rowHeight}px)` }
      : { gridAutoRows: `${rowHeight}px` }),
    ...(dataRowCount > 0 ? { flex: "1 1 auto", height: "100%" } : {}),
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    overflow: "hidden",
    border: HS_WEIGHT_FRAME_BORDER,
    borderRadius: "0 0 11px 11px",
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: compact ? 10 : 11,
    lineHeight: 1.1,
  };
}

const hsDarkAreaCornerStyle: CSSProperties = {
  position: "relative",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "0 5px",
  borderRight: HS_WEIGHT_MAJOR_BORDER,
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
  background: "color-mix(in srgb, var(--normal-sheet-palegreen-bg) 72%, var(--colorNeutralBackground1))",
  color: "var(--normal-sheet-palegreen-fg)",
  fontWeight: 900,
  overflow: "hidden",
};

function hsDarkAreaColumnHeaderStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    padding: "0 4px",
    borderRight: HS_WEIGHT_GRID_BORDER,
    borderBottom: HS_WEIGHT_MAJOR_BORDER,
    background: HS_WEIGHT_DR_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : HS_WEIGHT_DR_TEXT_COLOR,
    fontWeight: active ? 950 : 900,
  };
}

function hsDarkAreaRowHeaderStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    padding: "0 5px",
    borderRight: HS_WEIGHT_MAJOR_BORDER,
    borderBottom: HS_WEIGHT_GRID_BORDER,
    background: HS_WEIGHT_BV_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : "var(--normal-sheet-palegreen-fg)",
    fontWeight: active ? 950 : 900,
  };
}

function hsDarkAreaDataCellStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    padding: "0 4px",
    borderRight: HS_WEIGHT_GRID_BORDER,
    borderBottom: HS_WEIGHT_GRID_BORDER,
    background: active ? "color-mix(in srgb, var(--colorBrandBackground2) 24%, transparent)" : "transparent",
    color: active ? "var(--colorBrandForeground1)" : HS_WEIGHT_MID_TEXT_COLOR,
    fontWeight: active ? 900 : 700,
  };
}

const hsYBodyStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const hsYSummaryStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 8,
  margin: "0 -12px",
  padding: "0 12px 10px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
  fontWeight: 700,
};

const hsYPanelsStyle: CSSProperties = {
  display: "grid",
  gap: 10,
  minWidth: 0,
};

const hsYRangeCardStyle: CSSProperties = {
  minWidth: 0,
  // The data table owns the visible frame; a second card frame creates a doubled bottom edge.
  background: "var(--colorNeutralBackground1)",
};

const hsYHistogramCardStyle: CSSProperties = {
  ...hsYRangeCardStyle,
  width: "100%",
  minWidth: 0,
};

const hsYSubcardTitleStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 30,
  padding: "4px 8px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 20%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 800,
  textAlign: "center",
};
const hsYFinalComparisonTitleStyle: CSSProperties = {
  ...hsYSubcardTitleStyle,
  borderRadius: "7px 7px 0 0",
};

function hsYParameterGridStyle(columnCount: number): CSSProperties {
  return {
    ...hsDarkAreaGridStyle(columnCount),
    gridTemplateColumns: `minmax(64px, 1.25fr) repeat(${columnCount}, minmax(0, 1fr))`,
    gridAutoRows: "minmax(32px, auto)",
    textAlign: "center",
    fontVariantNumeric: "tabular-nums",
  };
}

const hsYFinalTableStyle: CSSProperties = {
  ...hsDarkAreaGridStyle(2),
  gridTemplateColumns: "minmax(0, 1.65fr) repeat(2, minmax(0, 1fr))",
  gridAutoRows: "minmax(32px, auto)",
  width: "100%",
  margin: 0,
  // The table frame is the card's visible lower edge, so it owns the rounded corners.
  borderRadius: "0 0 7px 7px",
  overflow: "hidden",
  textAlign: "center",
  overflowWrap: "anywhere",
};

const hsYFinalHeaderStyle: CSSProperties = {
  ...faceBvDrColumnHeaderStyle(false),
  textAlign: "center",
};

const hsYFinalLabelStyle: CSSProperties = {
  ...hsDarkAreaRowHeaderStyle(false),
  padding: "5px 4px",
  fontSize: 10,
};

const hsYFinalGroupedLabelStyle: CSSProperties = {
  ...hsYFinalLabelStyle,
  borderRight: HS_WEIGHT_DASHED_GRID_BORDER,
  borderBottom: HS_WEIGHT_DASHED_GRID_BORDER,
};

const hsYFinalGroupedTintedLabelStyle: CSSProperties = {
  ...hsYFinalGroupedLabelStyle,
  background: "var(--colorNeutralBackground2)",
};

const hsYFinalGroupedPlainLabelStyle: CSSProperties = {
  ...hsYFinalGroupedLabelStyle,
  background: "var(--colorNeutralBackground1)",
};

function hsYComparisonDeltaStyle(delta: number): CSSProperties | undefined {
  if (!Number.isFinite(delta)) return undefined;
  if (delta > 30) return { color: "var(--colorPaletteRedForeground1)" };
  if (delta < -30) return { color: "var(--colorPaletteBlueForeground2)" };
  return undefined;
}

const hsYHistogramHeaderStyle: CSSProperties = {
  ...hsYSubcardTitleStyle,
  justifyContent: "space-between",
  padding: "5px 12px",
};
const hsYHistogramHeaderActionsStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  minWidth: 0,
};

const hsYHistogramHintStyle: CSSProperties = {
  color: "var(--colorNeutralForeground3)",
  fontSize: 10,
  fontWeight: 500,
};

const hsYTableHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gridColumn: "1 / -1",
  padding: "4px 6px",
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
  background: "var(--hs-weight-bv-bg)",
  color: "var(--hs-weight-cell-fg)",
  fontWeight: 800,
};

const hsYMechanismHeaderStyle: CSSProperties = {
  ...hsYTableHeaderStyle,
  position: "relative",
  justifyContent: "center",
  minHeight: 34,
  padding: "2px 42px",
  background: "var(--colorNeutralBackground3)",
  color: "var(--colorNeutralForeground1)",
};

const hsYMechanismHelpButtonStyle: CSSProperties = {
  position: "absolute",
  right: 6,
  top: "50%",
  transform: "translateY(-50%)",
  display: "inline-flex",
};

const hsYReadOnlyCellStyle: CSSProperties = {
  ...hsDarkAreaDataCellStyle(false),
  padding: "5px 2px",
};

const hsYComputedValueStyle: CSSProperties = {
  ...hsYReadOnlyCellStyle,
  background: "var(--colorNeutralBackground3)",
  fontWeight: 800,
};

const hsYFinalParameterStyle: CSSProperties = {
  ...hsYReadOnlyCellStyle,
  fontWeight: 800,
};

const hsYFinalGroupedCellStyle: CSSProperties = {
  ...hsYReadOnlyCellStyle,
  borderRight: HS_WEIGHT_DASHED_GRID_BORDER,
  borderBottom: HS_WEIGHT_DASHED_GRID_BORDER,
};

const hsYFinalGroupedParameterStyle: CSSProperties = {
  ...hsYFinalParameterStyle,
  borderRight: HS_WEIGHT_DASHED_GRID_BORDER,
  borderBottom: HS_WEIGHT_DASHED_GRID_BORDER,
};

const hsYFinalMergedInputStyle: CSSProperties = {
  ...hsYReadOnlyCellStyle,
  borderRight: "none",
  borderBottom: "none",
};

const hsYFinalGroupedTintedCellStyle: CSSProperties = {
  ...hsYFinalGroupedCellStyle,
  background: "var(--colorNeutralBackground2)",
};

const hsYFinalGroupedPlainCellStyle: CSSProperties = {
  ...hsYFinalGroupedCellStyle,
  background: "var(--colorNeutralBackground1)",
};

const hsYFinalGroupedTintedParameterStyle: CSSProperties = {
  ...hsYFinalGroupedParameterStyle,
  background: "var(--colorNeutralBackground2)",
};

const hsYFinalGroupedPlainParameterStyle: CSSProperties = {
  ...hsYFinalGroupedParameterStyle,
  background: "var(--colorNeutralBackground1)",
};

const hsYClipConversionStyle: CSSProperties = {
  gridColumn: "1 / -1",
  display: "grid",
  gap: 5,
  minWidth: 0,
  padding: "10px 12px",
  borderBottom: 0,
  background: "var(--colorNeutralBackground1)",
  fontSize: 12,
  lineHeight: 1.6,
  textAlign: "left",
};

const hsYClipConversionHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 6,
  marginBottom: 3,
};

const hsYClipConversionTitleStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--fontFamilyBase, 'Segoe UI', sans-serif)",
  fontSize: 12,
  fontWeight: 700,
};

const HS_Y_CLIP_CONVERSION_BORDER = "1px solid var(--colorNeutralStroke2)";

const hsYClipConversionLabelStyle: CSSProperties = {
  padding: "4px 6px",
  borderBottom: HS_Y_CLIP_CONVERSION_BORDER,
  color: "var(--colorNeutralForeground2)",
  fontSize: 10,
  fontWeight: 700,
  whiteSpace: "nowrap",
  textAlign: "left",
};

const hsYClipConversionTableWrapStyle: CSSProperties = {
  display: "grid",
  minWidth: 0,
};

const hsYClipConversionGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(48px, 0.55fr) minmax(130px, 1.55fr) minmax(84px, 1fr) minmax(88px, 1.05fr) minmax(50px, 0.6fr)",
  minWidth: 0,
};

const hsYClipConversionHeaderCellStyle: CSSProperties = {
  padding: "4px 5px",
  borderBottom: HS_Y_CLIP_CONVERSION_BORDER,
  color: "var(--colorNeutralForeground2)",
  fontSize: 10,
  fontWeight: 700,
  textAlign: "left",
  overflowWrap: "anywhere",
  borderRight: "none",
};

const hsYClipConversionValueStyle: CSSProperties = {
  padding: "4px 5px",
  borderBottom: HS_Y_CLIP_CONVERSION_BORDER,
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--font-family-formula-expression, ui-monospace, Consolas, monospace)",
  fontVariantNumeric: "tabular-nums",
  fontSize: 10,
  fontWeight: 700,
  textAlign: "left",
  overflowWrap: "anywhere",
  borderRight: "none",
};

const hsYClipConversionPseudoStyle: CSSProperties = {
  ...hsYClipConversionValueStyle,
  color: "var(--colorBrandForeground1)",
  fontWeight: 800,
};

const hsYClipConversionOeStyle: CSSProperties = {
  ...hsYClipConversionValueStyle,
  textAlign: "center",
};

const hsYBrightTablesStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  flex: "1 1 auto",
  minWidth: 0,
  minHeight: 0,
  boxSizing: "border-box",
  border: HS_WEIGHT_FRAME_BORDER,
  borderRadius: "0 0 7px 7px",
  overflow: "hidden",
};
const hsYBrightInterpolationTitleStyle: CSSProperties = {
  ...hsYSubcardTitleStyle,
  borderRadius: "7px 7px 0 0",
};
const hsYBrightInterpolationCardStyle: CSSProperties = {
  ...hsYRangeCardStyle,
  display: "flex",
  flexDirection: "column",
  minHeight: 0,
};
const hsYPseudoTableBottomAlignStyle: CSSProperties = { marginTop: "auto", minWidth: 0 };

const hsYPseudoResultStyle: CSSProperties = {
  ...hsYComputedValueStyle,
  display: "block",
  gridColumn: "1 / -1",
  padding: "7px 4px",
  color: "var(--colorBrandForeground1)",
  fontSize: 12,
};

const hsYPseudoMissingStyle: CSSProperties = {
  display: "block",
  marginTop: 4,
  color: "var(--colorNeutralForeground3)",
  fontSize: 11,
  fontWeight: 400,
};

const hsYHistogramSvgStyle: CSSProperties = {
  display: "block",
  width: "100%",
  maxWidth: "100%",
  aspectRatio: "760 / 250",
  background: "transparent",
};
const hsYHistogramStageStyle: CSSProperties = {
  position: "relative",
  minWidth: 0,
  padding: "0 4px",
};

const hsYAxisStyle: CSSProperties = { stroke: "var(--colorNeutralForeground1)", strokeWidth: 1.5 };
const hsYArrowStyle: CSSProperties = { fill: "var(--colorNeutralForeground1)" };
const hsYDarkZoneStyle: CSSProperties = { fill: "color-mix(in srgb, var(--colorPaletteGreenBackground1) 48%, transparent)", stroke: "var(--colorPaletteGreenForeground1)", strokeWidth: 1.2 };
const hsYMiddleZoneStyle: CSSProperties = { fill: "color-mix(in srgb, var(--colorPaletteBlueBackground2) 54%, transparent)", stroke: "var(--colorPaletteBlueForeground2)", strokeWidth: 1.2 };
const hsYBrightZoneStyle: CSSProperties = { fill: "color-mix(in srgb, var(--colorPaletteRedBackground2) 44%, transparent)", stroke: "var(--colorPaletteRedForeground1)", strokeWidth: 1.2 };
const hsYRangeLegendStyle: CSSProperties = {
  position: "absolute",
  left: "3.5%",
  right: "5.3%",
  bottom: 3,
  display: "grid",
  gridTemplateColumns: "1fr 3fr 1fr",
  alignItems: "center",
  gap: 8,
  minWidth: 0,
};
const hsYRangeLegendDarkCellStyle: CSSProperties = {
  justifySelf: "center",
  width: "min(100%, 64px)",
};
const hsYRangeLegendMiddleStyle: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  gap: 8,
  minWidth: 0,
};
const hsYRangeLegendMidCellStyle: CSSProperties = { width: "min(22%, 76px)", minWidth: 0 };
const hsYRangeLegendBrightCellStyle: CSSProperties = {
  justifySelf: "center",
  width: "min(100%, 64px)",
  padding: "3px 4px",
  border: "1px solid color-mix(in srgb, var(--colorPaletteRedForeground1) 45%, var(--colorNeutralStroke2))",
  borderRadius: 4,
  background: "color-mix(in srgb, var(--colorNeutralBackground1) 88%, transparent)",
  color: "var(--colorNeutralForeground1)",
  textAlign: "center",
  fontSize: 11,
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
};
const hsYRangeLegendValueStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "3px 4px",
  border: "1px solid color-mix(in srgb, var(--colorPaletteBlueForeground2) 42%, var(--colorNeutralStroke2))",
  borderRadius: 4,
  background: "color-mix(in srgb, var(--colorNeutralBackground1) 88%, transparent)",
  color: "var(--colorNeutralForeground1)",
  fontWeight: 700,
  minWidth: 0,
  fontSize: 11,
  fontVariantNumeric: "tabular-nums",
};
const hsYRangeLegendDarkValueStyle: CSSProperties = {
  ...hsYRangeLegendValueStyle,
  borderColor: "color-mix(in srgb, var(--colorPaletteGreenForeground1) 42%, var(--colorNeutralStroke2))",
};
const hsYCurveStyle: CSSProperties = { fill: "none", stroke: "var(--colorNeutralForeground1)", strokeWidth: 2.8, strokeLinecap: "round" };
const hsYLabelTextStyle: CSSProperties = { fontSize: 11, fontWeight: 800 };
const hsYZoneTextStyle: CSSProperties = { fill: "var(--colorNeutralForeground1)", fontSize: 12, fontWeight: 700 };

const thresholdGroupStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "10px 10px 0 0",
  background: "var(--colorNeutralBackground2)",
  overflow: "hidden",
};

const thresholdGroupTitleStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 42,
  padding: "8px 10px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  color: "var(--colorNeutralForeground2)",
  fontSize: 12,
  fontWeight: 700,
};

const thresholdGroupActionsStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  flex: "0 0 auto",
};

const bvControlRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(112px, 0.72fr) minmax(0, 0.82fr) minmax(0, 0.98fr)",
  alignItems: "stretch",
  gap: 8,
  minWidth: 0,
  overflow: "hidden",
  padding: 10,
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
};

const bvInputWrapStyle: CSSProperties = {
  justifySelf: "start",
  width: "min(100%, 148px)",
  minWidth: 0,
  height: 44,
};

const bvComputedStackStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  height: 44,
  minWidth: 0,
};

const bvThdMaxWrapStyle: CSSProperties = {
  height: 44,
  minWidth: 0,
};

function compactReadoutStyle(fillHeight: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flex: 1,
    height: fillHeight ? "100%" : undefined,
    minHeight: 0,
    minWidth: 0,
    padding: "0 8px",
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 6,
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    overflow: "hidden",
  };
}

const compactReadoutLabelStyle: CSSProperties = {
  minWidth: 0,
  color: "var(--colorNeutralForeground3)",
  fontSize: 10,
  fontWeight: 700,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const compactReadoutValueStyle: CSSProperties = {
  flex: "0 1 auto",
  minWidth: 0,
  color: "var(--colorNeutralForeground1)",
  fontSize: 11,
  fontWeight: 800,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function metricButtonStyle(active: boolean, pressed: boolean, hovered: boolean, clickable: boolean, disabled = false): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) max-content",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    padding: "0 8px",
    border: active && !disabled ? "1px solid var(--colorBrandStroke1)" : "1px solid var(--colorNeutralStroke2)",
    borderRadius: 6,
    background: disabled
      ? "color-mix(in srgb, var(--colorNeutralBackground2) 86%, var(--colorNeutralForeground1))"
      : pressed
      ? "color-mix(in srgb, var(--colorBrandBackground2) 66%, var(--colorNeutralBackground1))"
      : active
        ? "color-mix(in srgb, var(--colorBrandBackground2) 42%, var(--colorNeutralBackground1))"
        : hovered
          ? "color-mix(in srgb, var(--colorNeutralForeground1) 6%, var(--colorNeutralBackground1))"
          : "var(--colorNeutralBackground1)",
    color: disabled
      ? "var(--colorNeutralForeground3)"
      : active
        ? "var(--colorBrandForeground1)"
        : "var(--colorNeutralForeground1)",
    fontFamily: "var(--luxe-font-monospace)",
    cursor: disabled ? "not-allowed" : clickable ? "pointer" : "default",
    overflow: "hidden",
    transform: pressed ? "scale(0.985)" : "scale(1)",
    opacity: 1,
    transition: "transform 100ms ease-out, background-color 120ms ease-out, border-color 120ms ease-out",
    willChange: pressed ? "transform" : "auto",
  };
}

function metricButtonLabelStyle(disabled = false): CSSProperties {
  return {
    minWidth: 0,
    color: disabled ? "var(--colorNeutralForegroundDisabled)" : "var(--colorNeutralForeground3)",
    fontSize: 10,
    fontWeight: 700,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "left",
  };
}

function metricButtonValueStyle(disabled = false): CSSProperties {
  return {
    minWidth: 0,
    color: disabled
      ? "color-mix(in srgb, var(--colorBrandForeground1) 72%, var(--colorNeutralForeground1))"
      : "inherit",
    fontSize: 11,
    fontWeight: disabled ? 900 : 800,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "right",
  };
}

const midControlRowStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1.05fr) minmax(0, 1.35fr) minmax(0, 0.9fr)",
  alignItems: "stretch",
  gap: 8,
  minWidth: 0,
  overflow: "hidden",
  padding: 10,
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground1)",
};

const midPrimaryWrapStyle: CSSProperties = {
  minWidth: 0,
  height: 44,
};

const midComputedStackStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  height: 44,
  minWidth: 0,
};

const thresholdControlStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "max-content minmax(0, 1fr)",
  alignItems: "center",
  minWidth: 0,
  height: "100%",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 9,
  background: "var(--colorNeutralBackground2)",
  overflow: "hidden",
};

const thresholdControlLabelStyle: CSSProperties = {
  minWidth: 0,
  padding: "0 7px",
  color: "var(--colorNeutralForeground3)",
  fontSize: 11,
  fontWeight: 700,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

function thresholdControlLabelButtonStyle(pressed: boolean, active = false): CSSProperties {
  return {
    ...thresholdControlLabelStyle,
    height: "100%",
    border: "none",
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 70%, transparent)",
    background: pressed
      ? "color-mix(in srgb, var(--colorBrandBackground2) 78%, var(--colorNeutralBackground2))"
      : active
        ? "color-mix(in srgb, var(--colorBrandBackground2) 56%, var(--colorNeutralBackground2))"
        : "var(--colorNeutralBackground2)",
    color: pressed || active ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground3)",
    cursor: "pointer",
    fontFamily: "inherit",
    transform: pressed ? "scale(0.94)" : "scale(1)",
    transition: "transform 100ms ease-out, background-color 120ms ease-out, color 120ms ease-out",
    willChange: pressed ? "transform" : "auto",
  };
}

function thresholdValueAreaStyle(editable: boolean, focused: boolean, pressed = false, clickable = false, active = false): CSSProperties {
  return {
    display: "flex",
    alignItems: "stretch",
    height: 44,
    minWidth: 0,
    background: pressed
      ? "color-mix(in srgb, var(--colorBrandBackground2) 68%, var(--colorNeutralBackground1))"
      : active
        ? "color-mix(in srgb, var(--colorBrandBackground2) 36%, var(--colorNeutralBackground1))"
        : "var(--colorNeutralBackground1)",
    color: editable || active ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground1)",
    borderLeft: "1px solid var(--colorNeutralStroke2)",
    boxShadow: editable && focused ? "inset 0 -2px 0 var(--colorBrandForeground1)" : "none",
    cursor: clickable ? "pointer" : undefined,
    transform: pressed ? "scale(0.985)" : "scale(1)",
    transition: "box-shadow 120ms ease, background-color 120ms ease, transform 100ms ease-out",
    willChange: pressed ? "transform" : "auto",
  };
}

const thresholdInputStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  height: "100%",
  border: "none",
  outline: "none",
  padding: "0 6px 0 8px",
  background: "transparent",
  color: "inherit",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 13,
  fontWeight: 800,
};

const stepperWrapStyle: CSSProperties = {
  flex: "0 0 16px",
  display: "flex",
  flexDirection: "column",
  borderLeft: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground2)",
};

function stepperButtonStyle(direction: StepperDirection, pressed: boolean): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 16,
    height: 22,
    minWidth: 16,
    padding: 0,
    border: "none",
    borderBottom: direction === "up" ? "1px solid var(--colorNeutralStroke2)" : "none",
    background: pressed
      ? "color-mix(in srgb, var(--colorBrandBackground2) 74%, var(--colorNeutralBackground2))"
      : "transparent",
    color: pressed ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground3)",
    cursor: "pointer",
    transform: pressed
      ? `translateY(${direction === "up" ? "-1px" : "1px"}) scale(0.94)`
      : "translateY(0) scale(1)",
    transition: "transform 90ms ease-out, background-color 90ms ease-out, color 90ms ease-out",
    willChange: pressed ? "transform" : "auto",
  };
}

function stepperTriangleStyle(direction: "up" | "down"): CSSProperties {
  return {
    width: 0,
    height: 0,
    borderLeft: "3.5px solid transparent",
    borderRight: "3.5px solid transparent",
    borderTop: direction === "down" ? "4.5px solid currentColor" : undefined,
    borderBottom: direction === "up" ? "4.5px solid currentColor" : undefined,
  };
}

const thresholdResultStyle: CSSProperties = {
  flex: "0 0 auto",
  marginLeft: "auto",
  color: "var(--colorBrandForeground1)",
  fontSize: 13,
  fontWeight: 800,
  textAlign: "right",
};

const thresholdInlineResultStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontWeight: 800,
};

const hsWeightSelectedPointStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorBrandForeground1)",
  fontSize: 13,
  fontWeight: 800,
};

const hsWeightFormulaTextStyle: CSSProperties = {
  flex: "0 1 auto",
  marginLeft: "auto",
  color: "var(--colorNeutralForeground2)",
  fontSize: 13,
  textAlign: "right",
};

const hsWeightWetValueStyle: CSSProperties = {
  color: "var(--colorNeutralForeground1)",
  fontWeight: 800,
};

const hsWeightInterpolatedValueStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontWeight: 800,
};

function sourceButtonStyle(enabled: boolean): CSSProperties {
  return {
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 8,
    background: enabled ? "var(--colorNeutralBackground3)" : "var(--colorNeutralBackground2)",
    color: enabled ? "var(--colorBrandForeground1)" : "var(--colorNeutralForegroundDisabled)",
    cursor: enabled ? "pointer" : "default",
  };
}

function hsSourceButtonStyle(enabled: boolean): CSSProperties {
  return { ...sourceButtonStyle(enabled), background: enabled ? "var(--colorNeutralBackground1)" : "var(--colorNeutralBackground2)" };
}

function groupSourceButtonStyle(enabled: boolean): CSSProperties {
  return {
    flex: "0 0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 8,
    background: enabled ? "var(--colorNeutralBackground1)" : "var(--colorNeutralBackground2)",
    color: enabled ? "var(--colorBrandForeground1)" : "var(--colorNeutralForegroundDisabled)",
    cursor: enabled ? "pointer" : "default",
  };
}

const bindingIconButtonStyle: CSSProperties = {
  flex: "0 0 auto",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 28,
  height: 28,
  minWidth: 28,
  padding: 0,
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 8,
  background: "color-mix(in srgb, var(--colorNeutralBackground1) 88%, var(--colorBrandBackground2))",
  color: "var(--colorBrandForeground1)",
  cursor: "pointer",
  boxShadow: "0 1px 4px color-mix(in srgb, var(--colorNeutralForeground1) 10%, transparent)",
};

const bindingPanelBackdropStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  zIndex: 10,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 18,
  background: "color-mix(in srgb, var(--colorNeutralBackground1) 54%, transparent)",
  backdropFilter: "blur(1.5px)",
};

const bindingPanelStyle: CSSProperties = {
  width: "min(760px, 92%)",
  maxHeight: "82%",
  display: "flex",
  flexDirection: "column",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 12,
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 18px 42px rgba(0, 0, 0, 0.18)",
  overflow: "hidden",
};

const bindingPanelHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  minHeight: 42,
  padding: "0 12px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground2)",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
};

const bindingCloseButtonStyle: CSSProperties = {
  width: 28,
  height: 28,
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 8,
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground2)",
  cursor: "pointer",
  fontSize: 16,
  lineHeight: "24px",
};

const bindingPanelBodyStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  minHeight: 0,
  overflow: "auto",
  padding: 12,
};

const bindingEntryStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "92px minmax(0, 1fr) 30px minmax(120px, 0.65fr)",
  alignItems: "center",
  gap: 8,
  minWidth: 0,
};

const bindingEntryLabelStyle: CSSProperties = {
  color: "var(--colorNeutralForeground2)",
  fontSize: 11,
  fontWeight: 800,
};

const bindingPathInputStyle: CSSProperties = {
  minWidth: 0,
  height: 30,
  padding: "0 8px",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 7,
  outline: "none",
  background: "var(--colorNeutralBackground2)",
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
};

function bindingSourceJumpButtonStyle(enabled: boolean): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 30,
    height: 30,
    minWidth: 30,
    padding: 0,
    border: "1px solid var(--colorNeutralStroke2)",
    borderRadius: 8,
    background: enabled
      ? "color-mix(in srgb, var(--colorNeutralBackground1) 88%, var(--colorBrandBackground2))"
      : "var(--colorNeutralBackground2)",
    color: enabled ? "var(--colorBrandForeground1)" : "var(--colorNeutralForegroundDisabled)",
    cursor: enabled ? "pointer" : "default",
    transition: "background-color 120ms ease, color 120ms ease, transform 100ms ease-out",
  };
}

const bindingValuesStyle: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground3)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 10,
};

const bindingPanelFooterStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: 12,
  borderTop: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground2)",
};

const bindingMessageStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground3)",
  fontSize: 11,
};

const bindingSecondaryButtonStyle: CSSProperties = {
  height: 30,
  padding: "0 10px",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 8,
  background: "var(--colorNeutralBackground1)",
  color: "var(--colorNeutralForeground2)",
  cursor: "pointer",
  fontSize: 12,
  fontWeight: 700,
};

const bindingPrimaryButtonStyle: CSSProperties = {
  ...bindingSecondaryButtonStyle,
  borderColor: "var(--colorBrandStroke1)",
  background: "var(--colorBrandBackground)",
  color: "var(--colorNeutralForegroundOnBrand)",
};

const thresholdTableWrapStyle: CSSProperties = {
  flex: 1,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  overflow: "auto",
  padding: "6px 10px",
  background: "var(--colorNeutralBackground2)",
};

const thresholdTableSurfaceStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  maxWidth: 620,
  minHeight: 220,
  aspectRatio: "420 / 190",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "10px 8px",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
  borderRadius: 8,
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
  boxSizing: "border-box",
};

const thresholdTableStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  margin: 0,
  borderCollapse: "separate",
  borderSpacing: 0,
  tableLayout: "fixed",
  overflow: "hidden",
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 78%, transparent)",
  borderRadius: 10,
  background: "var(--colorNeutralBackground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  textAlign: "center",
};

const mtwvTableWrapStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  overflow: "hidden",
  padding: "10px 12px 12px",
  background: "var(--colorNeutralBackground1)",
};

function mtwvHeatmapGridStyle(columnCount: number): CSSProperties {
  const count = Math.max(1, columnCount);
  const compact = count > 12;
  return {
    display: "grid",
    gridTemplateColumns: `${compact ? "minmax(38px, 0.85fr)" : "minmax(42px, 0.9fr)"} repeat(${count}, minmax(0, 1fr))`,
    gridAutoRows: compact ? "minmax(26px, auto)" : "minmax(30px, auto)",
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    overflow: "hidden",
    border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 78%, transparent)",
    borderRadius: 10,
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: compact ? 10 : 11,
  };
}

const mtwvHeatmapCornerStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "5px 6px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 70%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 76%, transparent)",
  background: "color-mix(in srgb, var(--normal-sheet-palegreen-bg) 62%, var(--colorNeutralBackground1))",
  color: "var(--normal-sheet-palegreen-fg)",
  fontWeight: 900,
};

const mtwvHeatmapHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "5px 4px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 58%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 76%, transparent)",
  background: "color-mix(in srgb, var(--normal-sheet-palegreen-bg) 52%, var(--colorNeutralBackground1))",
  color: "var(--normal-sheet-palegreen-fg)",
  fontWeight: 800,
};

const mtwvHeatmapRowHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 0,
  padding: "5px 6px",
  borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 70%, transparent)",
  borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 58%, transparent)",
  background: "color-mix(in srgb, var(--colorNeutralForeground1) 8%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground2)",
  fontWeight: 900,
};

function mtwvHeatmapCellStyle(intensity: number, focused = false, editable = false): CSSProperties {
  const pct = Math.round(12 + clamp(intensity, 0, 1) * 70);
  return {
    display: "flex",
    alignItems: "stretch",
    minWidth: 0,
    minHeight: 30,
    padding: 0,
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 50%, transparent)",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 50%, transparent)",
    outline: focused ? "1.5px solid var(--colorBrandForeground1)" : "none",
    outlineOffset: -3,
    background: `color-mix(in srgb, #f59e0b ${pct}%, var(--colorNeutralBackground1))`,
    color: "var(--colorNeutralForeground1)",
    fontWeight: intensity > 0.68 ? 900 : 700,
    cursor: editable ? "text" : "default",
    transition: "background-color 120ms ease, outline-color 120ms ease",
  };
}

function mtwvHeatmapInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    border: "none",
    outline: "none",
    padding: "0 3px",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontWeight: "inherit",
    textAlign: "center",
    cursor: editable ? "text" : "default",
  };
}

const chartWrapStyle: CSSProperties = {
  position: "relative",
  padding: "6px 10px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
};

const chartSvgStyle: CSSProperties = {
  display: "block",
  width: "100%",
  maxWidth: 620,
  minHeight: 220,
  margin: "0 auto",
  background: "var(--colorNeutralBackground1)",
  boxSizing: "border-box",
};

const chartTitleTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 700,
};

const chartAxisTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground2)",
  fontSize: 11,
};

const chartValueTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 600,
};

const chartCurrentValueTextStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 4,
  paintOrder: "stroke",
  fontSize: 12,
  fontWeight: 800,
};

const chartAxisLineStyle: CSSProperties = {
  stroke: "var(--colorPaletteMarigoldForeground2)",
  strokeWidth: 2,
};

const chartArrowStyle: CSSProperties = {
  fill: "var(--colorPaletteMarigoldForeground2)",
};

const chartMaxLineStyle: CSSProperties = {
  stroke: "var(--colorPaletteMarigoldForeground2)",
  strokeWidth: 1,
  strokeDasharray: "2 2",
  strokeOpacity: 0.76,
};

const chartBoundaryLineStyle: CSSProperties = {
  stroke: "var(--colorPaletteMarigoldForeground2)",
  strokeWidth: 1,
  strokeDasharray: "2 2",
  strokeOpacity: 0.72,
};

const chartCurrentGuideLineStyle: CSSProperties = {
  stroke: "var(--colorBrandForeground1)",
  strokeWidth: 1,
  strokeDasharray: "3 3",
  strokeOpacity: 0.68,
};

const chartCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "var(--colorPaletteMarigoldForeground2)",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const chartCurrentPointStyle: CSSProperties = {
  fill: "var(--colorBrandForeground1)",
  stroke: "var(--colorNeutralBackground1)",
  strokeWidth: 1.4,
};

const b2dChartTitleTextStyle: CSSProperties = {
  fill: "var(--colorNeutralForeground1)",
  fontSize: 15,
  fontWeight: 800,
};

const b2dFormulaTextStyle: CSSProperties = {
  height: 38,
  overflow: "hidden",
  color: "var(--colorNeutralForeground2)",
  fontSize: 10,
  fontWeight: 700,
  lineHeight: "13px",
  whiteSpace: "normal",
  wordBreak: "break-word",
};

const b2dAxisLineStyle: CSSProperties = {
  stroke: "color-mix(in srgb, var(--colorPaletteMarigoldForeground2) 78%, #5f3b00)",
  strokeWidth: 3,
  strokeLinecap: "round",
};

const faceProbabilityAxisLineStyle: CSSProperties = {
  ...b2dAxisLineStyle,
  strokeWidth: 2,
};

const b2dArrowStyle: CSSProperties = {
  fill: "color-mix(in srgb, var(--colorPaletteMarigoldForeground2) 78%, #5f3b00)",
};

const b2dCurveStyle: CSSProperties = {
  fill: "none",
  stroke: "#0ea5e9",
  strokeWidth: 3.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const b2dGuideLineStyle: CSSProperties = {
  stroke: "color-mix(in srgb, var(--colorPaletteRedForeground1) 76%, #ff5a5f)",
  strokeWidth: 1.2,
  strokeDasharray: "4 3",
  strokeOpacity: 0.82,
};

const b2dGuideLineSoftStyle: CSSProperties = {
  ...b2dGuideLineStyle,
  strokeOpacity: 0.42,
};

const b2dTickTextStyle: CSSProperties = {
  fill: "#006ce5",
  fontSize: 10,
  fontWeight: 800,
};

const b2dXAxisLabelStyle: CSSProperties = {
  fill: "var(--colorPaletteDarkOrangeForeground2)",
  fontSize: 10,
  fontWeight: 700,
};

function chartDragPointStyle(active: boolean): CSSProperties {
  return {
    fill: active ? "var(--colorBrandForeground1)" : "var(--colorPaletteMarigoldForeground2)",
    stroke: "var(--colorNeutralBackground1)",
    strokeWidth: 1.5,
    transition: "fill 100ms ease-out, r 100ms ease-out",
  };
}

const chartHorizontalDragHitStyle: CSSProperties = {
  fill: "transparent",
  cursor: "ew-resize",
  touchAction: "none",
};

const chartFreeDragHitStyle: CSSProperties = {
  fill: "transparent",
  cursor: "grab",
  touchAction: "none",
};

function thresholdLabelCellStyle(label: MainTargetThresholdRow["label"]): CSSProperties {
  const palette = faceBvDrRowHeaderStyle(false);
  return {
    width: 54,
    padding: "6px 7px",
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    borderBottom: label === "Exp"
      ? "none"
      : "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 72%, transparent)",
    background: palette.background,
    color: palette.color,
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.02em",
    textTransform: "uppercase",
  };
}

function thresholdValueCellStyle(
  label: MainTargetThresholdRow["label"],
  highlighted = false,
  editable = false,
): CSSProperties {
  const header = label === "BV";
  const palette = header ? faceBvDrColumnHeaderStyle(highlighted) : hsDarkAreaDataCellStyle(highlighted);
  return {
    position: "relative",
    minWidth: 0,
    padding: "6px 7px",
    borderRight: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 58%, transparent)",
    borderBottom: label === "Exp"
      ? "none"
      : "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 58%, transparent)",
    background: palette.background,
    color: palette.color,
    fontSize: 11,
    fontWeight: header ? 700 : 500,
    cursor: editable ? "text" : "default",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    transition: "background-color 120ms ease, outline-color 120ms ease",
  };
}

function thresholdCellInputStyle(editable: boolean): CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    border: "none",
    outline: "none",
    padding: "0 2px",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    fontWeight: "inherit",
    textAlign: "center",
    cursor: editable ? "text" : "default",
  };
}

const sourceSectionStyle: CSSProperties = {
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: "8px 8px 0 0",
  margin: "0 0 12px",
  padding: 0,
  background: "var(--colorNeutralBackground1)",
  overflow: "hidden",
};

const ablGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
  gap: 12,
  minWidth: 0,
};

const ablCardStyle: CSSProperties = {
  ...sourceSectionStyle,
  margin: 0,
  borderRadius: "12px 12px 0 0",
  boxShadow: "0 8px 22px rgba(0, 0, 0, 0.08)",
};

const ablHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  minHeight: 44,
  padding: "0 12px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "linear-gradient(90deg, color-mix(in srgb, var(--colorBrandBackground2) 30%, var(--colorNeutralBackground2)), var(--colorNeutralBackground2))",
};

const ablHeaderTitleWrapStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  minWidth: 0,
};

const ablRowsStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
  background: "var(--colorNeutralBackground1)",
};

function ablRowButtonStyle(enabled: boolean): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(180px, 38%) minmax(0, 1fr)",
    alignItems: "center",
    gap: 10,
    width: "100%",
    minHeight: 46,
    padding: "8px 12px 8px 14px",
    border: "none",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 58%, transparent)",
    background: enabled ? "var(--colorNeutralBackground1)" : "color-mix(in srgb, var(--colorNeutralForeground1) 2%, var(--colorNeutralBackground1))",
    color: "inherit",
    textAlign: "left",
    cursor: enabled ? "pointer" : "default",
    transition: "background-color 140ms ease, box-shadow 140ms ease",
  };
}

const ablRowLabelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 0,
  minWidth: 0,
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 13,
  fontWeight: 850,
  overflowWrap: "anywhere",
};

const ablValueListStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  justifyContent: "flex-end",
  gap: 6,
  minWidth: 0,
};

const ablValueBoxStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minWidth: 46,
  height: 26,
  padding: "0 8px",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 6,
  background: "color-mix(in srgb, var(--colorBrandBackground2) 22%, var(--colorNeutralBackground3))",
  color: "var(--colorBrandForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
  fontWeight: 850,
  lineHeight: "26px",
};

const FACE_CARD_GAP_PX = 8;

const faceTabGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: FACE_CARD_GAP_PX,
  minWidth: 0,
};

const faceFormulaRowStyle: CSSProperties = {
  ...thresholdFormulaStyle,
  alignItems: "center",
  fontSize: 13,
  fontWeight: 850,
  fontFamily: "var(--font-family-formula)",
};

const faceMetricBlendFormulaStyle: CSSProperties = {
  ...faceFormulaRowStyle,
  justifyContent: "flex-start",
  flexWrap: "wrap",
  gap: "4px 16px",
  padding: "8px 12px",
  fontSize: 12,
  lineHeight: "18px",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 12%, var(--colorNeutralBackground1))",
};

const faceMetricBlendTermStyle: CSSProperties = {
  flex: "0 0 auto",
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
};

const faceTargetCardStyle: CSSProperties = {
  ...thresholdCardStyle,
  margin: 0,
  boxShadow: "none",
};

const faceMetricCardBackground = "color-mix(in srgb, var(--colorBrandBackground2) 18%, var(--colorNeutralBackground1))";

const faceDerivedTargetCardStyle: CSSProperties = {
  ...faceTargetCardStyle,
  border: 0,
  borderRadius: 0,
  margin: 0,
};

const faceTargetSectionHeaderStyle: CSSProperties = {
  ...thresholdHeaderStyle,
  minHeight: 36,
  padding: "0 12px",
  background: faceMetricCardBackground,
};

const faceMetricBlendInlineProbeStyle: CSSProperties = {
  position: "fixed",
  top: 0,
  left: 0,
  display: "inline-flex",
  alignItems: "center",
  columnGap: 6,
  width: "max-content",
  maxWidth: "none",
  whiteSpace: "nowrap",
  visibility: "hidden",
  pointerEvents: "none",
};

const faceFormulaTextStackStyle: CSSProperties = {
  display: "flex",
  flex: "1 1 auto",
  flexDirection: "column",
  gap: 4,
  minWidth: 0,
  overflowWrap: "anywhere",
};

const faceFormulaSubstitutionStyle: CSSProperties = {
  color: "var(--colorNeutralForeground3)",
  fontSize: 12,
  fontWeight: 700,
  lineHeight: "18px",
};

const faceMetricBlendSubstitutionStyle: CSSProperties = {
  ...faceFormulaSubstitutionStyle,
  ...faceMetricBlendTermStyle,
};

const faceFormulaCalculationResultStyle: CSSProperties = {
  color: "var(--colorBrandForeground1)",
  fontWeight: 950,
};

const faceFormulaResultStyle: CSSProperties = {
  ...thresholdResultStyle,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  whiteSpace: "nowrap",
};

const faceMetricGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(190px, 1fr))",
  gap: 12,
  minWidth: 0,
  padding: 12,
  background: "var(--colorNeutralBackground1)",
};

const faceProbMetricGridStyle: CSSProperties = {
  ...faceMetricGridStyle,
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: 0,
  padding: 0,
  background: "transparent",
};

const faceMetricCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
  minWidth: 0,
  minHeight: 116,
  padding: 12,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 74%, transparent)",
  borderRadius: "10px 10px 0 0",
  background: faceMetricCardBackground,
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
};

const faceProbTableTitleStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  alignSelf: "stretch",
  color: "var(--colorNeutralForeground1)",
  fontSize: 13,
  fontWeight: 700,
  lineHeight: "18px",
};

const faceProbTableCardStyle: CSSProperties = {
  ...faceDerivedTargetCardStyle,
  display: "flex",
  flexDirection: "column",
  containerType: "inline-size",
  gap: 0,
  gridColumn: "1 / -1",
  width: "100%",
  alignSelf: "stretch",
  boxSizing: "border-box",
  minWidth: 0,
  minHeight: 0,
  margin: 0,
  padding: 0,
};

const faceProbTableHeaderStyle: CSSProperties = {
  ...faceTargetSectionHeaderStyle,
  gap: 8,
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  margin: 0,
};

const faceProbTableHeaderActionsStyle: CSSProperties = {
  display: "inline-flex",
  flex: "1 1 auto",
  alignItems: "center",
  alignSelf: "stretch",
  justifyContent: "flex-end",
  gap: 8,
  minWidth: 0,
  marginLeft: "auto",
};

const faceProbTableHeaderResultStyle: CSSProperties = {
  ...faceFormulaResultStyle,
  alignSelf: "stretch",
  lineHeight: "18px",
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const faceProbTableScrollStyle: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
};

const faceProbTableBodyStyle: CSSProperties = {
  display: "block",
  width: "100%",
  minWidth: 0,
  padding: 0,
};

function faceProbTableStyle(columnCount: number, hasAxisHeader = false): CSSProperties {
  const normalizedColumnCount = Math.max(1, columnCount);
  return {
    display: "grid",
    gridTemplateColumns: `max-content repeat(${normalizedColumnCount}, minmax(0, 1fr))`,
    gridTemplateRows: hasAxisHeader ? "34px" : undefined,
    width: "100%",
    minWidth: 0,
    border: HS_WEIGHT_FRAME_BORDER,
    borderRadius: 0,
    overflow: "hidden",
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: `clamp(8px, 2.2cqw, ${normalizedColumnCount > 12 ? 10 : normalizedColumnCount > 9 ? 11 : 12}px)`,
  };
}

// Share the Face table's BV header token so axis headers follow the active
// light/dark palette instead of keeping the light theme's pale green in dark mode.
const FACE_AXIS_HEADER_BACKGROUND = "var(--hs-weight-bv-bg)";

const faceProbTableLabelStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  minWidth: 0,
  minHeight: 24,
  padding: "0 5px",
  borderRight: HS_WEIGHT_MAJOR_BORDER,
  borderBottom: HS_WEIGHT_GRID_BORDER,
  background: FACE_AXIS_HEADER_BACKGROUND,
  color: "var(--hs-weight-cell-fg)",
  fontWeight: 800,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const faceProbTableAxisLabelStyle: CSSProperties = {
  ...faceProbTableLabelStyle,
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
};

function faceProbTableAxisHeaderStyle(active: boolean): CSSProperties {
  return {
    ...faceProbTableValueStyle(false),
    borderRight: HS_WEIGHT_GRID_BORDER,
    borderBottom: HS_WEIGHT_MAJOR_BORDER,
    background: FACE_AXIS_HEADER_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : "var(--hs-weight-cell-fg)",
    fontWeight: 900,
  };
}

function faceProbTableValueStyle(active: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    minHeight: 24,
    padding: "0 2px",
    borderRight: HS_WEIGHT_GRID_BORDER,
    borderBottom: HS_WEIGHT_GRID_BORDER,
    color: active ? "var(--colorBrandForeground1)" : "var(--colorNeutralForeground1)",
    fontVariantNumeric: "tabular-nums",
    overflow: "hidden",
    whiteSpace: "nowrap",
    background: active
      ? "color-mix(in srgb, var(--colorBrandBackground2) 24%, var(--colorNeutralBackground1))"
      : undefined,
  };
}

function faceProbTableInputStyle(editable: boolean): CSSProperties {
  return {
    ...hsWeightCellInputStyle(editable),
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };
}

const faceCardHeaderBarStyle: CSSProperties = {
  ...thresholdHeaderStyle,
  justifyContent: "space-between",
};

const faceCardHeaderActionsStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 10,
  minWidth: 0,
};

const faceDualTableGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 480px), 1fr))",
  gap: FACE_CARD_GAP_PX,
  alignItems: "start",
  minWidth: 0,
  padding: 8,
  background: "var(--colorNeutralBackground1)",
};

const faceFbtGroupStackStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: FACE_CARD_GAP_PX,
  minWidth: 0,
};

const faceFbtGroupCardStyle: CSSProperties = {
  ...faceTargetCardStyle,
  margin: 0,
};

const faceThresholdWithFddrCardStyle: CSSProperties = {
  ...faceFbtGroupCardStyle,
  overflow: "hidden",
};

const faceFddrCardStyle: CSSProperties = {
  ...faceFbtGroupCardStyle,
  containerType: "inline-size",
  borderRadius: "12px 12px 0 0",
};

const faceFddrEmbeddedCardStyle: CSSProperties = {
  ...faceFddrCardStyle,
  border: 0,
  borderTop: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 0,
  boxShadow: "none",
};

const faceFddrHeaderStyle: CSSProperties = {
  ...faceCardHeaderBarStyle,
  background: faceMetricCardStyle.background,
};

const faceMetricGroupTitleStyle: CSSProperties = {
  display: "flex",
  flex: "1 1 auto",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "2px 8px",
  minWidth: 0,
  padding: "6px 0",
};

const faceMetricSourceStyle: CSSProperties = {
  minWidth: 0,
  color: "var(--colorNeutralForeground3)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  fontWeight: 600,
  lineHeight: "16px",
  overflowWrap: "anywhere",
};

const faceMetricGroupActionsStyle: CSSProperties = {
  ...faceCardHeaderActionsStyle,
  flexShrink: 0,
};

const faceBvDrCardStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  border: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 74%, transparent)",
  borderRadius: "10px 10px 0 0",
  overflow: "hidden",
  background: "var(--colorNeutralBackground1)",
  boxShadow: "0 1px 2px rgba(0, 0, 0, 0.06)",
};

const faceBvDrCardHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 36,
  padding: "0 10px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "color-mix(in srgb, var(--colorBrandBackground2) 18%, var(--colorNeutralBackground2))",
};

const faceBvDrTitleStyle: CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  gap: 8,
  minWidth: 0,
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 900,
};

const faceBvDrInterpolatedResultStyle: CSSProperties = {
  ...faceFormulaCalculationResultStyle,
  fontVariantNumeric: "tabular-nums",
};

const faceBvDrTableScrollStyle: CSSProperties = {
  overflow: "hidden",
  minWidth: 0,
  padding: 0,
};

const FACE_BV_DR_FRAME_BORDER = `2px solid ${HS_WEIGHT_LINE_COLOR}`;
const FACE_BV_DR_CORNER_WIDTH = 72;
const FACE_BV_DR_CORNER_HEIGHT = 40;

function faceBvDrTableStyle(columnCount: number): CSSProperties {
  const normalizedColumnCount = Math.max(1, columnCount);
  return {
    display: "grid",
    gridTemplateColumns: `${FACE_BV_DR_CORNER_WIDTH}px repeat(${normalizedColumnCount}, minmax(0, 1fr))`,
    gridTemplateRows: `${FACE_BV_DR_CORNER_HEIGHT}px`,
    gridAutoRows: "26px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    border: FACE_BV_DR_FRAME_BORDER,
    borderRadius: 0,
    overflow: "hidden",
    background: "var(--colorNeutralBackground1)",
    fontFamily: "var(--luxe-font-monospace)",
    fontSize: normalizedColumnCount > 8 ? 10 : 11,
  };
}

function faceBvDrHeatCellStyle(count: number, maxCount: number, active: boolean): CSSProperties {
  const strength = maxCount > 0 ? Math.log1p(count) / Math.log1p(maxCount) : 0;
  return {
    ...hsDarkAreaDataCellStyle(active),
    minHeight: 26,
    fontVariantNumeric: "tabular-nums",
    background: count > 0
      ? `color-mix(in srgb, var(--face-heat-high) ${Math.round(20 + strength * 60)}%, var(--face-heat-low))`
      : "var(--colorNeutralBackground2)",
    color: count > 0 ? "var(--face-heat-fg)" : "var(--colorNeutralForeground3)",
    boxShadow: active ? "inset 0 0 0 1px var(--colorBrandStroke1)" : undefined,
  };
}

function faceBvDrColumnHeaderStyle(active: boolean): CSSProperties {
  return {
    ...hsDarkAreaColumnHeaderStyle(active),
    background: HS_WEIGHT_BV_BACKGROUND,
    color: active ? "var(--colorBrandForeground1)" : "var(--normal-sheet-palegreen-fg)",
  };
}

function faceBvDrRowHeaderStyle(active: boolean): CSSProperties {
  return {
    ...hsDarkAreaRowHeaderStyle(active),
  };
}

function faceBvDrCellInputStyle(
  editable: boolean,
  variant: "columnHeader" | "rowHeader" | "value",
): CSSProperties {
  const base = hsWeightCellInputStyle(editable);
  if (variant === "rowHeader") return { ...base, textAlign: "center", padding: "0 8px" };
  return base;
}

const faceBvDrCornerCellStyle: CSSProperties = {
  position: "relative",
  minWidth: 0,
  minHeight: FACE_BV_DR_CORNER_HEIGHT,
  padding: 0,
  borderRight: HS_WEIGHT_MAJOR_BORDER,
  borderBottom: HS_WEIGHT_MAJOR_BORDER,
  background: "color-mix(in srgb, var(--colorBrandBackground2) 35%, var(--colorNeutralBackground2))",
  color: "var(--colorNeutralForeground1)",
  fontWeight: 900,
  overflow: "hidden",
};

const faceProbTableCornerStyle: CSSProperties = {
  ...faceBvDrCornerCellStyle,
  minHeight: 34,
};

const faceBvDrCornerDiagonalStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  pointerEvents: "none",
};

const faceBvDrCornerBvStyle: CSSProperties = {
  position: "absolute",
  top: "66.667%",
  left: "33.333%",
  transform: "translate(-50%, -50%)",
  lineHeight: 1,
};

const faceBvDrCornerDrStyle: CSSProperties = {
  position: "absolute",
  top: "33.333%",
  left: "66.667%",
  transform: "translate(-50%, -50%)",
  lineHeight: 1,
};

const faceBvDrEmptyStyle: CSSProperties = {
  minHeight: 86,
  padding: 12,
  color: "var(--colorNeutralForeground3)",
  fontSize: 12,
};

const sourceSectionHeaderStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  minHeight: 34,
  padding: "0 12px",
  borderBottom: "1px solid var(--colorNeutralStroke2)",
  background: "var(--colorNeutralBackground2)",
};

const sourceSectionTitleStyle: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--colorNeutralForeground1)",
  fontSize: 12,
  fontWeight: 700,
};

const sourceSectionSubtitleStyle: CSSProperties = {
  flex: "0 0 auto",
  color: "var(--colorNeutralForeground2)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 11,
  fontWeight: 600,
};

function sourceRowButtonStyle(enabled: boolean): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(300px, 42%) minmax(0, 1fr)",
    alignItems: "center",
    gap: 12,
    width: "100%",
    minHeight: 42,
    padding: "7px 12px",
    border: "none",
    borderBottom: "1px solid color-mix(in srgb, var(--colorNeutralStroke2) 55%, transparent)",
    background: "transparent",
    color: "inherit",
    textAlign: "left",
    cursor: enabled ? "pointer" : "default",
  };
}

const labelStyle: CSSProperties = {
  minWidth: 0,
  overflow: "visible",
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
  lineHeight: "18px",
};

const valueBoxStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  minWidth: 50,
  height: 28,
  padding: "0 8px",
  border: "1px solid var(--colorNeutralStroke2)",
  borderRadius: 2,
  background: "var(--colorNeutralBackground3)",
  color: "var(--colorNeutralForeground1)",
  fontFamily: "var(--luxe-font-monospace)",
  fontSize: 12,
  lineHeight: "28px",
};
