import { useEffect, useMemo, useRef, useState } from "react";
import { loadImageTomlFieldsBatchShared, type ImageEntry } from "@/ipc/imageScan";
import { createImageParamIdLoader } from "@/features/mtk/isp7s/ae/imageParamIdLoader";
import { IMAGE_PARAM_ID_KEY, imageParamIdData, readGlobalImageTableFields, rememberGlobalImageTableFields } from "@/features/mtk/isp7s/imageTable/fieldCache";

const EMPTY: Record<string, string> = {};

/** Warm path: reuse the visible-row LRU. Cold path: request just AEDB, not full EXIF. */
export function useSelectedImageParamId({ entry, entries, revision, data, pending }: {
  entry: ImageEntry | undefined; entries: readonly ImageEntry[]; revision: number;
  data: Readonly<Record<string, string>>; pending: boolean;
}) {
  const context = useMemo(() => ({ entries, revision }), [entries, revision]);
  const path = entry?.toml_path;
  const [snapshot, setSnapshot] = useState<{ context: typeof context; path: string; data: Record<string, string> } | null>(null);
  const loader = useRef<ReturnType<typeof createImageParamIdLoader>>();
  loader.current ??= createImageParamIdLoader(loadImageTomlFieldsBatchShared);
  const cached = path ? readGlobalImageTableFields(entries, revision, path, IMAGE_PARAM_ID_KEY) : undefined;
  useEffect(() => {
    let active = true;
    const commit = (result: Record<string, string>) => {
      if (!active || !path) return;
      const narrow = imageParamIdData(result);
      rememberGlobalImageTableFields(entries, revision, { [path]: narrow }, IMAGE_PARAM_ID_KEY);
      setSnapshot({ context, path, data: narrow });
    };
    if (path) {
      const warm = readGlobalImageTableFields(entries, revision, path, IMAGE_PARAM_ID_KEY);
      if (warm) commit(warm);
      else if (!pending) commit(data);
      else void loader.current!.load(path, context).then(result => { if (result) commit(result); }).catch(() => commit(EMPTY));
    }
    return () => { active = false; loader.current?.cancel(); };
  }, [context, path]);
  const fullId = data[IMAGE_PARAM_ID_KEY];
  useEffect(() => {
    if (path && !pending && (fullId !== undefined || !readGlobalImageTableFields(entries, revision, path, IMAGE_PARAM_ID_KEY))) {
      rememberGlobalImageTableFields(entries, revision, { [path]: imageParamIdData(data) }, IMAGE_PARAM_ID_KEY);
    }
  }, [context, path, pending, fullId]);
  // A full read may complete later. Reuse the current narrow result instead of
  // retriggering automatic matching (or overriding a manual choice).
  const current = snapshot?.context === context && snapshot.path === path ? snapshot.data : undefined;
  const full = useMemo(() => !pending ? imageParamIdData(data) : undefined, [data, pending]);
  // A failed full read is represented by {} too; it must not erase an ID
  // already confirmed by the narrow read for this exact dataset/revision.
  const result = !pending && fullId !== undefined ? full : cached ?? current ?? full;
  return { data: entry ? result ?? EMPTY : EMPTY, pending: Boolean(entry && !result) };
}
