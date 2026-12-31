import { useMemo, useState, type MouseEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { CAE_PLOT_HEIGHT, CAE_PLOT_WIDTH, caeScatter, caeScatterPick, type CaePoint, type CaeScatterBucket, type CaeTableAxes, type SelectCaeImages } from "@/features/mtk/isp7s/ae/caeStatistics";

interface Props {
  points: readonly CaePoint[];
  axis: string;
  table: CaeTableAxes;
  currentImagePath?: string;
  selectedPaths?: readonly string[];
  onSelectImages?: SelectCaeImages;
}

export function CaeScatter({ points, axis, table, currentImagePath, selectedPaths, onSelectImages }: Props) {
  const { t } = useTranslation();
  const projection = useMemo(() => caeScatter(points, table), [points, table.bv, table.b2d]);
  const plot = projection?.buckets;
  const selected = useMemo(() => new Set(selectedPaths), [selectedPaths]);
  const [focus, setFocus] = useState<{ plot: typeof plot; bucket: CaeScatterBucket } | null>(null);
  const hovered = focus && focus.plot === plot ? focus.bucket : undefined;
  const marks = useMemo(() => {
    const normal: string[] = [], highlighted: string[] = [];
    let current: CaeScatterBucket | undefined;
    for (const bucket of plot ?? []) {
      const mark = `M${bucket.x} ${bucket.y}h.01`;
      if (currentImagePath && bucket.samples.some(point => point[2] === currentImagePath)) current = bucket;
      (selected.size && bucket.samples.some(point => selected.has(point[2])) ? highlighted : normal).push(mark);
    }
    return { normal: normal.join(""), highlighted: highlighted.join(""), current };
  }, [plot, selected, currentImagePath]);
  if (!projection || !plot) return null;

  const hit = (event: MouseEvent<SVGSVGElement> | PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return undefined;
    return caeScatterPick(plot, (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, rect.width, rect.height);
  };
  const choose = (bucket: CaeScatterBucket, toggle: boolean) => {
    const index = bucket.samples.findIndex(point => point[2] === currentImagePath);
    const path = bucket.samples[(index + 1) % bucket.samples.length][2];
    onSelectImages?.([path], { toggle, focusPath: path });
  };
  const display = hovered?.samples.find(point => point[2] === currentImagePath) ?? hovered?.samples[0];
  return <div className="isp7s-cae-scatter" data-cae-scatter-overlay>
    <svg aria-label={t("isp7s.cae.scatter_pick_hint")} role={onSelectImages ? "group" : "img"} tabIndex={onSelectImages ? 0 : undefined}
      viewBox={`0 0 ${CAE_PLOT_WIDTH} ${CAE_PLOT_HEIGHT}`} preserveAspectRatio="none" className="isp7s-cae-scatter-plot"
      data-source-input-barrier={onSelectImages ? true : undefined}
      onPointerMove={event => {
        const bucket = hit(event);
        setFocus(previous => previous?.bucket === bucket && previous?.plot === plot ? previous : bucket ? { plot, bucket } : null);
      }}
      onPointerLeave={() => setFocus(null)}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}
      onClick={event => {
        const bucket = hit(event);
        if (!bucket || !onSelectImages) return;
        event.stopPropagation();
        choose(bucket, event.ctrlKey || event.metaKey);
      }}
      onKeyDown={event => {
        if (!onSelectImages || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Enter" || event.key === " ") { choose(hovered ?? plot[0], event.ctrlKey || event.metaKey); return; }
        const step = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
        const index = hovered ? (plot.indexOf(hovered) + step + plot.length) % plot.length : 0;
        setFocus({ plot, bucket: plot[index] });
      }}>
      <path d={marks.normal + marks.highlighted} fill="none" stroke="transparent" strokeWidth="20"
        strokeLinecap="round" vectorEffect="non-scaling-stroke" pointerEvents={onSelectImages ? "stroke" : "none"} />
      <g fill="none" strokeLinecap="round" pointerEvents="none">
        <path d={marks.normal} stroke="var(--colorPaletteYellowForeground2)" strokeWidth="6" vectorEffect="non-scaling-stroke" />
        <path d={marks.highlighted} stroke="var(--colorBrandForeground1)" strokeWidth="7" vectorEffect="non-scaling-stroke" />
        {[marks.current, hovered].map((bucket, index) => bucket && <path key={index} d={`M${bucket.x} ${bucket.y}h.01`}
          stroke={index ? "var(--colorPaletteYellowForeground2)" : "var(--colorBrandForeground1)"} strokeWidth={index ? 10 : 8} vectorEffect="non-scaling-stroke" />)}
      </g>
    </svg>
    {display && hovered && <span className="isp7s-cae-scatter-detail" aria-live="polite"
      style={{ insetInlineStart: `${Math.min(hovered.x / CAE_PLOT_WIDTH * 100, 68)}%`,
        top: `${Math.min(hovered.y / CAE_PLOT_HEIGHT * 100, 75)}%` }}>
      {`${display[2].split(/[\\/]/).at(-1)} · BV ${display[0]} / ${axis} ${display[1]}${hovered.samples.length > 1 ? ` · ×${hovered.samples.length}` : ""}`}
    </span>}
  </div>;
}
