import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { matchImageAeParam, type AeParamMatchStatus, type SelectAeParam } from "@/features/mtk/isp7s/ae/imageParamMatch";
import type { Isp7sAeHeader } from "@/types/isp7s";

const imageStillCurrent = () => true;

/** Match a current, narrow AEDB projection independently of full EXIF completion. */
export function useImageAeParamMatch({ headers, imagePath, data, pending, revision, selectedId, onSelect, isImageCurrent = imageStillCurrent }: {
  headers: readonly Isp7sAeHeader[]; imagePath: string | null; data: Readonly<Record<string, string>>;
  pending: boolean; revision: number; selectedId: number | null; onSelect: SelectAeParam; isImageCurrent?: () => boolean;
}) {
  const rawId = data.AE_TAG_AEDB_ID;
  const context = useMemo(() => ({ headers, imagePath, rawId, pending, revision, isImageCurrent }), [headers, imagePath, rawId, pending, revision, isImageCurrent]);
  const match = useMemo(() => matchImageAeParam(headers, imagePath, rawId === undefined ? {} : { AE_TAG_AEDB_ID: rawId }, pending), [context]);
  const latest = useRef<typeof context | null>(null);
  const selection = useRef(selectedId);
  const generation = useRef(0);
  const [retry, setRetry] = useState(0);
  const [attempt, setAttempt] = useState<{ context: typeof context; kind: "selecting" | "matched" | "manual" | "blocked"; id: number } | null>(null);
  useLayoutEffect(() => { selection.current = selectedId; }, [selectedId]);
  useLayoutEffect(() => {
    latest.current = context;
    return () => { generation.current++; if (latest.current === context) latest.current = null; };
  }, [context]);

  useEffect(() => {
    if (match.kind !== "candidate") return;
    const ticket = ++generation.current;
    const current = () => latest.current === context && generation.current === ticket && context.isImageCurrent();
    if (selection.current === match.id) {
      setAttempt({ context, kind: "matched", id: match.id });
    } else {
      setAttempt({ context, kind: "selecting", id: match.id });
      void onSelect(match.id, current).then(accepted => {
        if (current()) setAttempt({ context, kind: accepted ? "matched" : "blocked", id: match.id });
      }).catch(() => { if (current()) setAttempt({ context, kind: "blocked", id: match.id }); });
    }
    return () => { if (generation.current === ticket) generation.current++; };
  }, [context, match, onSelect, retry]);

  const selectManual = useCallback((id: number) => {
    const ticket = ++generation.current;
    const current = () => latest.current === context && generation.current === ticket && context.isImageCurrent();
    setAttempt({ context, kind: "selecting", id });
    void onSelect(id, current).then(accepted => {
      if (current()) setAttempt({ context, kind: accepted ? "manual" : "blocked", id });
    }).catch(() => { if (current()) setAttempt({ context, kind: "blocked", id }); });
  }, [context, onSelect]);

  let status: AeParamMatchStatus;
  if (match.kind === "loading" || match.kind === "no-image" || match.kind === "no-directory") {
    status = { kind: match.kind, id: null };
  } else if (attempt?.context === context && attempt.kind === "manual" && selectedId === attempt.id) {
    status = { kind: match.kind === "candidate" && match.id === selectedId ? "matched" : "manual", id: selectedId };
  } else if (attempt?.context === context && attempt.kind === "blocked") {
    status = { kind: "blocked", id: attempt.id };
  } else if (match.kind === "candidate") {
    status = { kind: selectedId === match.id ? "matched" : "selecting", id: match.id };
  } else {
    status = { kind: match.kind, id: match.id };
  }
  return { status, selectManual, retryMatch: () => setRetry(value => value + 1) };
}
