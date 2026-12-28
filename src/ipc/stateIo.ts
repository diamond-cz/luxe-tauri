import { call } from "./client";
import type {
  AvailRect,
  SavedGeom,
  StateRoot,
  ImageTableModeColumns,
  TargetGeom,
} from "@/types/ipc";

/* -------- state.toml -------- */

export const loadState = () =>
  call<StateRoot>("load_state");

let stateWrites: Promise<void> = Promise.resolve();

export const saveStateSection = (section: string, value: unknown) => {
  const pending = stateWrites.catch(() => {}).then(() =>
    call<void>("save_state_section", { section, value }));
  stateWrites = pending;
  return pending;
};

export const saveImageTableMode = (mode: "isp6s" | "tone", value: ImageTableModeColumns, legacyOther: ImageTableModeColumns) => {
  const pending = stateWrites.catch(() => {}).then(() =>
    call<void>("save_image_table_mode", { mode, value, legacyOther }));
  stateWrites = pending;
  return pending;
};

export const saveIsp7sImageTableMode = (mode: "isp7s" | "tone", value: ImageTableModeColumns, legacyOther: ImageTableModeColumns) => {
  const pending = stateWrites.catch(() => {}).then(() =>
    call<void>("save_isp7s_image_table_mode", { mode, value, legacyOther }));
  stateWrites = pending;
  return pending;
};

export const flushStateNow = () => {
  const pending = stateWrites.then(() => call<void>("flush_state_now"));
  stateWrites = pending;
  return pending;
};

/* -------- window geometry -------- */

export const computeAdaptiveGeometry = (saved: SavedGeom, avail: AvailRect) =>
  call<TargetGeom>("compute_adaptive_geometry", { saved, avail });

export const currentAvailRect = () =>
  call<AvailRect>("current_avail_rect");

export const applyWindowGeometry = (geom: TargetGeom) =>
  call<void>("apply_window_geometry", { geom });

export const saveWindowGeometry = () =>
  call<void>("save_window_geometry");
