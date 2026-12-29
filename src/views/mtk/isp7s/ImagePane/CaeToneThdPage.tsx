import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, Button } from "@fluentui/react-components";
import { Code24Regular, DataHistogram24Regular, LayoutColumnTwo24Regular, LayoutRowTwo24Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { BRIGHT_TONE_THD_PATHS, BRIGHT_TONE_CTRL_THD_PATHS, BRIGHT_TONE_CTRL_THD_RECORDED_KEY,
  MIDDLE_TONE_THD_PATHS, DARK_TONE_THD_PATHS, MIDDLE_TONE_THD_EXIF_KEYS, DARK_TONE_THD_RECORDED_KEY,
  FACE_THD_PATHS, YELLOW_FT_PATHS, WHITE_FT_PATHS, BLACK_FT_PATHS, FACE_TUNING_EXIF_KEYS, brightToneNumber, brightToneReadouts,
  interpolateBrightToneThd, emptyFaceTuningTable, formatBrightToneResult, type BrightToneThdPaths } from "@/features/mtk/isp7s/ae/brightToneThd";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { FaceTableSaveButton } from "./chart/SourceTableSaveButton";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { useBrightToneThdTable } from "./useBrightToneThdTable";
import { ThdTable } from "./CaeThdTable";

const numberText = (value: number) => Number.isFinite(value) ? String(value) : "—";
const thdSourcePaths = (paths: BrightToneThdPaths) => [paths.bv, paths.b2d, paths.values];
const FACE_TUNING_TITLES = ["Face THD", "Yellow FT", "White FT", "Black FT"] as const;

export interface CaeToneThdPageProps {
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
export function CaeToneThdPage({ filePath, resolvePath, sourceRevision, sourcePending, sourceLoadError, tomlData, imageDataPending, onSourceJump, sourceEditor }: CaeToneThdPageProps) {
  const { t } = useTranslation();
  const [vertical, setVertical] = useState(false);
  const [faceVertical, setFaceVertical] = useState(false);
  const [pendingCells, setPendingCells] = useState<Set<string>>(() => new Set());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const onPendingChange = useCallback((key: string, pending: boolean) => {
    if (!mounted.current) return;
    setPendingCells(previous => {
      if (previous.has(key) === pending) return previous;
      const next = new Set(previous); if (pending) next.add(key); else next.delete(key); return next;
    });
  }, []);
  const inputKey = (label: string) => `${filePath}:${sourceEditor?.sessionId ?? 0}:${label}`;
  const pendingCard = (label: string) => [...pendingCells].some(key => key.startsWith(`${inputKey(label)}:`));
  const bright = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_THD_PATHS, sourceEditor });
  const control = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BRIGHT_TONE_CTRL_THD_PATHS, sourceEditor });
  const middle = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: MIDDLE_TONE_THD_PATHS, sourceEditor });
  const dark = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: DARK_TONE_THD_PATHS, sourceEditor });
  const face = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: FACE_THD_PATHS, sourceEditor });
  const yellow = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: YELLOW_FT_PATHS, sourceEditor });
  const white = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: WHITE_FT_PATHS, sourceEditor });
  const black = useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending: sourcePending, paths: BLACK_FT_PATHS, sourceEditor });
  const image = brightToneReadouts(tomlData, imageDataPending);
  const readImage = (key: string) => imageDataPending ? NaN : brightToneNumber(tomlData[key]);
  const faceAxis = readImage(FACE_TUNING_EXIF_KEYS.axis);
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
  const emptyFaceTable = !sourcePending && faceCards.some(card => card.state.empty && !card.error)
    ? emptyFaceTuningTable(faceCards[0].table) : null;
  const cards = [
    { title: "Bright Tone", label: "BT_THD", axisLabel: "B2D", axis: image.b2d, recorded: image.recorded,
      paths: BRIGHT_TONE_THD_PATHS, state: bright, sourceTitle: t("isp7s.hs_thd.source") },
    { title: "Bright Tone Ctrl", label: "BTC_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(BRIGHT_TONE_CTRL_THD_RECORDED_KEY),
      paths: BRIGHT_TONE_CTRL_THD_PATHS, state: control, sourceTitle: t("isp7s.hs_thd.ctrl_source") },
    { title: "Middle Tone", label: "MT_THD", axisLabel: "B2M", axis: readImage(MIDDLE_TONE_THD_EXIF_KEYS.axis), recorded: readImage(MIDDLE_TONE_THD_EXIF_KEYS.recorded),
      paths: MIDDLE_TONE_THD_PATHS, state: middle, sourceTitle: t("isp7s.hs_thd.middle_source") },
    { title: "Dark Tone", label: "DT_THD", axisLabel: "B2D", axis: image.b2d, recorded: readImage(DARK_TONE_THD_RECORDED_KEY),
      paths: DARK_TONE_THD_PATHS, state: dark, sourceTitle: t("isp7s.hs_thd.dark_source") },
  ];
  const actions = (title: string, sourceTitle: string, paths: string[], face = false, dirty = false) => <div className="isp7s-thd-actions">
    <FaceTableSaveButton key={filePath} dirty={dirty} onSave={sourceEditor?.onSave} className="isp7s-chart-card-action" />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" disabled icon={<DataHistogram24Regular />}
      title={t("isp7s.hs_thd.heatmap_pending")} aria-label={t("isp7s.hs_thd.heatmap_pending")} />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" disabled={!resolvePath || sourcePending || Boolean(sourceLoadError) || !onSourceJump}
      icon={<Code24Regular />} title={sourceTitle} aria-label={sourceTitle}
      onClick={() => onSourceJump?.(`CAE.${title}`, { paths, jump_to: "first", highlight: "ranges" })} />
    <Button appearance="subtle" size="small" className="isp7s-thd-icon" icon={(face ? faceVertical : vertical) ? <LayoutRowTwo24Regular /> : <LayoutColumnTwo24Regular />}
      title={t(face ? "isp7s.face_tuning.layout" : "isp7s.hs_thd.layout")} aria-label={t(face ? "isp7s.face_tuning.layout" : "isp7s.hs_thd.layout")}
      aria-pressed={face ? faceVertical : vertical} onClick={() => face ? setFaceVertical(value => !value) : setVertical(value => !value)} />
  </div>;
  const renderCard = (card: (typeof cards)[number]) => {
    const { loading, error, editing } = card.state;
    const table = editing?.table ?? card.state.table;
    const visibleError = sourceLoadError ? "isp7s.hs_thd.read_failed" : editing ? null : error;
    const result = interpolateBrightToneThd(visibleError ? null : table, image.bv, card.axis);
    return <section key={card.title} className="isp7s-thd-card" aria-label={card.title} aria-busy={loading}>
      <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
        <strong>{card.title}</strong>
        {actions(card.title, card.sourceTitle, thdSourcePaths(card.paths), false, Boolean(editing?.dirty || pendingCard(card.title)))}
      </header>
      <div className="isp7s-thd-summary">
        <strong>BV {numberText(image.bv)} / {card.axisLabel} {numberText(card.axis)}</strong>
        <span>{card.label}:<span className="isp7s-thd-recorded">{numberText(card.recorded)}</span>|<strong>{formatBrightToneResult(result.value)}</strong></span>
      </div>
      {visibleError && <div className="isp7s-thd-message" role="alert">{t(visibleError, { bvPath: card.paths.bv, b2dPath: card.paths.b2d, valuePath: card.paths.values })}</div>}
      {table && !visibleError ? <ThdTable columns={table.b2d} rows={table.bv} values={table.values} rowLabel="BV" columnLabel={card.axisLabel} activeRows={result.rows} activeColumns={result.columns} editing={sourceLoadError ? null : editing} label={card.title} inputKey={inputKey(card.title)} onPendingChange={onPendingChange} />
        : !visibleError && <div className="isp7s-thd-message" role="status">{t(loading ? "isp7s.hs_thd.loading" : "isp7s.ae_select_directory")}</div>}
      <div className="isp7s-thd-message" role="note">{t(sourceEditor ? "isp7s.cae.edit_hint" : "isp7s.hs_thd.read_only")}</div>
    </section>;
  };
  return <div className="isp7s-thd-viewport" data-isp7s-chart-scroll="true">
    <div className="isp7s-thd-cards" data-vertical={vertical ? "true" : undefined}>
      {cards.map(card => renderCard(card))}
      <section className="isp7s-thd-card isp7s-face-tuning-card" aria-label="Face Tuning" aria-busy={faceCards.some(card => card.state.loading)}>
        <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
          <strong>Face Tuning</strong>
          {actions("Face Tuning", t("isp7s.face_tuning.source_all"), faceCards.flatMap(card => thdSourcePaths(card.paths)), true, faceCards.some(card => card.state.editing?.dirty || pendingCard(card.title)))}
        </header>
        <div className="isp7s-thd-summary">
          <strong>BV {numberText(image.bv)} / M2D {numberText(faceAxis)}</strong>
          <span>FT_THD:<span className="isp7s-thd-recorded">{numberText(faceRecorded)}</span>|<strong>{formatBrightToneResult(faceResult.value)}</strong></span>
        </div>
        <div className="isp7s-face-tuning-tables">
          <div className="isp7s-thd-cards" data-vertical={faceVertical ? "true" : undefined}>
            {faceCards.map((card, index) => {
              const displayTable = card.table ?? (index > 0 && card.state.empty && !card.error ? emptyFaceTable : null);
              return <section key={card.title} className="isp7s-thd-card isp7s-ft-card" aria-label={card.title} aria-busy={card.state.loading}>
                <header className="isp7s-thd-header" style={{ background: metricHeaderBackground }}>
                  <div className="isp7s-thd-title"><strong>{card.title}</strong><Badge appearance="tint" size="small">idx{index}</Badge></div>
                  <strong className="isp7s-thd-result" title={t("isp7s.face_tuning.interpolated")}>{formatBrightToneResult(card.result.value)}</strong>
                </header>
                {card.error && <div className="isp7s-thd-message" role="alert">{t(card.error, { bvPath: card.paths.bv, b2dPath: card.paths.b2d, valuePath: card.paths.values })}</div>}
                {displayTable ? <ThdTable columns={displayTable.b2d} rows={displayTable.bv} values={displayTable.values} rowLabel="BV" columnLabel="M2D" activeRows={card.result.rows} activeColumns={card.result.columns} placeholder={!card.table} editing={card.error ? null : card.state.editing} label={`Face Tuning.${card.title}`} inputKey={inputKey(card.title)} onPendingChange={onPendingChange} />
                  : !card.error && <div className="isp7s-thd-message" role="status">{t(card.state.loading ? "isp7s.hs_thd.loading" : "isp7s.ae_select_directory")}</div>}
                <div className="isp7s-thd-message" role="note">{t(card.state.empty && !card.error ? "isp7s.face_tuning.empty" : sourceEditor ? "isp7s.cae.edit_hint" : "isp7s.hs_thd.read_only")}</div>
              </section>;
            })}
          </div>
        </div>
        <div className="isp7s-thd-message" role="note">{t(sourceEditor ? "isp7s.cae.face_edit_hint" : "isp7s.face_tuning.read_only")}</div>
      </section>
    </div>
  </div>;
}
