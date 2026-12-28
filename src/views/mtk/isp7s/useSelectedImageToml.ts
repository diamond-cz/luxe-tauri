import { useCallback, useEffect, useRef, useState } from "react";
import { loadImageToml, type ImageEntry } from "@/ipc/imageScan";
import type { WorkspaceSession } from "./workspaceSession";

const EMPTY_TOML: Record<string, string> = {};
type Snapshot = {
  dir: string;
  entries: readonly ImageEntry[];
  revision: number;
  session: WorkspaceSession;
  path: string;
  data: Record<string, string>;
};

/** Keep the last complete image visible while another image in the same dataset loads.
 * Dataset/content changes invalidate it immediately; failures commit an empty result.
 * The click handler and the selection effect share only their current in-flight read.
 */
export function useSelectedImageToml({ entry, entries, dir, revision, session }: {
  entry: ImageEntry | undefined;
  entries: readonly ImageEntry[];
  dir: string | null;
  revision: number;
  session: WorkspaceSession;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const inFlight = useRef<{
    entries: readonly ImageEntry[]; dir: string | null; revision: number; session: WorkspaceSession;
    path: string; promise: Promise<Record<string, string>>;
  } | null>(null);
  const read = useCallback((path: string) => {
    const cached = session.selectedToml;
    if (cached?.dir === dir && cached.path === path && cached.revision === revision) {
      return Promise.resolve(cached.data);
    }
    const current = inFlight.current;
    if (current?.path === path && current.entries === entries && current.dir === dir
      && current.revision === revision && current.session === session) return current.promise;
    const request = { entries, dir, revision, session, path, promise: loadImageToml(path) };
    inFlight.current = request;
    const release = () => { if (inFlight.current === request) inFlight.current = null; };
    void request.promise.then(release, release);
    return request.promise;
  }, [dir, entries, revision, session]);

  useEffect(() => {
    if (!entry || !dir) {
      setSnapshot(null);
      inFlight.current = null;
      return;
    }
    let active = true;
    const path = entry.toml_path;
    const commit = (data: Record<string, string>) => {
      if (active) setSnapshot({ dir, entries, revision, session, path, data });
    };
    // Do not clear the committed data here: {} -> EXIF caused a visible missing-data flash.
    void read(path).then((data) => {
      if (!active) return;
      session.selectedToml = { dir, path, revision, data };
      commit(data);
    }).catch(() => {
      if (!active) return;
      session.selectedToml = null;
      commit(EMPTY_TOML);
    });
    return () => { active = false; };
  }, [entry?.toml_path, entries, dir, revision, session, read]);

  const valid = Boolean(entry && dir && snapshot?.dir === dir && snapshot.entries === entries
    && snapshot.revision === revision && snapshot.session === session);
  return {
    data: valid ? snapshot!.data : EMPTY_TOML,
    pending: Boolean(entry && dir && (!valid || snapshot!.path !== entry.toml_path)),
    read,
  };
}
