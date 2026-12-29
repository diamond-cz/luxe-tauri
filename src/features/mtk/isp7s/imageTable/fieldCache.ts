import type { ImageEntry } from "@/ipc/imageScan";

export const IMAGE_PARAM_ID_KEY = "AE_TAG_AEDB_ID";
const CACHE_LIMIT = 4096;
// The existing image-table LRU, not a parallel full-EXIF cache. Narrow ID entries
// share its same total budget and are invalidated by dataset identity/revision.
const globalImageTableFieldCache = new WeakMap<readonly ImageEntry[], { revision: number; rows: Map<string, Record<string, string>> }>();
const keyFor = (path: string, signature: string) => `${signature}\u0000${path}`;

export function imageParamIdData(data: Readonly<Record<string, string>>): Record<string, string> {
  const raw = data[IMAGE_PARAM_ID_KEY];
  return raw === undefined ? {} : { [IMAGE_PARAM_ID_KEY]: raw.length <= 32 ? raw : "invalid" };
}

export function readGlobalImageTableFields(entries: readonly ImageEntry[], revision: number, path: string, keySignature: string): Record<string, string> | undefined {
  const saved = globalImageTableFieldCache.get(entries);
  if (saved?.revision !== revision) return undefined;
  const key = keyFor(path, keySignature), value = saved.rows.get(key);
  if (value) { saved.rows.delete(key); saved.rows.set(key, value); }
  return value;
}

export function rememberGlobalImageTableFields(entries: readonly ImageEntry[], revision: number, rows: Record<string, Record<string, string>>, keySignature: string) {
  let saved = globalImageTableFieldCache.get(entries);
  if (saved?.revision !== revision) {
    saved = { revision, rows: new Map() }; globalImageTableFieldCache.set(entries, saved);
  }
  const cache = saved.rows, hasParamId = keySignature.split("\u001f").includes(IMAGE_PARAM_ID_KEY);
  for (const [path, data] of Object.entries(rows)) {
    const key = keyFor(path, keySignature);
    cache.delete(key); cache.set(key, data);
    if (hasParamId && keySignature !== IMAGE_PARAM_ID_KEY) {
      const idKey = keyFor(path, IMAGE_PARAM_ID_KEY);
      cache.delete(idKey); cache.set(idKey, imageParamIdData(data));
    }
  }
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}
