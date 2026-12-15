use crate::error::{AppError, AppResult};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct SystemFont {
    pub family: String,
    pub fixed_width: bool,
}

#[tauri::command]
pub async fn list_system_fonts() -> AppResult<Vec<SystemFont>> {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(enumerate_windows_fonts)
            .await
            .map_err(|error| AppError::Other(format!("font enumeration failed: {error}")))?
    }
    #[cfg(not(windows))]
    {
        Err(AppError::Other(
            "System font enumeration requires Windows".into(),
        ))
    }
}

#[cfg(windows)]
fn enumerate_windows_fonts() -> AppResult<Vec<SystemFont>> {
    use std::collections::BTreeMap;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, EnumFontFamiliesExW, DEFAULT_CHARSET, LOGFONTW,
        TMPF_FIXED_PITCH,
    };

    unsafe extern "system" fn collect_font(
        font: *const LOGFONTW,
        metrics: *const windows::Win32::Graphics::Gdi::TEXTMETRICW,
        _font_type: u32,
        context: windows::Win32::Foundation::LPARAM,
    ) -> i32 {
        if font.is_null() || metrics.is_null() || context.0 == 0 {
            return 1;
        }
        let font_name = unsafe { &(*font).lfFaceName };
        let end = font_name
            .iter()
            .position(|unit| *unit == 0)
            .unwrap_or(font_name.len());
        let family = String::from_utf16_lossy(&font_name[..end]);
        if family.is_empty() || family.starts_with('@') {
            return 1;
        }
        // Windows defines TMPF_FIXED_PITCH inversely: zero means fixed pitch.
        let fixed_width = unsafe { (*metrics).tmPitchAndFamily.0 & TMPF_FIXED_PITCH.0 == 0 };
        let fonts = unsafe { &mut *(context.0 as *mut BTreeMap<String, bool>) };
        // Only family names and pitch metadata are retained, bounded per request.
        if fonts.len() >= 4096 {
            return 0;
        }
        fonts
            .entry(family)
            .and_modify(|fixed| *fixed |= fixed_width)
            .or_insert(fixed_width);
        1
    }

    let mut fonts = BTreeMap::<String, bool>::new();
    unsafe {
        let hdc = CreateCompatibleDC(None);
        if hdc.0.is_null() {
            return Err(AppError::Other(
                "Cannot create a font enumeration device context".into(),
            ));
        }
        let mut query = LOGFONTW::default();
        query.lfCharSet = DEFAULT_CHARSET;
        EnumFontFamiliesExW(
            hdc,
            &query,
            Some(collect_font),
            windows::Win32::Foundation::LPARAM(&mut fonts as *mut _ as isize),
            0,
        );
        let _ = DeleteDC(hdc);
    }
    Ok(fonts
        .into_iter()
        .map(|(family, fixed_width)| SystemFont {
            family,
            fixed_width,
        })
        .collect())
}

#[cfg(test)]
mod tests {
    #[cfg(windows)]
    use super::enumerate_windows_fonts;

    #[test]
    #[cfg(windows)]
    fn system_enumeration_returns_unique_non_vertical_fonts_and_fixed_pitch_candidates() {
        let fonts = enumerate_windows_fonts().expect("enumerate Windows fonts");
        assert!(!fonts.is_empty());
        assert!(fonts.len() <= 4096);
        assert!(fonts
            .iter()
            .all(|font| !font.family.is_empty() && !font.family.starts_with('@')));
        assert!(fonts.windows(2).all(|pair| pair[0].family < pair[1].family));
        assert!(fonts.iter().any(|font| font.fixed_width));
    }
}
