import { useCallback, useEffect, useRef, useState } from "react";
import type { ImageEntry } from "@/ipc/imageScan";
import type { Isp7sAeVisual } from "@/types/isp7s";
import { CAE_AEDB_KEY, type CaeAxis, type SelectCaeImages } from "@/features/mtk/isp7s/ae/caeStatistics";
import { imageAeParamId } from "@/features/mtk/isp7s/ae/imageParamMatch";
import { useCaeStatistics } from "./useCaeStatistics";
import { Badge, Button, Dropdown, Option } from "@fluentui/react-components";
import { Code24Regular, DataHistogram24Regular, DataScatterRegular, LayoutColumnTwo24Regular, LayoutRowTwo24Regular, Square24Regular, TableSimple24Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { BRIGHT_TONE_THD_PATHS, BRIGHT_TONE_CTRL_THD_PATHS, BRIGHT_TONE_CTRL_THD_RECORDED_KEY,
  MIDDLE_TONE_THD_PATHS, DARK_TONE_THD_PATHS, MIDDLE_TONE_THD_EXIF_KEYS, DARK_TONE_THD_RECORDED_KEY,
  FACE_THD_PATHS, YELLOW_FT_PATHS, WHITE_FT_PATHS, BLACK_FT_PATHS, FACE_TUNING_EXIF_KEYS, brightToneNumber, brightToneReadouts,
  interpolateBrightToneThd, emptyFaceTuningTable, formatBrightToneResult, type BrightToneThdPaths } from "@/features/mtk/isp7s/ae/brightToneThd";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { FaceTableSaveButton } from "./chart/SourceTableSaveButton";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { useBrightToneThdTable } from "./useBrightToneThdTable";
import { MemoThdTable as ThdTable } from "./CaeThdTable";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { MAX_TONE_GAIN_PATH, DARK_TONE_MAX_GAIN_PATH, interpolateMaxToneGain } from "@/features/mtk/isp7s/ae/maxToneGain";
import { useMaxToneGain } from "./useMaxToneGain";

const numberText = (value: number) => Number.isFinite(value) ? String(value) : "—";
const thdSourcePaths = (paths: BrightToneThdPaths) => [paths.bv, paths.b2d, paths.values];
const FACE_TUNING_TITLES = ["Face THD", "Yellow FT", "White FT", "Black FT"] as const;

type CaeOptions = Pick<Isp7sAeVisual, "cae_vertical" | "cae_face_single" | "cae_face_index" | "chart_face_heatmap_modes">;
const caeModeKey = (title: string) => `CAE.${title}`;

export interface CaeToneThdPageProps {
  options?: CaeOptions;
  patchOptions?: (patch: (latest: CaeOptions) => Partial<CaeOptions>) => void;
  entries?: ImageEntry[];
  imageDataRevision?: number;
  selectedParamId?: number | null;
  currentImagePath?: string;
  selectedHeatmapPaths?: readonly string[];
  onSelectHeatmapImages?: SelectCaeImages;
  filePath: string;
  resolvePath: string | null;
  sourceRevision: number;
  sourcePending: boolean;
  sourceLoadError?: string | null;
  tomlData: Readonly<Record<string, string>>;
  imageDataPending: boolean;
  onSourceJump?: Isp7sSourceEditorBinding["onSourceJump"];
  sourceEditor?: Isp7sSourceEditorBinding | null;
}

/** Tone and Face Tuning tables share the bounded reader/model, never their data or results. */
export function CaeToneThdPage({ filePath, resolvePath, sourceRevision, sourcePending, sourceLoadError, tomlData, imageDataPending, onSourceJump, sourceEditor,
  options, patchOptions, entries, imageDataRevision = 0, selectedParamId, currentImagePath, selectedHeatmapPaths, onSelectHeatmapImages }: CaeToneThdPageProps) {
  const { t } = useTranslation();
  const [local, setLocal] = useState<CaeOptions>({ chart_face_heatmap_modes: {} });
  const view = options ?? local;
  const update = (patch: (latest: CaeOptions) => Partial<CaeOptions>) => {
    if (patchOptions) patchOptions(patch);
    else setLocal(previous => ({ ...previous, ...patch(previous) }));
  };
  const vertical = view.cae_vertical === true, faceSingle = view.cae_face_single === true;
  const faceIndex = Math.max(0, FACE_TUNING_TITLES.findIndex((_, index) => index === view.cae_face_index));
  const mode = (title: string) => view.chart_face_heatmap_modes?.[caeModeKey(title)];
  const enabled = ["Bright Tone", "Bright Tone Ctrl", "Middle Tone", "Dark Tone", ...FACE_TUNING_TITLES]
    .some(title => mode(title)?.enabled || mode(title)?.show_scatter);
  const imageId = imageDataPending ? null : imageAeParamId(tomlData[CAE_AEDB_KEY]);
  const cohortId = filePath && imageId !== null && selectedParamId === imageId ? imageId : null;
  const stats = useCaeStatistics(entries, imageDataRevision, cohortId, enabled, imageDataPending ? selectedParamId : null, currentImagePath);
  const liveStats = useRef({ points: stats.points, filePath, onSelectHeatmapImages, imageDataPending });
  liveStats.current = { points: stats.points, filePath, onSelectHeatmapImages, imageDataPending };
  const selectFromStats = useCallback<SelectCaeImages>((paths, options) => {
    if (!paths.length || !stats.points || liveStats.current.imageDataPending) return;
    void runSourceNavigation(() => {
      if (mounted.current && !liveStats.current.imageDataPending && stats.points === liveStats.current.points && filePath === liveStats.current.filePath) {
        liveStats.current.onSelectHeatmapImages?.(paths, options);
      }
    });
  }, [stats.points, filePath]);
  const selectImages = onSelectHeatmapImages ? selectFromStats : undefined;
  const hitLabel = useCallback((bv: number, axis: string, column: number, count: number) =>
    t("isp7s.cae.heatmap_cell", { bv, axis, column, count }), [t]);
  const [pendingCells, setPendingCells] = useState<Set<string>>(() => new Set());
  const mounted = useRef(true);
  const faceViewRequest = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; faceViewRequest.current++; }; }, []);
  const onPendingChange = useCallback((key: string, pending: boolean) => {
    if (!mounted.current) return;
    setPendingCells(previous => {
      if (previous.has(key) === pending) return previous;
      const next = new Set(previous); if (pending) next.add(key); else next.delete(key); return next;
    });
  }, []);
  const inputKey = (label: string) => `${filePath}:${sourceEditor?.sessionId ?? 0}:${label}`;
  const faceViewIdentity = `${inputKey("Face Tuning")}:${sourceEditor?.importRevision ?? 0}`;
  const latestFaceView = useRef(faceViewIdentity);
  if (latestFaceView.current !== faceViewIdentity) {
    latestFaceView.current = faceViewIdentity;
    faceViewRequest.current++;
  }
  const changeFaceView = (action: () => void) => {
    const ticket = ++faceViewRequest.current;
    void runSourceNavigation(() => {
      if (mounted.current && latestFaceView.current === faceViewIdentity && faceViewRequest.current === ticket) action();
    });
  };
  const toggleFaceView = () => changeFaceView(() => update(previous => ({ cae_face_single: !previous.cae_face_single })));
  const pendingCard = (label: string) => [...pendingCells].some(key => key.startsWith(`${inputKey(label)}:`));
  const bright = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_THD_PATHS, sourceEditor });
  const control = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_CTRL_THD_PATHS, sourceEditor });
  const middle = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: MIDDLE_TONE_THD_PATHS, sourceEditor });
  const dark = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: DARK_TONE_THD_PATHS, sourceEditor });
  const face = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: FACE_THD_PATHS, sourceEditor });
  const yellow = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: YELLOW_FT_PATHS, sourceEditor });
  const white = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: WHITE_FT_PATHS, sourceEditor });
  const black = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BLACK_FT_PATHS, sourceEditor });
  const maxToneGain = useMaxToneGain({ enabled: true, filePath, resolvePath, sourceRevision, pending: sourcePending, sourceEditor });
  const darkMaxToneGain = useMaxToneGain({ enabled: true, filePath, resolvePath, sourceRevision, pending: sourcePending, sourceEditor, gainPath: DARK_TONE_MAX_GAIN_PATH });
  const readouts = brightToneReadouts(tomlData, imageDataPending);
  const pendingCoordinate = (axis: CaeAxis) => stats.verifiedPending && currentImagePath
    ? stats.points?.[axis].find(point => point[2] === currentImagePath) : undefined;
  const knownB2d = pendingCoordinate("b2d"), knownB2m = pendingCoordinate("b2m"), knownM2d = pendingCoordinate("m2d");
  const image = { ...readouts, bv: (knownB2d ?? knownB2m ?? knownM2d)?.[0] ?? readouts.bv, b2d: knownB2d?.[1] ?? readouts.b2d };
  const readImage = (key: string) => imageDataPending ? NaN : brightToneNumber(tomlData[key]);
  const faceAxis = knownM2d?.[1] ?? readImage(FACE_TUNING_EXIF_KEYS.axis);
  const faceRecorded = readImage(FACE_TUNING_EXIF_KEYS.recorded);
  const faceCards = [
    { title: FACE_TUNING_TITLES[0], paths: FACE_THD_PATHS, state: face },
    { title: FACE_TUNING_TITLES[1], paths: YELLOW_FT_PATHS, state: yellow },
    { title: FACE_TUNING_TITLES[2], paths: WHITE_FT_PATHS, state: white },
    { title: FACE_TUNING_TITLES[3], paths: BLACK_FT_PATHS, state: black },
  ].map(card => {
    const error = sourceLoadError ? "isp7s.hs_thd.read_failed" : card.state.editing ? null : card.state.error;
    const table = error ? null : card.state.editing?.table ?? (sourcePending ? null : card.state.table);
    return { ...card, error, table, result: interpolateBrightToneThd(table, image.bv, faceAxis) };
  });
  const faceResult = faceCards[0].result;
  const gainResult = interpolateMaxToneGain(faceCards[faceIndex].table?.bv ?? [], maxToneGain.values, image.bv);
  const emptyFaceTable = !sourcePending && faceCards.some(card => card.state.empty && !card.error)
    ? emptyFaceTuningTable(faceCards[0].table) : null;
  const cards = [
    { title: "Bright Tone", label: "BT_THD", axisLabel: "B2D", axis: image.b2d, recorded: image.recorded,
      paths: BRIGHT_TONE_THD_PATHS, state: bright, sourceTitle: t("isp7s.hs_thd.source"), gain: null },
    { title: "Bright Tone Ctrl", label: "BTC_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(BRIGHT_TONE_CTRL_THD_RECORDED_KEY),
      paths: BRIGHT_TONE_CTRL_THD_PATHS, state: control, sourceTitle: t("isp7s.hs_thd.ctrl_source"), gain: null },
    { title: "Middle Tone", label: "MT_THD", axisLabel: "B2M", axis: knownB2m?.[1] ?? readImage(MIDDLE_TONE_THD_EXIF_KEYS.axis), recorded: readImage(MIDDLE_TONE_THD_EXIF_KEYS.recorded),
      paths: MIDDLE_TONE_THD_PATHS, state: middle, sourceTitle: t("isp7s.hs_thd.middle_source"), gain: { path: MAX_TONE_GAIN_PATH, state: maxToneGain } },
    { title: "Dark Tone", label: "DT_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(DARK_TONE_THD_RECORDED_KEY),
      paths: DARK_TONE_THD_PATHS, state: dark, sourceTitle: t("isp7s.hs_thd.dark_source"), gain: { path: DARK_TONE_MAX_GAIN_PATH, state: darkMaxToneGain } },
  ];
  const changeStatsMode = (patch: (latest: CaeOptions) => Partial<CaeOptions>) => {
    void runSourceNavigation(() => {
      if (mounted.current && latestFaceView.current === faceViewIdentity) update(patch);
    });
  };
  const statsButtons = (titles: readonly string[]) => (["enabled", "show_scatter"] as const).map(flag => {
    const label = t(flag === "enabled" ? "isp7s.cae.heatmap" : "isp7s.cae.scatter");
    const keys = titles.map(caeModeKey);
    const pressed = titles.every(title => Boolean(mode(title)?.[flag]));
    const heatEnabled = titles.some(title => Boolean(mode(title)?.enabled));
    return <Button key={flag} appearance="subtle" size="small" className="isp7s-thd-icon" disabled={!filePath} aria-pressed={pressed}
      data-source-input-barrier style={pressed ? { background: "var(--colorBrandBackground2)", color: "var(--colorBrandForeground1)" } : undefined}
      icon={flag === "enabled" ? <DataHistogram24Regular /> : <DataScatterRegular />}
      title={flag === "enabled" && heatEnabled ? t("isp7s.cae.heatmap_mode_hint") : label} aria-label={label}
      onClick={() => changeStatsMode(previous => {
        const modes = { ...previous.chart_face_heatmap_modes };
        const next = !keys.every(key => Boolean(modes[key]?.[flag]));
        for (const key of keys) modes[key] = { ...(modes[key] ?? { enabled: false, show_hit_counts: true }), [flag]: next };
        return { chart_face_heatmap_modes: modes };
      })}
      onContextMenu={flag === "enabled" && heatEnabled ? event => {
        event.preventDefault();
        changeStatsMode(previous => {
          const modes = { ...previous.chart_face_heatmap_modes };
          if (!keys.some(key => modes[key]?.enabled)) return {};
          const next = !keys.filter(key => modes[key]?.enabled).every(key => modes[key].show_hit_counts);
          for (const key of keys) modes[key] = { ...(modes[key] ?? { enabled: false }), show_hit_counts: next };
          return { chart_face_heatmap_modes: modes };
        });
      } : undefined} />;
  });
  const points = (axis: CaeAxis) => stats.points?.[axis];
  const heatmap = (title: string, axis: CaeAxis) => mode(title)?.enabled ? {
    heatmapPoints: points(axis), showHitCounts: mode(title)?.show_hit_counts ?? true, hitLabel, onSelectImages: selectImages,
  } : {};
  const scatter = (title: string, axis: CaeAxis) => mode(title)?.show_scatter && points(axis)?.length ? {
    scatterPoints: points(axis), currentImagePath, selectedHeatmapPaths, onScatterSelect: selectImages,
  } : {};
  const statsReadout = (title: string, axis: CaeAxis) => {
    const flags = mode(title);
    if (!flags?.enabled && !flags?.show_scatter) return null;
    const samples = points(axis);
    return <div role="status" className="isp7s-thd-message">
      {(imageDataPending && !stats.verifiedPending) || stats.loading ? t("isp7s.hs_thd.loading") : stats.id === null ? t("isp7s.cae.cohort_required")
        : stats.failed ? t("isp7s.cae.cohort_failed") : t("isp7s.cae.cohort_count", { id: stats.id, count: samples?.length ?? 0 })}
    </div>;
  };
  const actions = (title: string, sourceTitle: string, paths: string[], face = false, dirty = false) => <div className="isp7s-thd-actions">
    <FaceTableSaveButton key={filePath} dirty={dirty} onSave={sourceEditor?.onSave} className="isp7s-chart-card-action" />
    {statsButtons(face ? (faceSingle ? [FACE_TUNING_TITLES[faceIndex]] : FACE_TUNING_TITLES) : [title])}
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" disabled={!resolvePath || sourcePending || Boolean(sourceLoadError) || !onSourceJump}
      icon={<Code24Regular />} title={sourceTitle} aria-label={sourceTitle}
      onClick={() => onSourceJump?.(`CAE.${title}`, { paths, jump_to: "first", highlight: "ranges" })} />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon"
      icon={face ? faceSingle ? <Square24Regular /> : <TableSimple24Regular /> : vertical ? <LayoutRowTwo24Regular /> : <LayoutColumnTwo24Regular />}
      title={t(face ? "isp7s.face_tuning.layout" : "isp7s.hs_thd.layout")} aria-label={t(face ? "isp7s.face_tuning.layout" : "isp7s.hs_thd.layout")}
      data-source-input-barrier={face || undefined} aria-pressed={face ? faceSingle : vertical}
      onClick={() => face ? toggleFaceView() : update(previous => ({ cae_vertical: !previous.cae_vertical }))} />
  </div>;
  const renderCard = (card: (typeof cards)[number]) => {
    const { loading, error, editing } = card.state;
    const table = editing?.table ?? card.state.table;
    const visibleError = sourceLoadError ? "isp7s.hs_thd.read_failed" : editing ? null : error;
    const result = interpolateBrightToneThd(visibleError ? null : table, image.bv, card.axis);
    const gain = card.gain;
    const axis = card.axisLabel === "B2M" ? "b2m" : "b2d";
    const cardGainResult = gain ? interpolateMaxToneGain(visibleError ? [] : table?.bv ?? [], gain.state.values, image.bv) : null;
    return <section key={card.title} className="isp7s-thd-card" aria-label={card.title} aria-busy={loading || Boolean(gain?.state.loading)}>
      <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
        <strong>{card.title}</strong>
        {actions(card.title, card.sourceTitle, [...thdSourcePaths(card.paths), ...(gain ? [gain.path] : [])], false, Boolean(editing?.dirty || gain?.state.dirty || pendingCard(card.title)))}
      </header>
      <div className="isp7s-thd-summary">
        <strong>BV {numberText(image.bv)} / {card.axisLabel} {numberText(card.axis)}</strong>
        <span>{card.label}:<span className="isp7s-thd-recorded">{numberText(card.recorded)}</span>|<strong>{formatBrightToneResult(result.value)}</strong></span>
      </div>
      {visibleError && <div className="isp7s-thd-message" role="alert">{t(visibleError, { bvPath: card.paths.bv, b2dPath: card.paths.b2d, valuePath: card.paths.values })}</div>}
      {table && !visibleError ? <ThdTable columns={table.b2d} rows={table.bv} values={table.values} rowLabel="BV" columnLabel={card.axisLabel} activeRows={result.rows} activeColumns={result.columns} editing={sourceLoadError ? null : editing} label={card.title} inputKey={inputKey(card.title)} onPendingChange={onPendingChange}
          compact={Boolean(gain)} {...heatmap(card.title, axis)} {...scatter(card.title, axis)}
          maxToneGain={gain ? { values: gain.state.values, activeRows: cardGainResult?.rows ?? [], editing: gain.state.editing } : undefined} />
        : !visibleError && <div className="isp7s-thd-message" role="status">{t(loading ? "isp7s.hs_thd.loading" : "isp7s.ae_select_directory")}</div>}
      {statsReadout(card.title, axis)}
      <div className="isp7s-thd-message" role="note">
        {cardGainResult && <strong className="isp7s-max-tone-gain-result">{t("isp7s.cae.max_gain_result", { value: formatBrightToneResult(cardGainResult.value) })}</strong>}
        {gain?.state.error && <span role="alert" className="isp7s-max-tone-gain-error">{t("isp7s.face_tuning.max_tone_gain_failed", { path: gain.path })}</span>}
        {t(sourceEditor ? "isp7s.cae.edit_hint" : "isp7s.hs_thd.read_only")}
      </div>
    </section>;
  };
  return <div className="isp7s-thd-viewport" data-isp7s-chart-scroll="true">
    <div className="isp7s-thd-cards" data-vertical={vertical ? "true" : undefined}>
      {cards.map(card => renderCard(card))}
      <section className="isp7s-thd-card isp7s-face-tuning-card" aria-label="Face Tuning" aria-busy={faceCards.some(card => card.state.loading) || faceSingle && maxToneGain.loading}>
        <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
          <div className="isp7s-thd-title">
            <strong>Face Tuning</strong>
            {faceSingle && <Dropdown className="isp7s-face-tuning-select" appearance="filled-darker" size="small"
              style={{ minWidth: 76, width: 76, borderRadius: "var(--borderRadiusCircular)", background: "var(--colorBrandBackground2)" }} aria-label={t("isp7s.face_tuning.select")}
              title={`idx${faceIndex} · ${FACE_TUNING_TITLES[faceIndex]}`} value={`idx${faceIndex}`} selectedOptions={[String(faceIndex)]}
              onOptionSelect={(_, data) => {
                if (!FACE_TUNING_TITLES.some((_, index) => String(index) === data.optionValue)) return;
                const nextIndex = Number(data.optionValue);
                if (nextIndex !== faceIndex) changeFaceView(() => update(() => ({ cae_face_index: nextIndex })));
              }}>
              {FACE_TUNING_TITLES.map((title, index) => <Option key={index} value={String(index)} text={`idx${index}`} data-source-input-barrier>
                {`idx${index} · ${title}`}
              </Option>)}
            </Dropdown>}
          </div>
          {actions("Face Tuning", t("isp7s.face_tuning.source_all"), [...faceCards.flatMap(card => thdSourcePaths(card.paths)), ...(faceSingle ? [MAX_TONE_GAIN_PATH] : [])], true,
            maxToneGain.dirty || faceCards.some(card => card.state.editing?.dirty || pendingCard(card.title)))}
        </header>
        <div className="isp7s-thd-summary">
          <strong>BV {numberText(image.bv)} / M2D {numberText(faceAxis)}</strong>
          <span>FT_THD:<span className="isp7s-thd-recorded">{numberText(faceRecorded)}</span>|<strong>{formatBrightToneResult(faceResult.value)}</strong></span>
        </div>
        <div className="isp7s-face-tuning-tables" data-single={faceSingle ? "true" : undefined}>
          <div className="isp7s-face-tuning-grid" data-single={faceSingle ? "true" : undefined}>
            {faceCards.map((card, index) => {
              if (faceSingle && index !== faceIndex) return null;
              const displayTable = card.table ?? (index > 0 && card.state.empty && !card.error ? emptyFaceTable : null);
              return <section key={card.title} className="isp7s-thd-card isp7s-ft-card" aria-label={card.title} aria-busy={card.state.loading}
                data-edge-bottom={!faceSingle && index >= 2 ? "true" : undefined}>
                <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
                  <div className="isp7s-thd-title"><strong>{card.title}</strong><Badge appearance="tint" size="small">idx{index}</Badge></div>
                  <strong className="isp7s-thd-result" title={t(card.state.empty && !card.error ? "isp7s.face_tuning.empty" : "isp7s.face_tuning.interpolated")}>{formatBrightToneResult(card.result.value)}</strong>
                </header>
                {card.error && <div className="isp7s-thd-message" role="alert">{t(card.error, { bvPath: card.paths.bv, b2dPath: card.paths.b2d, valuePath: card.paths.values })}</div>}
                {displayTable ? <ThdTable columns={displayTable.b2d} rows={displayTable.bv} values={displayTable.values} rowLabel="BV" columnLabel="M2D" activeRows={card.result.rows} activeColumns={card.result.columns} placeholder={!card.table} editing={card.error ? null : card.state.editing} label={`Face Tuning.${card.title}`} inputKey={inputKey(card.title)} onPendingChange={onPendingChange}
                    {...heatmap(card.title, "m2d")} {...scatter(card.title, "m2d")}
                    maxToneGain={faceSingle ? { values: maxToneGain.values, activeRows: gainResult.rows, editing: maxToneGain.editing } : undefined} />
                  : !card.error && <div className="isp7s-thd-message" role="status">{t(card.state.loading ? "isp7s.hs_thd.loading" : "isp7s.ae_select_directory")}</div>}
                {statsReadout(card.title, "m2d")}
              </section>;
            })}
          </div>
        </div>
        <div className="isp7s-thd-message" role="note">{faceSingle ? <>
          <strong className="isp7s-max-tone-gain-result">MaxToneGain: {formatBrightToneResult(gainResult.value)}</strong>
          {maxToneGain.error && <span role="alert" className="isp7s-max-tone-gain-error">{t("isp7s.face_tuning.max_tone_gain_failed", { path: MAX_TONE_GAIN_PATH })}</span>}
          <span>{t(sourceEditor ? "isp7s.cae.face_edit_hint" : "isp7s.face_tuning.read_only")}</span>
        </> : t(sourceEditor ? "isp7s.cae.face_edit_hint" : "isp7s.face_tuning.read_only")}</div>
      </section>
    </div>
  </div>;
}
