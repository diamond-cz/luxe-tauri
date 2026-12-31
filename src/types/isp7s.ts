import type { CardSourceSpec } from "@/ipc/cppParser";
import type { ImageTableModeColumns } from "./ipc";

export type Isp7sToneTab = "LTM" | "TNC";
export type Isp7sToneGroup = "ltm" | "tnc";

export interface Isp7sAeHeader {
  name: string;
  path: string;
  param_id: number | null;
}
export interface Isp7sParamIdRow {
  label: string;
  value: number;
  line: number;
}
export interface Isp7sParamIdTable {
  path: string;
  rows: Isp7sParamIdRow[];
}
/** Bounded header catalogue shared by the AE and Tone scanner variants. */
export interface Isp7sAeDirectory {
  directory: string;
  /** Optional for compatibility with catalogues from the initial directory importer. */
  project_directory?: string;
  /** Confirmed by directory scan; absent in older catalogues or when no DB file exists. */
  parameter_db_path?: string | null;
  param_id_table?: Isp7sParamIdTable | null;
  parameter_directory: string;
  headers: Isp7sAeHeader[];
}

// Independent ISP7S contracts, initially forked from ISP6S.
export interface Isp7sAeVisual {
  ae_directory?: string | null;
  ae_param_id?: number | null;
  tone_group_tab?: Isp7sToneTab;
  tone_tnc_tab?: "GTM" | "BCE";
  workspace_details_tab?: "exif" | "bcompare";
  workspace_exif_tab?: string;
  workspace_hidden_side?: "images" | "source" | null;
  cae_vertical?: boolean;
  cae_face_single?: boolean;
  cae_face_index?: number;
  picker_ratios: number[];
  split_mode:                 boolean;
  split_ratio:                number;
  split_cards_on_left:        boolean;
  image_splitter_ratio:       number;
  image_splitter_orientation: "V" | "H";
  image_inner_ratios:         number[];
  preview_mode:               "param_map" | "chart_map" | "image_split" | "para_check" | "image";
  tone_preview_mode?:         "param_map" | "chart_map";
  workspace_column_ratios:    number[];
  workspace_details_ratio:    number;
  table_collapsed:            boolean;
  table_header_ratios:        number[];
  chart_main_t_card_order:     string[];
  chart_main_t_card_collapsed: string[];
  chart_hs_card_order:         string[];
  chart_hs_card_collapsed:     string[];
  chart_hs_y_histogram_collapsed?: boolean;
  chart_hs_area_layout:        "auto" | "horizontal" | "vertical";
  chart_ns_card_order:         string[];
  chart_ns_card_collapsed:     string[];
  chart_face_card_collapsed:   string[];
  chart_face_heatmap_modes:    Record<string, { enabled: boolean; show_hit_counts: boolean; show_scatter?: boolean }>;
  chart_face_sync_modes:       Record<string, boolean>;
  chart_face_flt_exif_use_parameter_fdsz_ra: boolean;
  chart_main_t_mid_chart_mode: string;
  chart_main_t_mid_chart_source: string;
  chart_main_t_mid_readout_mode: string;
  chart_map_tab:              string;
  tone_chart_map_tab:         string;
  tone_lce_curve_ratio?:      number;
  tone_lce_formula_collapsed?: ("curve" | "targetWeight" | "target")[];
  image_table_kind_filter:    "all" | "scene" | "portrait";
  tone_image_table_kind_filter: "all" | "scene" | "portrait";
}

export interface ParaCheckItem {
  label:    string;
  cpp_path: string;
  toml_key: string;
}
export interface PreviewInfoItem {
  label:    string;
  toml_key?: string;
  toml_keys?: string[];
}
export interface NormalCard {
  CWR?: string;
  wt?:  Record<string, string>;
  tar?: Record<string, string>;
}
export interface FaceSub  { wt_max?: string[]; FBT?: string; FLT?: string }
export interface TouchSub { wt_max?: string[]; tar?: string }
export interface FaceTouchCard {
  CWR?:          string;
  LCE_Gain_num?: string;
  LCE_Gain_den?: string;
  Face?:         FaceSub;
  Touch?:        TouchSub;
}
export interface Isp7sSchemaRoot {
  card?: { Normal?: NormalCard; face_touch?: FaceTouchCard };
  Image: Record<string, string>;
  image_table?: {
    scene?: Record<string, string> | null;
    portrait?: Record<string, string> | null;
  };
  lce?:  { group?: any[] };
  para_check?: { items?: ParaCheckItem[] };
  tone_para_check?: { items?: ParaCheckItem[] };
  preview_info?: { items?: PreviewInfoItem[] };
  card_source?: Record<string, CardSourceSpec>;
}

export interface Isp7sImageTableColumns { isp7s: ImageTableModeColumns; tone: ImageTableModeColumns }
