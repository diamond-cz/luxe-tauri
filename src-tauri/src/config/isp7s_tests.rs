use super::{
    state_file::StateStore,
    state_schema::{ImageTableModeColumns, StateRoot},
};
use crate::state::StateRuntime;
use std::sync::Arc;

#[test]
fn old_state_loads_independent_isp7s_defaults() {
    let mut root: StateRoot =
        toml::from_str("[isp6s_ae_visual]\nchart_map_tab = 'Touch'\n").unwrap();
    assert_eq!(root.isp6s_ae_visual.chart_map_tab, "Touch");
    assert_eq!(root.isp7s_ae_visual.chart_map_tab, "CAE");
    assert_eq!(root.isp7s_ae_visual.picker_ratios, vec![40.0, 60.0]);
    assert_eq!(root.isp7s_ae_visual.ae_directory, None);
    assert_eq!(root.isp7s_ae_visual.ae_param_id, None);
    root.isp7s_ae_visual.ae_directory = Some("D:/Tuning/ae".into());
    root.isp7s_ae_visual.ae_param_id = Some(2);
    root.isp7s_ae_visual.chart_map_tab = "NS".into();
    let restored: StateRoot = toml::from_str(&toml::to_string(&root).unwrap()).unwrap();
    assert_eq!(restored.isp6s_ae_visual.chart_map_tab, "Touch");
    assert_eq!(restored.isp7s_ae_visual.chart_map_tab, "NS");
    assert_eq!(
        restored.isp7s_ae_visual.ae_directory.as_deref(),
        Some("D:/Tuning/ae")
    );
    assert_eq!(restored.isp7s_ae_visual.ae_param_id, Some(2));
}

#[test]
fn isp7s_controls_roundtrip_independently_in_toml() {
    let mut root: StateRoot = toml::from_str("").unwrap();
    let visual = &mut root.isp7s_ae_visual;
    assert_eq!(visual.tone_group_tab, None);
    assert_eq!(visual.workspace_hidden_side, None);
    assert!(!visual.cae_face_single);
    visual.tone_group_tab = Some("TNC".into());
    visual.tone_tnc_tab = Some("BCE".into());
    visual.tone_preview_mode = "param_map".into();
    visual.workspace_details_tab = Some("bcompare".into());
    visual.workspace_exif_tab = Some("AWB".into());
    visual.workspace_hidden_side = Some("source".into());
    visual.cae_vertical = true;
    visual.cae_face_single = true;
    visual.cae_face_index = 3;
    let mode = visual
        .chart_face_heatmap_modes
        .entry("CAE.Black FT".into())
        .or_default();
    mode.enabled = true;
    mode.show_scatter = true;
    let restored: StateRoot = toml::from_str(&toml::to_string(&root).unwrap()).unwrap();
    let visual = restored.isp7s_ae_visual;
    assert_eq!(visual.tone_group_tab.as_deref(), Some("TNC"));
    assert_eq!(visual.tone_tnc_tab.as_deref(), Some("BCE"));
    assert_eq!(visual.tone_preview_mode, "param_map");
    assert_eq!(visual.workspace_details_tab.as_deref(), Some("bcompare"));
    assert_eq!(visual.workspace_exif_tab.as_deref(), Some("AWB"));
    assert_eq!(visual.workspace_hidden_side.as_deref(), Some("source"));
    assert!(visual.cae_vertical && visual.cae_face_single);
    assert_eq!(visual.cae_face_index, 3);
    assert!(visual.chart_face_heatmap_modes["CAE.Black FT"].enabled);
    assert!(visual.chart_face_heatmap_modes["CAE.Black FT"].show_scatter);
    assert!(!restored
        .isp6s_ae_visual
        .chart_face_heatmap_modes
        .contains_key("CAE.Black FT"));
}

#[tokio::test]
async fn independent_columns_share_writer_but_never_overwrite_isp6s() {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("luxe-isp7s-{}-{nonce}", std::process::id()));
    let primary = dir.join("state.toml");
    let fallback = dir.join("fallback.toml");
    let store = Arc::new(StateStore::load_paths(primary.clone(), fallback.clone()).unwrap());
    let runtime = Arc::new(StateRuntime::new(Arc::clone(&store)));
    let mut original = ImageTableModeColumns::default();
    original.all.hidden.push("isp6-only".into());
    runtime
        .save_image_table_mode("isp6s", original, ImageTableModeColumns::default())
        .await
        .unwrap();
    let before = serde_json::to_value(store.snapshot().image_table_columns).unwrap();
    let mut ae = ImageTableModeColumns::default();
    ae.face.hidden.push("isp7-ae".into());
    let mut tone = ImageTableModeColumns::default();
    tone.all.widths.insert("name".into(), 314.0);
    let (a, b) = tokio::join!(
        runtime.save_isp7s_image_table_mode("isp7s", ae, ImageTableModeColumns::default()),
        runtime.save_isp7s_image_table_mode("tone", tone, ImageTableModeColumns::default()),
    );
    a.unwrap();
    b.unwrap();
    assert_eq!(
        serde_json::to_value(store.snapshot().image_table_columns).unwrap(),
        before
    );
    let snapshot = serde_json::to_value(store.snapshot()).unwrap();
    assert!(runtime
        .save_isp7s_image_table_mode(
            "isp6s",
            ImageTableModeColumns::default(),
            ImageTableModeColumns::default()
        )
        .await
        .is_err());
    assert_eq!(serde_json::to_value(store.snapshot()).unwrap(), snapshot);
    runtime.flush_now().await.unwrap();
    let restored = StateStore::load_paths(primary, fallback)
        .unwrap()
        .snapshot();
    assert_eq!(
        serde_json::to_value(restored.image_table_columns).unwrap(),
        before
    );
    let settings = restored.isp7s_image_table_columns.unwrap();
    assert_eq!(settings.isp7s.face.hidden, vec!["isp7-ae"]);
    assert_eq!(settings.tone.all.widths.get("name"), Some(&314.0));
    drop(runtime);
    drop(store);
    std::fs::remove_dir_all(dir).unwrap();
}
