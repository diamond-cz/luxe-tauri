import { useEffect, useState } from "react";
import { cppGetFieldsAtPath } from "@/ipc/cppParser";
import { BRIGHT_TONE_THD_PATHS, buildBrightToneThdTable, type BrightToneThdTable, type BrightToneThdPaths } from "@/features/mtk/isp7s/ae/brightToneThd";

export async function loadBrightToneThdTable(resolvePath: string, paths: BrightToneThdPaths = BRIGHT_TONE_THD_PATHS): Promise<BrightToneThdTable> {
  const [bv, b2d, values] = await Promise.all([
    cppGetFieldsAtPath(resolvePath, paths.bv),
    cppGetFieldsAtPath(resolvePath, paths.b2d),
    cppGetFieldsAtPath(resolvePath, paths.values),
  ]);
  return buildBrightToneThdTable(bv, b2d, values, paths);
}

/** The existing source hook owns parser capability/leases. No new completed-result cache. */
export function useBrightToneThdTable({ filePath, resolvePath, sourceRevision, pending, paths = BRIGHT_TONE_THD_PATHS }: {
  filePath: string; resolvePath: string | null; sourceRevision: number; pending: boolean; paths?: BrightToneThdPaths;
}) {
  const { bv, b2d, values } = paths;
  const pathKey = `${bv}|${b2d}|${values}`;
  const [snapshot, setSnapshot] = useState<{ filePath: string; resolvePath: string; sourceRevision: number; pathKey: string; table: BrightToneThdTable | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!filePath || !resolvePath || pending) return;
    let active = true;
    void loadBrightToneThdTable(resolvePath, { bv, b2d, values }).then(table => {
      if (active) setSnapshot({ filePath, resolvePath, sourceRevision, pathKey, table, error: null });
    }).catch(reason => {
      if (active) setSnapshot({ filePath, resolvePath, sourceRevision, pathKey, table: null,
        error: reason instanceof Error && reason.message === "isp7s.hs_thd.invalid_table" ? reason.message : "isp7s.hs_thd.read_failed" });
    });
    return () => { active = false; };
  }, [filePath, resolvePath, sourceRevision, pending, bv, b2d, values, pathKey]);
  const current = !pending && snapshot?.filePath === filePath && snapshot.resolvePath === resolvePath && snapshot.sourceRevision === sourceRevision && snapshot.pathKey === pathKey ? snapshot : null;
  return { table: current?.table ?? null, error: current?.error ?? null,
    loading: Boolean(filePath && (!resolvePath || pending || !current)) };
}
