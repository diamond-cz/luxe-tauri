use super::state_schema::ImageTableModeColumns;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

fn default_picker_ratios() -> Vec<f32> {
    vec![40.0, 60.0]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Isp7sAeVisual {
    #[serde(default)]
    pub ae_directory: Option<String>,
    #[serde(default)]
    pub ae_param_id: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone_group_tab: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tone_tnc_tab: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_details_tab: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_exif_tab: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_hidden_side: Option<String>,
    #[serde(default)]
    pub cae_vertical: bool,
    #[serde(default)]
    pub cae_face_single: bool,
    #[serde(default)]
    pub cae_face_index: usize,
    #[serde(default = "default_picker_ratios")]
    pub picker_ratios: Vec<f32>,
    #[serde(default)]
    pub split_mode: bool,
    #[serde(default = "default_split_ratio")]
    pub split_ratio: f32,
    #[serde(default = "default_true")]
    pub split_cards_on_left: bool,
    #[serde(default = "default_image_splitter_ratio")]
    pub image_splitter_ratio: f32,
    #[serde(default = "default_image_splitter_orientation")]
    pub image_splitter_orientation: String, // "V" | "H"
    #[serde(default)]
    pub image_inner_ratios: Vec<f32>,
    #[serde(default = "default_preview_mode")]
    pub preview_mode: String, // image / image_split / para_check / param_map / chart_map
    #[serde(default = "default_preview_mode")]
    pub tone_preview_mode: String, // param_map / chart_map
    #[serde(default = "default_workspace_column_ratios")]
    pub workspace_column_ratios: Vec<f32>,
    #[serde(default = "default_workspace_details_ratio")]
    pub workspace_details_ratio: f32,
    #[serde(default)]
    pub table_collapsed: bool,
    #[serde(default = "default_table_header_ratios")]
    pub table_header_ratios: Vec<f32>,
    #[serde(default = "default_chart_main_t_card_order")]
    pub chart_main_t_card_order: Vec<String>,
    #[serde(default)]
    pub chart_main_t_card_collapsed: Vec<String>,
    #[serde(default = "default_chart_hs_card_order")]
    pub chart_hs_card_order: Vec<String>,
    #[serde(default)]
    pub chart_hs_card_collapsed: Vec<String>,
    #[serde(default)]
    pub chart_hs_y_histogram_collapsed: bool,
    #[serde(default = "default_chart_hs_area_layout")]
    pub chart_hs_area_layout: String,
    #[serde(default = "default_chart_ns_card_order")]
    pub chart_ns_card_order: Vec<String>,
    #[serde(default)]
    pub chart_ns_card_collapsed: Vec<String>,
    #[serde(default)]
    pub chart_face_card_collapsed: Vec<String>,
    #[serde(default)]
    pub chart_face_heatmap_modes: BTreeMap<String, FaceHeatmapMode>,
    #[serde(default)]
    pub chart_face_sync_modes: BTreeMap<String, bool>,
    #[serde(default)]
    pub chart_face_flt_exif_use_parameter_fdsz_ra: bool,
    #[serde(default = "default_chart_main_t_mid_chart_mode")]
    pub chart_main_t_mid_chart_mode: String,
    #[serde(default = "default_chart_main_t_mid_chart_source")]
    pub chart_main_t_mid_chart_source: String,
    #[serde(default = "default_chart_main_t_mid_readout_mode")]
    pub chart_main_t_mid_readout_mode: String,
    #[serde(default = "default_chart_map_tab")]
    pub chart_map_tab: String,
    #[serde(default = "default_tone_chart_map_tab")]
    pub tone_chart_map_tab: String,
    #[serde(default = "default_tone_lce_curve_ratio")]
    pub tone_lce_curve_ratio: f32,
    #[serde(default)]
    pub tone_lce_formula_collapsed: Vec<String>,
    #[serde(default = "default_image_table_kind_filter")]
    pub image_table_kind_filter: String,
    #[serde(default = "default_image_table_kind_filter")]
    pub tone_image_table_kind_filter: String,
}
fn default_image_table_kind_filter() -> String {
    "all".into()
}
fn default_true() -> bool {
    true
}
fn default_split_ratio() -> f32 {
    0.7
}
fn default_image_splitter_ratio() -> f32 {
    0.5
}
fn default_image_splitter_orientation() -> String {
    "V".into()
}
fn default_preview_mode() -> String {
    "chart_map".into()
}
fn default_workspace_column_ratios() -> Vec<f32> {
    vec![67.0, 33.0]
}
fn default_workspace_details_ratio() -> f32 {
    42.0
}
fn default_table_header_ratios() -> Vec<f32> {
    vec![24.0, 18.0, 58.0]
}
fn default_chart_main_t_card_order() -> Vec<String> {
    vec!["mainThd".into(), "mtwv".into(), "mainTarget".into()]
}
fn default_chart_hs_card_order() -> Vec<String> {
    vec![
        "hsTarget".into(),
        "hsY".into(),
        "hsWeight".into(),
        "hsBright".into(),
        "hsMiddle".into(),
        "hsDark".into(),
    ]
}
fn default_chart_hs_area_layout() -> String {
    "auto".into()
}
fn default_chart_ns_card_order() -> Vec<String> {
    vec![
        "nsTarget".into(),
        "nsProb".into(),
        "nsNorT".into(),
        "nsBT".into(),
        "nsDT".into(),
    ]
}
fn default_chart_main_t_mid_chart_mode() -> String {
    "thd".into()
}
fn default_chart_main_t_mid_chart_source() -> String {
    "mid".into()
}
fn default_chart_main_t_mid_readout_mode() -> String {
    "value".into()
}
fn default_chart_map_tab() -> String {
    "CAE".into()
}
fn default_tone_chart_map_tab() -> String {
    "LTM".into()
}
fn default_tone_lce_curve_ratio() -> f32 {
    50.0
}

impl Default for Isp7sAeVisual {
    fn default() -> Self {
        Self {
            ae_directory: None,
            ae_param_id: None,
            tone_group_tab: None,
            tone_tnc_tab: None,
            workspace_details_tab: None,
            workspace_exif_tab: None,
            workspace_hidden_side: None,
            cae_vertical: false,
            cae_face_single: false,
            cae_face_index: 0,
            picker_ratios: default_picker_ratios(),
            split_mode: false,
            split_ratio: default_split_ratio(),
            split_cards_on_left: true,
            image_splitter_ratio: default_image_splitter_ratio(),
            image_splitter_orientation: default_image_splitter_orientation(),
            image_inner_ratios: vec![],
            preview_mode: default_preview_mode(),
            tone_preview_mode: default_preview_mode(),
            workspace_column_ratios: default_workspace_column_ratios(),
            workspace_details_ratio: default_workspace_details_ratio(),
            table_collapsed: false,
            table_header_ratios: default_table_header_ratios(),
            chart_main_t_card_order: default_chart_main_t_card_order(),
            chart_main_t_card_collapsed: vec![],
            chart_hs_card_order: default_chart_hs_card_order(),
            chart_hs_card_collapsed: vec![],
            chart_hs_y_histogram_collapsed: false,
            chart_hs_area_layout: default_chart_hs_area_layout(),
            chart_ns_card_order: default_chart_ns_card_order(),
            chart_ns_card_collapsed: vec![],
            chart_face_card_collapsed: vec![],
            chart_face_heatmap_modes: BTreeMap::new(),
            chart_face_sync_modes: BTreeMap::new(),
            chart_face_flt_exif_use_parameter_fdsz_ra: false,
            chart_main_t_mid_chart_mode: default_chart_main_t_mid_chart_mode(),
            chart_main_t_mid_chart_source: default_chart_main_t_mid_chart_source(),
            chart_main_t_mid_readout_mode: default_chart_main_t_mid_readout_mode(),
            chart_map_tab: default_chart_map_tab(),
            tone_chart_map_tab: default_tone_chart_map_tab(),
            tone_lce_curve_ratio: default_tone_lce_curve_ratio(),
            tone_lce_formula_collapsed: vec![],
            image_table_kind_filter: default_image_table_kind_filter(),
            tone_image_table_kind_filter: default_image_table_kind_filter(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FaceHeatmapMode {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub show_hit_counts: bool,
    #[serde(default)]
    pub show_scatter: bool,
}

impl Default for FaceHeatmapMode {
    fn default() -> Self {
        Self {
            enabled: false,
            show_hit_counts: true,
            show_scatter: false,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Isp7sImageTableColumns {
    #[serde(default)]
    pub isp7s: ImageTableModeColumns,
    #[serde(default)]
    pub tone: ImageTableModeColumns,
}
