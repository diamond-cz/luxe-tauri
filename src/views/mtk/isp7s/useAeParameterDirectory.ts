import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scanIsp7sAeDirectory } from "@/ipc/isp7s";
import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import { useMtkStore } from "@/stores/mtkStore";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { createAeDirectoryLoader, selectableAeHeaders } from "@/features/mtk/isp7s/ae/parameterDirectory";
import type { Isp7sAeDirectory } from "@/types/isp7s";

export function useAeParameterDirectory(enabled = true) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const savedDirectory = useIsp7sVisualStore(state => state.visual.ae_directory);
  const selectedId = useIsp7sVisualStore(state => state.visual.ae_param_id);
  const [catalogue, setCatalogue] = useState<Isp7sAeDirectory | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const currentCatalogue = useRef<Isp7sAeDirectory | null>(null);
  const request = useRef(0);
  const restoreAttempt = useRef<string | null>(null);
  const loader = useRef<ReturnType<typeof createAeDirectoryLoader>>();
  loader.current ??= createAeDirectoryLoader(scanIsp7sAeDirectory);
  useEffect(() => () => {
    request.current++;
    loader.current?.cancel();
    // React StrictMode replays effects with the same refs; a canceled restore
    // must be eligible to run again on that next mount effect.
    restoreAttempt.current = null;
  }, [enabled]);

  const importDirectory = useCallback(async (path: string) => {
    if (!enabledRef.current) return;
    let id = 0;
    if (!await runSourceNavigation(() => { id = ++request.current; setLoading(true); setError(null); })) return;
    try {
      const found = await loader.current!.load(path);
      if (!found || id !== request.current) return;
      const headers = selectableAeHeaders(found);
      if (!headers.length) throw Error("isp7s.ae_no_parameters");
      await runSourceNavigation(() => {
        if (id !== request.current) return;
        const preferred = useIsp7sVisualStore.getState().visual.ae_param_id;
        const next = headers.find(header => header.param_id === preferred) ?? headers[0];
        currentCatalogue.current = found;
        setCatalogue(found);
        setRevision(value => value + 1);
        const projectDirectory = found.project_directory ?? found.directory;
        restoreAttempt.current = projectDirectory;
        useIsp7sVisualStore.getState().patch({ ae_directory: projectDirectory, ae_param_id: next.param_id });
        // Remove the legacy single-file import only for ISP7S AE.
        useMtkStore.getState().setCppPath(null, "ISP7S", 0);
        useMtkStore.getState().setImport("ISP7S", 0, { filePath: null, parsed: null, status: "idle", message: null });
      });
    } catch (reason) {
      if (id === request.current) {
        const message = reason instanceof Error ? reason.message : String(reason);
        setError(message.match(/isp7s\.[a-z_]+/)?.[0] ?? message);
      }
    } finally { if (id === request.current) setLoading(false); }
  }, []);

  useEffect(() => {
    if (!enabled || !savedDirectory || restoreAttempt.current === savedDirectory) return;
    restoreAttempt.current = savedDirectory;
    void importDirectory(savedDirectory);
  }, [enabled, savedDirectory, importDirectory]);

  const headers = useMemo(() => catalogue ? selectableAeHeaders(catalogue) : [], [catalogue]);
  const selected = headers.find(header => header.param_id === selectedId) ?? null;
  const selectParam = useCallback(async (id: number, isCurrent: () => boolean = () => true): Promise<boolean> => {
    if (!headers.some(header => header.param_id === id)) return false;
    let accepted = false;
    await runSourceNavigation(() => {
      if (enabledRef.current && currentCatalogue.current === catalogue && isCurrent()) {
        useIsp7sVisualStore.getState().patch({ ae_param_id: id });
        accepted = true;
      }
    });
    return accepted;
  }, [catalogue, headers]);
  return { directory: catalogue?.project_directory ?? catalogue?.directory ?? savedDirectory ?? null, catalogue, headers, selected, loading, error,
    revision, importDirectory, selectParam };
}
