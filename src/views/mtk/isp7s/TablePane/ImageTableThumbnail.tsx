import { useEffect, useState } from "react";
import { Image24Regular } from "@fluentui/react-icons";
import { loadImageThumbnailBatch, type ImageEntry } from "@/ipc/imageScan";

const THUMBNAIL_SIZE = 48;
export const IMAGE_TABLE_THUMBNAIL_COLUMN_WIDTH = THUMBNAIL_SIZE + 6;
const thumbnailCache = new WeakMap<ImageEntry, string>();
let refreshedThumbnail = 0;

export function ImageTableThumbnail({ entry, columnWidth }: { entry: ImageEntry; columnWidth: number }) {
  const [thumbnail, setThumbnail] = useState(() => ({ entry, url: thumbnailCache.get(entry) ?? null }));
  const [retryEntry, setRetryEntry] = useState<ImageEntry | null>(null);
  const retrying = retryEntry === entry;
  const url = thumbnail.entry === entry ? thumbnail.url : null;
  const size = Math.max(1, Math.min(THUMBNAIL_SIZE, columnWidth - 6));

  useEffect(() => {
    const cached = retrying ? undefined : thumbnailCache.get(entry);
    if (cached) {
      setThumbnail({ entry, url: cached });
      return;
    }
    let cancelled = false;
    loadImageThumbnailBatch([entry.jpg_path], 52).then(batch => {
      if (cancelled) return;
      let next = batch[entry.jpg_path] || null;
      // The native cache can regenerate the same file path after a directory switch.
      if (next && retrying && !next.startsWith("data:")) {
        const refreshed = new URL(next);
        refreshed.searchParams.set("thumbnail", String(++refreshedThumbnail));
        next = refreshed.href;
      }
      if (next) thumbnailCache.set(entry, next);
      setThumbnail({ entry, url: next });
    }).catch(() => {
      if (!cancelled) setThumbnail({ entry, url: null });
    });
    return () => { cancelled = true; };
  }, [entry, retrying]);

  const imageFailed = () => {
    if (thumbnailCache.get(entry) === url) thumbnailCache.delete(entry);
    setThumbnail({ entry, url: null });
    if (!retrying) setRetryEntry(entry);
  };

  return <span data-image-thumbnail-path={entry.jpg_path} data-image-thumbnail-name={entry.name} style={{
    display: "inline-flex", width: size, height: size, alignItems: "center", justifyContent: "center", overflow: "hidden",
    background: "var(--colorNeutralBackground3)", border: "1px solid var(--colorNeutralStroke2)",
  }}>
    {url ? <img src={url} alt={entry.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
      draggable={false} onError={imageFailed} /> : <Image24Regular />}
  </span>;
}
