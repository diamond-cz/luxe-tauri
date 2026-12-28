//! Strong-typed view of `configs/Isp7s.toml`. The schema mirrors hiz's
//! comments exactly — fields names are NOT to be renamed (front-end & cpp
//! parsers depend on them).

use std::collections::HashMap;
use std::path::Path;

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};

use crate::cpp_parser::card_source::CardSourceSpec;
use crate::error::AppResult;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Isp7sSchema {
    #[serde(default)]
    pub card: CardSection,
    #[serde(default, rename = "Image")]
    pub image: IndexMap<String, String>,
    #[serde(default)]
    pub image_table: ImageTableMappings,
    #[serde(default)]
    pub lce: LceSection,
    #[serde(default)]
    pub para_check: ParaCheckSection,
    #[serde(default)]
    pub tone_para_check: ParaCheckSection,
    #[serde(default)]
    pub preview_info: PreviewInfoSection,
    /// `[card_source.<CardName>]` blocks keyed by card name.
    #[serde(default)]
    pub card_source: HashMap<String, CardSourceSpec>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ImageTableMappings {
    // None falls back to legacy [Image]; an explicit empty table hides extras.
    #[serde(default)]
    pub scene: Option<IndexMap<String, String>>,
    #[serde(default)]
    pub portrait: Option<IndexMap<String, String>>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CardSection {
    #[serde(default, rename = "Normal")]
    pub normal: NormalCard,
    #[serde(default, rename = "face_touch")]
    pub face_touch: FaceTouchCard,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NormalCard {
    #[serde(rename = "CWR", default)]
    pub cwr: String,
    #[serde(default)]
    pub wt: HashMap<String, String>,
    #[serde(default)]
    pub tar: HashMap<String, String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FaceTouchCard {
    #[serde(rename = "CWR", default)]
    pub cwr: String,
    #[serde(rename = "LCE_Gain_num", default)]
    pub lce_gain_num: String,
    #[serde(rename = "LCE_Gain_den", default)]
    pub lce_gain_den: String,
    #[serde(rename = "Face", default)]
    pub face: FaceSub,
    #[serde(rename = "Touch", default)]
    pub touch: TouchSub,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FaceSub {
    #[serde(default)]
    pub wt_max: Vec<String>,
    #[serde(rename = "FBT", default)]
    pub fbt: String,
    #[serde(rename = "FLT", default)]
    pub flt: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TouchSub {
    #[serde(default)]
    pub wt_max: Vec<String>,
    #[serde(default)]
    pub tar: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct LceSection {
    #[serde(default, rename = "group")]
    pub groups: Vec<LceGroup>,
}

/// `type = "row" | "series"`. Use a tagged enum so serde picks the right
/// variant from the `type` field.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum LceGroup {
    Row {
        #[serde(default)]
        row_label: String,
        #[serde(default)]
        columns: Vec<String>,
        #[serde(default)]
        keys: Vec<String>,
    },
    Series {
        #[serde(default)]
        columns: Vec<String>,
        #[serde(default)]
        labels: Vec<String>,
        #[serde(default)]
        patterns: Vec<String>,
    },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ParaCheckSection {
    #[serde(default)]
    pub items: Vec<ParaCheckItem>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ParaCheckItem {
    pub label: String,
    #[serde(default)]
    pub cpp_path: String,
    #[serde(default)]
    pub toml_key: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PreviewInfoSection {
    #[serde(default)]
    pub items: Vec<PreviewInfoItem>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PreviewInfoItem {
    pub label: String,
    #[serde(default)]
    pub toml_key: String,
    #[serde(default)]
    pub toml_keys: Vec<String>,
}

impl Isp7sSchema {
    pub fn load(path: &Path) -> AppResult<Self> {
        let text = std::fs::read_to_string(path)?;
        let mut schema: Self = toml::from_str(&text)?;
        // Existing chart consumers still use Image.BV/FDY. Derive this view
        // from the separate mappings so only the two tables need maintenance.
        if schema.image.is_empty() {
            for columns in [&schema.image_table.portrait, &schema.image_table.scene]
                .into_iter()
                .flatten()
            {
                for (label, key) in columns {
                    schema
                        .image
                        .entry(label.clone())
                        .or_insert_with(|| key.clone());
                }
            }
        }
        Ok(schema)
    }
}

#[cfg(test)]
mod tests {
    use super::Isp7sSchema;
    use std::path::Path;

    #[test]
    fn ae_and_tone_comparison_mappings_are_available() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/Isp7s.toml");
        let schema = Isp7sSchema::load(&path).expect("load Isp7s.toml");
        let tone_rows: Vec<_> = schema
            .tone_para_check
            .items
            .iter()
            .map(|item| {
                (
                    item.label.as_str(),
                    item.cpp_path.as_str(),
                    item.toml_key.as_str(),
                )
            })
            .collect();

        assert_eq!(
            tone_rows,
            [
                ("LCE_FaceAEenable", "[0][0][0][4].0", "SW_LCE_FaceAEEnable"),
                ("LCE_SmoothEnable", "[0][0][0][7].0", "SW_LCE_SmoothEnable"),
                ("Gamma_i4CenterPt", "[1][0][1][2].1", "SW_GMA_CenterPt"),
                ("DCE_disable_0(on)_1(off)", "[2][0].0", ""),
                ("DCE_Smooth_Speed", "[2][0].1", "SW_DCE_dce_smooth_speed"),
            ]
        );

        let ae_rows: Vec<_> = schema
            .para_check
            .items
            .iter()
            .map(|item| {
                (
                    item.label.as_str(),
                    item.cpp_path.as_str(),
                    item.toml_key.as_str(),
                )
            })
            .collect();
        assert_eq!(
            ae_rows,
            [
                ("HW", "[0][0][0].0", "AE_TAG_HW_VER"),
                ("STAT", "[0][1][0].0", "AE_TAG_STAT_VER"),
                ("FLOW", "[0][2][0].0", "AE_TAG_FLOW_VER"),
                ("METER", "[0][3][0].0", "AE_TAG_METER_VER"),
                ("FACE", "[0][4][0].0", "AE_TAG_FACE_VER"),
                ("SMOOTH", "[0][5][0].0", "AE_TAG_SMOOTH_VER"),
                ("SYNC", "[0][6][0].0", "AE_TAG_SYNC_VER"),
                ("HDR", "[0][7][0].0", "AE_TAG_HDR_VER"),
                ("BV_OFFSET", "[0][2][1].9", "AE_TAG_BV_OFFSET"),
            ]
        );
    }
}
