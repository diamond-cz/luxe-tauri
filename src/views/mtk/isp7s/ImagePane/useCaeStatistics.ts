import { useEffect, useMemo, useRef, useState } from "react";
import { appendCaeSample, CAE_AEDB_KEY, CAE_FIELDS, emptyCaePoints, type CaePoints } from "@/features/mtk/isp7s/ae/caeStatistics";
import { imageAeParamId } from "@/features/mtk/isp7s/ae/imageParamMatch";
import { loadImageTomlFieldsBatchShared, type ImageEntry } from "@/ipc/imageScan";

const BATCH_SIZE = 512;

export function useCaeStatistics(entries: ImageEntry[] | undefined, revision: number, id: number | null, enabled: boolean,
  pendingHeaderId?: number | null, pendingImagePath?: string) {
  // During EXIF loading, reuse results only for a path already proven to belong
  // to this cohort by the same dataset/revision's batch read.
  const previous = useRef<{ entries: ImageEntry[]; revision: number; id: number } | null>(null);
  if (enabled && id !== null && entries?.length) previous.current = { entries, revision, id };
  else if (!enabled || pendingHeaderId == null || previous.current?.id !== pendingHeaderId
    || previous.current?.entries !== entries || previous.current?.revision !== revision) previous.current = null;
  const effectiveId = id ?? previous.current?.id ?? null;
  const request = useMemo(() => enabled && effectiveId !== null && entries?.length ? { entries, revision, id: effectiveId } : null,
    [entries, revision, effectiveId, enabled]);
  const [snapshot, setSnapshot] = useState<{ request: NonNullable<typeof request>; points: CaePoints | null; memberPaths?: Set<string> } | null>(null);
  useEffect(() => {
    setSnapshot(null);
    if (!request) return;
    let active = true;
    void (async () => {
      const points = emptyCaePoints();
      const memberPaths = new Set<string>();
      const paths = [...new Set(request.entries.map(entry => entry.toml_path).filter(Boolean))];
      for (let i = 0; active && i < paths.length; i += BATCH_SIZE) {
        const batch = paths.slice(i, i + BATCH_SIZE);
        const data = await loadImageTomlFieldsBatchShared(batch, CAE_FIELDS, request);
        if (!active) return;
        for (const path of batch) {
          const row = Object.hasOwn(data, path) ? data[path] : undefined;
          if (imageAeParamId(row?.[CAE_AEDB_KEY]) !== request.id) continue;
          memberPaths.add(path);
          appendCaeSample(points, request.id, path, row);
        }
      }
      if (active) setSnapshot({ request, points, memberPaths });
    })().catch(() => { if (active) setSnapshot({ request, points: null }); });
    return () => { active = false; };
  }, [request]);
  const settled = request && snapshot?.request === request ? snapshot : null;
  const verifiedPending = id === null && Boolean(pendingImagePath && settled?.memberPaths?.has(pendingImagePath));
  const current = id !== null || verifiedPending ? settled : null;
  return { points: current?.points ?? null, id: current ? current.request.id : id, verifiedPending,
    failed: current?.points === null, loading: Boolean(id !== null && request && !current) };
}
