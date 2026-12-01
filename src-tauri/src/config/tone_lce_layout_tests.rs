use super::StateRoot;

#[test]
fn older_toml_uses_equal_tone_lce_charts() {
    let state: StateRoot = toml::from_str("[isp6s_ae_visual]\n").unwrap();
    assert_eq!(state.isp6s_ae_visual.tone_lce_curve_ratio, 50.0);
    assert!(state.isp6s_ae_visual.tone_lce_formula_collapsed.is_empty());
}

#[test]
fn tone_lce_formula_choices_round_trip_through_ipc_json_and_toml() {
    for mask in 0..8 {
        let mut state = StateRoot::default();
        state.isp6s_ae_visual.tone_lce_curve_ratio = 63.5;
        let collapsed: Vec<String> = ["curve", "targetWeight", "target"]
            .iter()
            .enumerate()
            .filter(|(index, _)| mask & (1 << index) != 0)
            .map(|(_, card)| (*card).to_owned())
            .collect();
        // save_state_section reconstructs StateRoot from the incoming JSON.
        let mut json = serde_json::to_value(&state).unwrap();
        json["isp6s_ae_visual"]["tone_lce_formula_collapsed"] =
            serde_json::to_value(&collapsed).unwrap();
        let updated: StateRoot = serde_json::from_value(json).unwrap();
        let restored: StateRoot = toml::from_str(&toml::to_string(&updated).unwrap()).unwrap();
        assert_eq!(
            restored.isp6s_ae_visual.tone_lce_formula_collapsed,
            collapsed
        );
        assert_eq!(restored.isp6s_ae_visual.tone_lce_curve_ratio, 63.5);
        assert_eq!(
            restored.isp6s_ae_visual.workspace_column_ratios,
            vec![67.0, 33.0]
        );
        assert_eq!(restored.isp6s_ae_visual.tone_chart_map_tab, "LTM");
        assert!(restored
            .isp6s_ae_visual
            .chart_main_t_card_collapsed
            .is_empty());
    }
}

#[test]
fn tone_lce_split_round_trips_independently_of_workspace_columns() {
    let mut state = StateRoot::default();
    state.isp6s_ae_visual.tone_lce_curve_ratio = 63.5;
    let restored: StateRoot = toml::from_str(&toml::to_string(&state).unwrap()).unwrap();
    assert_eq!(restored.isp6s_ae_visual.tone_lce_curve_ratio, 63.5);
    assert_eq!(
        restored.isp6s_ae_visual.workspace_column_ratios,
        vec![67.0, 33.0]
    );
    assert_eq!(restored.isp6s_ae_visual.tone_chart_map_tab, "LTM");
}
