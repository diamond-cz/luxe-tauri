import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type { Isp7sAeVisual } from "@/types/isp7s";

const DEFAULT: Isp7sAeVisual = {
  picker_ratios:              [40, 60],
  split_mode:                 false,
  split_ratio:                0.7,
  split_cards_on_left:        true,
  image_splitter_ratio:       0.5,
  image_splitter_orientation: "V",
  image_inner_ratios:         [],
  preview_mode:               "chart_map",
  tone_preview_mode:          "chart_map",
  workspace_column_ratios:    [67, 33],
  workspace_details_ratio:    42,
  table_collapsed:            false,
  table_header_ratios:        [24, 18, 58],
  chart_main_t_card_order:     ["mainThd", "mtwv", "mainTarget"],
  chart_main_t_card_collapsed: [],
  chart_hs_card_order:         ["hsTarget", "hsY", "hsWeight", "hsBright", "hsMiddle", "hsDark"],
  chart_hs_card_collapsed:     [],
  chart_hs_y_histogram_collapsed: false,
  chart_hs_area_layout:        "auto",
  chart_ns_card_order:         ["nsTarget", "nsProb", "nsNorT", "nsBT", "nsDT"],
  chart_ns_card_collapsed:     [],
  chart_face_card_collapsed:   [],
  chart_face_heatmap_modes:    {},
  chart_face_sync_modes:       {},
  chart_face_flt_exif_use_parameter_fdsz_ra: false,
  chart_main_t_mid_chart_mode: "thd",
  chart_main_t_mid_chart_source: "mid",
  chart_main_t_mid_readout_mode: "value",
  chart_map_tab:              "CAE",
  tone_chart_map_tab:         "LTM",
  tone_lce_curve_ratio:       50,
  tone_lce_formula_collapsed: [],
  image_table_kind_filter:    "all",
  tone_image_table_kind_filter: "all",
};

function withoutRemovedImageInfo(next: Isp7sAeVisual): Isp7sAeVisual {
  const oldRatios = next.workspace_column_ratios;
  const sourceRatio = oldRatios.at(-1);
  const sourceSize = sourceRatio !== undefined && Number.isFinite(sourceRatio)
    ? Math.min(70, Math.max(24, sourceRatio)) : 33;
  const curveRatio = next.tone_lce_curve_ratio;
  return {
    ...next,
    chart_map_tab: next.chart_map_tab === "Touch" ? "ParamID" : next.chart_map_tab === "ABL" ? "CAE" : next.chart_map_tab,
    workspace_column_ratios: [100 - sourceSize, sourceSize],
    tone_lce_curve_ratio: typeof curveRatio === "number" && Number.isFinite(curveRatio)
      ? Math.min(75, Math.max(25, curveRatio)) : 50,
  };
}

interface VisualState {
  visual: Isp7sAeVisual;
  selectionSyncEnabled: boolean;
  toggleToneLceFormula: (card: "curve" | "targetWeight" | "target") => void;
  setVisual: (next: Partial<Isp7sAeVisual>) => void;
  patch:     (patch: Partial<Isp7sAeVisual>) => void;
  setSelectionSyncEnabled: (enabled: boolean) => void;
}

export const useIsp7sVisualStore = create<VisualState>()(
  immer((set) => ({
    visual: DEFAULT,
    selectionSyncEnabled: true,
    toggleToneLceFormula: (card) => set((s) => {
      const collapsed = s.visual.tone_lce_formula_collapsed ??= [];
      const index = collapsed.indexOf(card);
      if (index < 0) collapsed.push(card);
      else collapsed.splice(index, 1);
    }),
    setVisual: (next) => set((s) => {
      // Merge defaults with whatever came from state.toml so newly-added
      // fields (e.g. after a schema bump) always have a sane value.
      s.visual = withoutRemovedImageInfo({ ...DEFAULT, ...next });
    }),
    patch: (patch) => set((s) => {
      s.visual = withoutRemovedImageInfo({ ...s.visual, ...patch });
    }),
    setSelectionSyncEnabled: (enabled) => set({ selectionSyncEnabled: enabled }),
  })),
);

export const DEFAULT_VISUAL = DEFAULT;
