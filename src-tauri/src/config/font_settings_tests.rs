use super::Settings;

#[test]
fn legacy_settings_keep_default_fonts_and_other_preferences() {
    let settings: Settings =
        toml::from_str("theme = 'light'\nscale = 125\nlanguage = 2\n").unwrap();
    assert_eq!(settings.font_family, "");
    assert_eq!(settings.monospace_font_family, "");
    assert_eq!(settings.theme, "light");
    assert_eq!(settings.scale, 125);
    assert_eq!(settings.language, 2);
}

#[test]
fn fonts_round_trip_independently_and_reset_to_empty_default() {
    let mut settings = Settings::default();
    settings.font_family = "微软雅黑".into();
    settings.monospace_font_family = "Cascadia Code".into();
    let saved = toml::to_string(&settings).unwrap();
    let mut restored: Settings = toml::from_str(&saved).unwrap();
    assert_eq!(restored.font_family, "微软雅黑");
    assert_eq!(restored.monospace_font_family, "Cascadia Code");
    restored.font_family.clear();
    let reset: Settings = toml::from_str(&toml::to_string(&restored).unwrap()).unwrap();
    assert_eq!(reset.font_family, "");
    assert_eq!(reset.monospace_font_family, "Cascadia Code");
}
