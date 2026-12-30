/* TypeScript mirror of the Rust types. Keep field names in sync with
 * `src-tauri/src/config/state_schema.rs` and `src-tauri/src/window_geom.rs`. */

export type SourceSnapshotResponse = { status: "ok"; value: SourceSnapshotResult }
  | { status: "busy"; retry_after_ms: number }
  | { status: "error"; code: string; message: string };

export interface SourceSnapshotResult {
  document_id: string;
  session_id: number;
  revision: number;
  handle: string;
}

export type DocumentFileResponse<T> = { status: "ok"; value: T }
  | { status: "error"; code: string; message: string; native_code?: number | null; recovery?: string[] };
export interface DocumentFileIdentity { canonical_path: string }
export interface DocumentFileSnapshot {
  canonical_path: string;
  text: string;
  disk_token: string;
  encoding: string;
  newline: "lf" | "crlf" | "mixed";
}
export type DocumentFileRefresh = DocumentFileSnapshot | null;

export interface DocumentFileSaved { disk_token: string }
export interface DocumentCopyTarget { canonical_path: string; target_token: string; exists: boolean }

/** On-demand EXIF detail contract; never persisted in the workspace state. */
export interface ImageTomlSection {
  name: string;
  fields: { key: string; value: string }[];
}

export interface ImageExifTable {
  name: string;
  rows: number;
  columns: number;
  values: number[];
}

export interface ImageExifModule {
  module: string;
  header: string | null;
  status: "matched" | "missing_header" | "invalid_header" | "ambiguous" | "unknown" | "unrecorded";
  version: string | null;
  signature: string | null;
  identity_source: "directory" | "directory_layout" | "payload" | "toml" | "unrecorded";
  decoded_fields: number;
  parse_status: "decoded" | "empty" | "version_only" | "unsupported" | "unavailable";
}

export interface ImageMetadataImportInfo {
  first_source: "jpeg" | "toml" | "debug_parser" | "none";
  selected_source: "jpeg" | "toml" | "debug_parser" | "none";
  decision: "native_created" | "native_replaced" | "existing_retained" | "native_unavailable" | "fallback" | "unavailable";
}

/** Real image counts within a stage; QUEUED, DP and REFRESH have no percentage. */
export interface ExifParseProgress {
  stage: "QUEUED" | "PREPARE" | "EXIF" | "DP" | "TOML" | "JPEG" | "REFRESH";
  completed: number;
  total: number;
}

export interface ImageMetadataPreparationSummary {
  total: number;
  created: number;
  replaced: number;
  retained: number;
  cached: number;
  unavailable: number;
  failed: number;
  partial: number;
}

export interface ImageExifDocument {
  sections: ImageTomlSection[];
  ae_tables: ImageExifTable[];
  modules: ImageExifModule[];
  source: {
    kind: "jpeg" | "toml";
    parser: "native" | "debug_parser" | "unknown";
    path: string;
    content_mode: "native" | "native_merge" | "metadata_only" | "replace" | null;
  };
  needs_fallback: boolean;
  preparation: ImageMetadataImportInfo | null;
}

export interface MainWindow {
  width:    number;
  height:   number;
  screen_w: number;
  screen_h: number;
}

export interface Settings {
  close_behavior: 0 | 1 | 2;
  language:       number;
  theme:          "dark" | "light" | "system" | string;
  scale:          number;       // percent, 50..=200
  cache_path:     string;
  font_family:    string;
  monospace_font_family: string;
  auto_update:    boolean;
  update_notify:  boolean;
}

export interface SystemFont {
  family: string;
  fixed_width: boolean;
}

export interface Shortcuts {
  home:     string;
  exit:     string;
  poetry:   string;
}

export interface Homepage {
  card_order: string[];
}

export interface Mtk {
  current_isp:    number;
  current_tab:    number;
  outer_splitter: number[];
  inner_splitter: number[];
  cpp_path?: string | null;
  cpp_paths?: Record<string, string>;
  debug_parser_path?: string | null;
  image_workspaces?: Record<string, { dir: string; selected_image?: string | null }>;
}

export interface Isp6sAeVisual {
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

export interface StateRoot {
  locale_schema_version: number;
  last_route?: string;
  main_window:     MainWindow;
  settings:        Settings;
  shortcuts:       Shortcuts;
  homepage:        Homepage;
  mtk:             Mtk;
  isp6s_ae_visual: Isp6sAeVisual;
  isp7s_ae_visual?: import("./isp7s").Isp7sAeVisual;
  isp7s_image_table_columns?: import("./isp7s").Isp7sImageTableColumns | null;
  image_table_columns?: ImageTableColumns | null;
}

export interface ImageTableScopeColumns {
  order: string[];
  pinned: string[];
  hidden: string[];
  deleted: string[];
  widths: Record<string, number>;
  edits: Record<string, { label?: string; source?: string }>;
  custom: Array<{ id: string; label: string; source: string; scope: "all" | "face" | "normal" }>;
}

export interface ImageTableColorThresholds {
  ae_gain: number;
  ev: number;
  delta: number;
}

export interface ImageTableModeColumns {
  all: ImageTableScopeColumns;
  face: ImageTableScopeColumns;
  normal: ImageTableScopeColumns;
  color_thresholds: ImageTableColorThresholds;
}

export interface ImageTableColumns {
  isp6s: ImageTableModeColumns;
  tone: ImageTableModeColumns;
}

export interface SavedGeom {
  width:    number;
  height:   number;
  screen_w: number;
  screen_h: number;
}

export interface AvailRect {
  x:      number;
  y:      number;
  width:  number;
  height: number;
}

export interface TargetGeom {
  x:      number;
  y:      number;
  width:  number;
  height: number;
}
