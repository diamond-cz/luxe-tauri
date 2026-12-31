pub mod commands;
pub mod config;
pub mod cpp_parser;
pub mod document_files;
pub mod error;
pub mod events;
pub mod image_scan;
pub mod image_sync;
mod memory_trim;
pub mod poetry;
pub mod shortcuts;
pub mod source_text;
pub mod state;
mod telemetry;
pub mod tray;
pub mod window_geom;
mod webview_lifecycle;

use std::sync::Arc;

use tauri::{Manager, RunEvent};

use crate::config::LocaleCatalog;
use crate::shortcuts::{make_registry, Registry};
use crate::state::{AppState, StateRuntime};

#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,luxe_tauri_lib=debug".into()),
        )
        .with_target(false)
        .init();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let handle = app.handle();

            // Force window icon at runtime so dev builds reliably show the
            // updated logo in the Windows class icon (taskbar / Alt+Tab) —
            // `cargo run --no-default-features` skips the bundle/winres step
            // that normally embeds the Win32 resource icon for release builds.
            if let Some(win) = handle.get_webview_window("main") {
                if let Ok(img) = tauri::image::Image::from_bytes(
                    include_bytes!("../icons/icon.png"),
                ) {
                    let _ = win.set_icon(img);
                }
            }

            // Persistent state.
            let store = AppState::load_store(handle).expect("state.toml load failed");
            let initial_shortcuts = store.snapshot().shortcuts.clone();
            app.manage(AppState::new(store));
            commands::telemetry_cmds::setup(handle);

            let image_sync = crate::image_sync::ImageSyncHub::default();
            app.manage(image_sync.clone());
            crate::image_sync::start(app.handle().clone(), image_sync);

            // i18n catalog (all five supported locales loaded eagerly — total <200 KB).
            let catalog = LocaleCatalog::load(handle).unwrap_or_default();
            app.manage(catalog);

            // Global shortcut registry. Per-shortcut handlers are attached at
            // registration time (no separate central dispatcher needed).
            let registry: Registry = make_registry();
            app.manage(Arc::clone(&registry));
            let map = crate::shortcuts::ShortcutMap {
                home:     initial_shortcuts.home,
                exit:     initial_shortcuts.exit,
                poetry:   initial_shortcuts.poetry,
            };
            if let Err(err) = shortcuts::apply_map(handle, &registry, &map) {
                tracing::warn!(%err, "initial shortcut registration failed");
            }

            // System tray.
            if let Err(err) = tray::install(handle) {
                tracing::warn!(%err, "tray install failed");
            }

            #[cfg(debug_assertions)]
            if let Some(win) = handle.get_webview_window("main") {
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(std::time::Duration::from_secs(5)).await;
                    if matches!(win.is_visible(), Ok(false)) {
                        tracing::error!(url = ?win.url(), "development window did not finish frontend bootstrap");
                        if let Err(err) = win.show() {
                            tracing::error!(%err, "failed to reveal development window");
                        }
                    }
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::state_cmds::load_state,
            commands::telemetry_cmds::telemetry_status,
            commands::telemetry_cmds::telemetry_set_preferences,
            commands::state_cmds::save_state_section,
            commands::state_cmds::save_image_table_mode,
            commands::state_cmds::flush_state_now,
            commands::font_cmds::list_system_fonts,
            commands::window_cmds::compute_adaptive_geometry,
            commands::window_cmds::current_avail_rect,
            commands::window_cmds::apply_window_geometry,
            commands::window_cmds::save_window_geometry,
            commands::i18n_cmds::list_locales,
            commands::i18n_cmds::get_locale_bundle,
            commands::i18n_cmds::get_all_locale_bundles,
            commands::i18n_cmds::announce_locale_changed,
            commands::poetry_cmds::fetch_poetry,
            commands::shortcut_cmds::update_shortcuts,
            commands::shortcut_cmds::pause_shortcuts,
            commands::shortcut_cmds::resume_shortcuts,
            commands::close_cmds::resolve_close_decision,
            commands::close_cmds::hide_main_window,
            commands::close_cmds::show_main_window,
            commands::close_cmds::quit_app,
            commands::close_cmds::restart_app,
            commands::fs_cmds::get_config_dir,
            commands::fs_cmds::open_path,
            commands::fs_cmds::open_url,
            commands::fs_cmds::is_dir,
            commands::fs_cmds::is_file,
            commands::fs_cmds::ensure_directory,
            commands::fs_cmds::resolve_dropped_path,
            commands::cpp_cmds::parse_cpp_file,
            commands::cpp_cmds::parse_source_snapshot,
            commands::cpp_cmds::release_source_snapshot,
            commands::cpp_cmds::cpp_get_fields_at_path,
            commands::cpp_cmds::cpp_get_values_at_path,
            commands::cpp_cmds::cpp_get_node_at_path,
            commands::cpp_cmds::cpp_search_by_comment,
            commands::cpp_cmds::cpp_search_by_value,
            commands::cpp_cmds::cpp_get_fields_by_line,
            commands::cpp_cmds::cpp_get_fields_in_range,
            commands::cpp_cmds::cpp_get_section_names,
            commands::cpp_cmds::cpp_clear_cache,
            commands::cpp_cmds::cpp_resolve_card_source,
            commands::cpp_cmds::get_isp6s_schema,
            commands::isp7s_cmds::get_isp7s_schema,
            commands::isp7s_cmds::scan_isp7s_ae_directory,
            commands::isp7s_cmds::save_isp7s_image_table_mode,
            commands::cpp_cmds::get_normal_table_schema,
            commands::cpp_cmds::get_face_table_schema,
            commands::image_cmds::scan_image_dir,
            commands::image_cmds::parse_image_exif,
            commands::image_cmds::prepare_image_metadata,
            commands::image_cmds::replace_image_metadata,
            commands::image_cmds::load_image_toml,
            commands::image_cmds::load_image_toml_sections,
            commands::image_cmds::load_image_exif,
            commands::image_cmds::load_image_toml_batch,
            commands::image_cmds::load_image_toml_fields_batch,
            commands::image_cmds::load_image_thumbnail_batch,
            commands::image_cmds::load_image_preview,
            commands::image_cmds::load_image_hover_preview,
            commands::image_sync_cmds::publish_image_selection,
            commands::image_sync_cmds::complete_image_sync_selection,
            commands::text_cmds::resolve_document_file,
            commands::text_cmds::open_document_file,
            commands::text_cmds::refresh_document_file,
            commands::text_cmds::save_document_file,
            commands::text_cmds::release_document_file,
            commands::text_cmds::prepare_document_copy,
            commands::text_cmds::save_document_copy,
            commands::text_cmds::read_text_file,
            commands::text_cmds::write_temp_text_file,
            commands::text_cmds::write_text_file,
            memory_trim::trim_memory,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    let mut exit = webview_lifecycle::WebviewExit::default();
    app.run(move |app_handle, event| {
        if let RunEvent::ExitRequested { code, api, .. } = event {
            if let Some(state) = app_handle.try_state::<AppState>() {
                let runtime: Arc<StateRuntime> = Arc::clone(&state.state_runtime);
                let rt = tauri::async_runtime::handle();
                let _ = rt.block_on(async move { runtime.flush_now().await });
            }
            if !exit.allow_exit(app_handle, code, false) {
                api.prevent_exit();
            }
        }
    });
}
