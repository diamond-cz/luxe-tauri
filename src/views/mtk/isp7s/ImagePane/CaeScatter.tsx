import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  CAE_PLOT_HEIGHT, CAE_PLOT_WIDTH, caeScatter, caeScatterNeighbor, caeScatterPick,
  type CaePoint, type CaeScatterBucket, type CaeTableAxes, type SelectCaeImages,
} from "@/features/mtk/isp7s/ae/caeStatistics";
import { formatComputedNumber } from "@/features/mtk/isp7s/ae/targetCalculations";

interface Props {
  points: readonly CaePoint[];
  label: string;
  axis: string;
  table: CaeTableAxes;
  currentImagePath?: string;
  selectedPaths?: readonly string[];
  onSelectImages?: SelectCaeImages;
}

const scatterDot = ({ x, y }: CaeScatterBucket) => `M${x} ${y}h.01`;

type ScatterFocus = {
  plot: readonly CaeScatterBucket[];
  bucket: CaeScatterBucket;
  keyboard: boolean;
  visibleStart: number;
  visibleEnd: number;
};

export function CaeScatter({ points, label, axis, table, currentImagePath, selectedPaths, onSelectImages }: Props) {
  const { t } = useTranslation();
  const plot = useMemo(() => caeScatter(points, table)?.buckets, [points, table.bv, table.b2d]);
  const selected = useMemo(() => new Set(selectedPaths), [selectedPaths]);
  const [focus, setFocus] = useState<ScatterFocus | null>(null);
  const active = focus?.plot === plot ? focus?.bucket : undefined;
  if (focus && focus.plot !== plot) setFocus(null);
  const marks = useMemo(() => {
    const normal: string[] = [], highlighted: string[] = [];
    let current: CaeScatterBucket | undefined;
    for (const bucket of plot ?? []) {
      if (currentImagePath && bucket.samples.some(point => point[2] === currentImagePath)) current = bucket;
      (selected.size && bucket.samples.some(point => selected.has(point[2])) ? highlighted : normal).push(scatterDot(bucket));
    }
    return { normal: normal.join(""), highlighted: highlighted.join(""), current };
  }, [plot, selected, currentImagePath]);
  if (!plot) return null;

  const hit = (event: MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return undefined;
    return caeScatterPick(plot, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, rect.width, rect.height);
  };
  const showPoint = (svg: SVGSVGElement, bucket: CaeScatterBucket, keyboard: boolean) => {
    const scroller = svg.closest<HTMLElement>(".isp7s-thd-table-scroll");
    const rect = svg.getBoundingClientRect();
    const viewport = scroller?.getBoundingClientRect() ?? rect;
    let left = rect.left;
    if (keyboard && scroller) {
      const pointX = left + bucket.x / CAE_PLOT_WIDTH * rect.width;
      const visibleX = Math.min(Math.max(pointX, viewport.left + 12), viewport.right - 12);
      const before = scroller.scrollLeft;
      scroller.scrollLeft += pointX - visibleX;
      left -= scroller.scrollLeft - before;
    }
    const visibleStart = Math.max(0, viewport.left - left);
    const visibleEnd = Math.min(rect.width, viewport.right - left);
    setFocus(previous => previous?.plot === plot && previous.bucket === bucket && previous.keyboard === keyboard
      && previous.visibleStart === visibleStart && previous.visibleEnd === visibleEnd
      ? previous : { plot, bucket, keyboard, visibleStart, visibleEnd });
  };
  const choose = (bucket: CaeScatterBucket, toggle: boolean) => {
    const index = bucket.samples.findIndex(point => point[2] === currentImagePath);
    const path = bucket.samples[(index + 1) % bucket.samples.length][2];
    onSelectImages?.([path], { toggle, focusPath: path });
  };
  const displayIndex = active ? Math.max(0, active.samples.findIndex(point => point[2] === currentImagePath)) : 0;
  const display = active?.samples[displayIndex];
  const keyboardFocus = focus?.keyboard === true;
  return <div className="isp7s-cae-scatter" data-cae-scatter-overlay>
    <span className="isp7s-cae-scatter-axes" aria-hidden="true" />
    <svg aria-label={`${label} · ${t(onSelectImages ? "isp7s.cae.scatter_pick_hint" : "isp7s.cae.scatter")}`}
      role={onSelectImages ? "group" : "img"} tabIndex={onSelectImages ? 0 : undefined}
      viewBox={`0 0 ${CAE_PLOT_WIDTH} ${CAE_PLOT_HEIGHT}`} preserveAspectRatio="none" className="isp7s-cae-scatter-plot"
      data-source-input-barrier={onSelectImages ? true : undefined}
      onPointerMove={event => {
        const bucket = hit(event);
        if (bucket) showPoint(event.currentTarget, bucket, false);
      }}
      onPointerLeave={() => setFocus(previous => previous?.keyboard ? previous : null)}
      onBlur={() => setFocus(previous => previous?.keyboard ? null : previous)}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}
      onClick={event => {
        const bucket = hit(event);
        if (!bucket || !onSelectImages) return;
        event.stopPropagation();
        choose(bucket, event.ctrlKey || event.metaKey);
      }}
      onKeyDown={event => {
        const { key } = event;
        if (!onSelectImages || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " ", "Escape"].includes(key)) return;
        if (key === "Escape" && !active) return;
        event.preventDefault();
        event.stopPropagation();
        if (key === "Escape") { setFocus(null); return; }
        const start = active ?? marks.current ?? plot[0];
        if (key === "Enter" || key === " ") { choose(start, event.ctrlKey || event.metaKey); return; }
        const { width, height } = event.currentTarget.getBoundingClientRect();
        const horizontal = key === "ArrowLeft" || key === "ArrowRight";
        const direction = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
        const bucket = active ? caeScatterNeighbor(plot, start, horizontal, direction, width, height) : start;
        showPoint(event.currentTarget, bucket, true);
      }}>
      <path d={marks.normal + marks.highlighted} fill="none" stroke="transparent" strokeWidth="20"
        strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents={onSelectImages ? "stroke" : "none"} />
      <g aria-hidden="true" fill="none" strokeLinecap="round" pointerEvents="none">
        {active && keyboardFocus && <path className="isp7s-cae-scatter-guides" d={`M0 ${active.y}H${active.x}V0`} vectorEffect="non-scaling-stroke" />}
        <path className="isp7s-cae-scatter-dot" d={marks.normal} vectorEffect="non-scaling-stroke" />
        <path className="isp7s-cae-scatter-dot-core" d={marks.normal} vectorEffect="non-scaling-stroke" />
        <path className="isp7s-cae-scatter-selection-halo" d={marks.highlighted} vectorEffect="non-scaling-stroke" />
        <path className="isp7s-cae-scatter-selection" d={marks.highlighted} vectorEffect="non-scaling-stroke" />
        {marks.current && <>
          <path className="isp7s-cae-scatter-current" d={scatterDot(marks.current)} vectorEffect="non-scaling-stroke" />
          <path className="isp7s-cae-scatter-selection-halo" d={scatterDot(marks.current)} vectorEffect="non-scaling-stroke" />
          <path className="isp7s-cae-scatter-selection" d={scatterDot(marks.current)} vectorEffect="non-scaling-stroke" />
        </>}
        {active && <>
          <path className="isp7s-cae-scatter-focus-ring" d={scatterDot(active)} vectorEffect="non-scaling-stroke" />
          <path className="isp7s-cae-scatter-focus-inset" d={scatterDot(active)} vectorEffect="non-scaling-stroke" />
          <path className="isp7s-cae-scatter-focus-dot" d={scatterDot(active)} vectorEffect="non-scaling-stroke" />
        </>}
      </g>
    </svg>
    <span className="isp7s-cae-scatter-detail" role="status" data-keyboard={keyboardFocus || undefined} style={active && focus ? {
      "--isp7s-cae-point-x": `${active.x / CAE_PLOT_WIDTH * 100}%`, "--isp7s-cae-point-y": `${active.y / CAE_PLOT_HEIGHT * 100}%`,
      "--isp7s-cae-visible-start": `${focus.visibleStart}px`, "--isp7s-cae-visible-end": `${focus.visibleEnd}px`,
    } as CSSProperties : undefined}>{display && active && <>
      <span className="isp7s-cae-scatter-coordinates">
        <span><b>BV</b> {formatComputedNumber(display[0])}</span>
        <span><b>{axis}</b> {formatComputedNumber(display[1])}</span>
        {active.samples.length > 1 && <span className="isp7s-cae-scatter-stack">{displayIndex + 1}/{active.samples.length}</span>}
      </span>
      <span className={keyboardFocus ? "isp7s-cae-scatter-filename" : "sr-only"}>{display[2].split(/[\\/]/).at(-1)}</span>
    </>}</span>
  </div>;
}
