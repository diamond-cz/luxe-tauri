import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { scanIsp7sToneDirectory } from "@/ipc/isp7s";
import { useIsp7sVisualStore } from "@/stores/isp7sVisualStore";
import { runSourceNavigation } from "@/services/sourceTransitions";
import { createAeDirectoryLoader, selectableAeHeaders } from "@/features/mtk/isp7s/ae/parameterDirectory";
import type { Isp7sAeDirectory, Isp7sToneTab } from "@/types/isp7s";

const makeLoader = () => createAeDirectoryLoader(({ path, tab }: { path: string; tab: Isp7sToneTab }) =>
  scanIsp7sToneDirectory(path, tab === "LTM" ? "ltm" : "tnc"));

/** Only the current Tone catalogue; AE and both Tone groups share one project root. */
export function useToneParameterDirectory(enabled: boolean) {
  const savedDirectory = useIsp7sVisualStore(state => state.visual.ae_directory);
  const tab: Isp7sToneTab = useIsp7sVisualStore(state => state.visual.tone_group_tab) === "TNC" ? "TNC" : "LTM";
  const [snapshot, setSnapshot] = useState<{ catalogue: Isp7sAeDirectory; tab: Isp7sToneTab; root: string; revision: number } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loader = useRef<ReturnType<typeof makeLoader>>();
  loader.current ??= makeLoader();
  const request = useRef(0);
  const latest = useRef({ enabled, tab, root: savedDirectory, snapshot });
  latest.current = { enabled, tab, root: savedDirectory, snapshot };
  const revision = useRef(0);
  const restored = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (enabled) {
      setSnapshot(null); setSelectedId(null); setError(null); setLoading(false);
    }
    return () => { request.current++; loader.current?.cancel(); restored.current = null; };
  }, [enabled]);

  const importDirectory = useCallback(async (path: string) => {
    const context = latest.current;
    if (!context.enabled) return;
    let ticket = 0;
    const valid = () => latest.current.enabled && latest.current.tab === context.tab && ticket === request.current
      && useIsp7sVisualStore.getState().visual.ae_directory === context.root;
    if (!await runSourceNavigation(() => {
      if (!latest.current.enabled || latest.current.tab !== context.tab) return;
      ticket = ++request.current;
      setLoading(true); setError(null); setSnapshot(null); setSelectedId(null);
    }) || !ticket || !valid()) return;
    try {
      const catalogue = await loader.current!.load({ path, tab: context.tab });
      if (!catalogue || !valid()) return;
      const headers = selectableAeHeaders(catalogue);
      if (!headers.length) throw Error("isp7s.tone_no_parameters");
      await runSourceNavigation(() => {
        if (!valid()) return;
        const root = catalogue.project_directory ?? catalogue.directory;
        restored.current = `${context.tab}|${root}`;
        setSnapshot({ catalogue, tab: context.tab, root, revision: ++revision.current });
        // Do not guess another ID while waiting for this image's AEDB match.
        setSelectedId(null); setLoading(false);
        useIsp7sVisualStore.getState().patch({ ae_directory: root });
      });
    } catch (reason) {
      if (valid()) {
        const message = reason instanceof Error ? reason.message : String(reason);
        setError(message.match(/isp7s\.[a-z_]+/)?.[0] ?? message);
      }
    } finally { if (valid()) setLoading(false); }
  }, []);

  useEffect(() => {
    if (!enabled || !savedDirectory) return;
    const key = `${tab}|${savedDirectory}`;
    if (restored.current === key) return;
    restored.current = key;
    void importDirectory(savedDirectory);
  }, [enabled, savedDirectory, tab, importDirectory]);
  useEffect(() => () => { request.current++; loader.current?.cancel(); }, [savedDirectory, tab]);

  const current = enabled && snapshot?.tab === tab && snapshot.root === savedDirectory ? snapshot : null;
  const headers = useMemo(() => current ? selectableAeHeaders(current.catalogue) : [], [current]);
  const selectParam = useCallback(async (id: number, isCurrent: () => boolean = () => true) => {
    if (!current || !headers.some(header => header.param_id === id)) return false;
    let accepted = false;
    await runSourceNavigation(() => {
      const now = latest.current;
      if (now.enabled && now.tab === current.tab && now.root === current.root && now.snapshot === current
        && useIsp7sVisualStore.getState().visual.ae_directory === current.root && isCurrent()) {
        setSelectedId(id); accepted = true;
      }
    });
    return accepted;
  }, [current, headers]);
  const selectTab = useCallback((next: Isp7sToneTab) => {
    if (next === latest.current.tab) return;
    void runSourceNavigation(() => {
      if (!latest.current.enabled) return;
      request.current++; loader.current?.cancel();
      setSnapshot(null); setSelectedId(null); setError(null); setLoading(false);
      useIsp7sVisualStore.getState().patch({ tone_group_tab: next });
    });
  }, []);
  return { tab, selectTab, directory: savedDirectory ?? null, catalogue: current?.catalogue ?? null, headers,
    selected: headers.find(header => header.param_id === selectedId) ?? null,
    revision: current?.revision ?? revision.current, loading, error, importDirectory, selectParam };
}
