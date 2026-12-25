import { call } from "@/ipc/client";
import { runSourceExit, runSourceNavigation } from "@/services/sourceTransitions";
import { sourceInputEpoch, assertSourceInputsSettled, SourceInputBlocked } from "@/features/source/inputBuffers";
import type { Shortcuts, Settings, SystemFont } from "@/types/ipc";
import { flushStateNow, saveStateSection } from "./stateIo";

/* ---- locales ---- */
export const getAllLocaleBundles = () =>
  call<Record<string, Record<string, string>>>("get_all_locale_bundles");

export const getLocaleBundle = (locale: string) =>
  call<Record<string, string>>("get_locale_bundle", { locale });

/* ---- poetry ---- */
export const fetchPoetry = () =>
  call<string>("fetch_poetry");

/* ---- shortcuts ---- */
export const updateShortcuts = (map: Shortcuts) =>
  call<void>("update_shortcuts", { map });

export const pauseShortcuts = () =>
  call<void>("pause_shortcuts");

export const resumeShortcuts = () =>
  call<void>("resume_shortcuts");

/* ---- close behaviour ---- */
export type CloseDecision = "ask" | "tray" | "quit";

export const resolveCloseDecision = () =>
  call<CloseDecision>("resolve_close_decision");

export const hideMainWindow = async () => {
  if (!await runSourceNavigation(() => {})) throw new SourceInputBlocked("invalid_input");
  const epoch = sourceInputEpoch();
  assertSourceInputsSettled();
  await flushStateNow();
  assertSourceInputsSettled();
  if (sourceInputEpoch() !== epoch) throw new SourceInputBlocked("changed_during_flush");
  await call<void>("hide_main_window");
};

export const showMainWindow = () =>
  call<void>("show_main_window");

export const quitApp = () => runSourceExit(flushStateNow, () => call<void>("quit_app"));
export const restartApp = () => runSourceExit(flushStateNow, () => call<void>("restart_app"));

/* ---- settings convenience ---- */
export const saveSettings = (next: Settings) =>
  saveStateSection("settings", next);

export const listSystemFonts = () =>
  call<SystemFont[]>("list_system_fonts");

/* ---- fs helpers ---- */
export const getConfigDir = () =>
  call<string>("get_config_dir");

export const openPath = (path: string) =>
  call<void>("open_path", { path });

export const openUrl = (url: string) =>
  call<void>("open_url", { url });

export const isDir = (path: string) =>
  call<boolean>("is_dir", { path });

export const isFile = (path: string) =>
  call<boolean>("is_file", { path });

export const ensureDirectory = (path: string) =>
  call<string>("ensure_directory", { path });

export const resolveDroppedPath = (path: string) =>
  call<string>("resolve_dropped_path", { path });
