//! ISP7S-only mutations of the existing single StateStore.
use super::{state_file::StateStore, state_schema::ImageTableModeColumns};
use crate::error::{AppError, AppResult};
use std::sync::Arc;

impl StateStore {
    pub fn save_isp7s_image_table_mode(
        self: &Arc<Self>,
        mode: &str,
        value: ImageTableModeColumns,
        legacy_other: ImageTableModeColumns,
    ) -> AppResult<()> {
        if mode != "isp7s" && mode != "tone" {
            return Err(AppError::Other(format!(
                "invalid ISP7S image table mode: {mode}"
            )));
        }
        let mut root = self.root.write();
        let columns = root.isp7s_image_table_columns.get_or_insert_with(|| {
            let mut columns = super::isp7s_visual::Isp7sImageTableColumns::default();
            if mode == "isp7s" {
                columns.tone = legacy_other;
            } else {
                columns.isp7s = legacy_other;
            }
            columns
        });
        match mode {
            "isp7s" => columns.isp7s = value,
            "tone" => columns.tone = value,
            _ => unreachable!(),
        }
        Ok(())
    }
}
