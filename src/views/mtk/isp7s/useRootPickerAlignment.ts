import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { rootPickerNavigationWidth } from "./workspaceLayout";

type RegisterAlignment = (align: ((x: number) => void) | null) => void;

/** Only measure fixed toolbar bounds. Never resize a workspace from this observer. */
export function useRootPickerAlignment(enabled: boolean, register?: RegisterAlignment) {
  const rootRef = useRef<HTMLDivElement>(null);
  const divider = useRef<number | null>(null);
  const [navigationWidth, setNavigationWidth] = useState<number | null>(null);
  const align = useCallback((x: number) => {
    divider.current = x;
    const bounds = rootRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const next = rootPickerNavigationWidth(bounds, x);
    if (next !== null) setNavigationWidth(previous => previous === null || Math.abs(previous - next) > 0.5 ? next : previous);
  }, []);
  useLayoutEffect(() => {
    if (!enabled) return;
    register?.(align);
    const root = rootRef.current;
    const observer = root ? new ResizeObserver(() => { if (divider.current !== null) align(divider.current); }) : null;
    if (root) observer?.observe(root);
    return () => { register?.(null); observer?.disconnect(); };
  }, [align, enabled, register]);
  return { rootRef, navigationWidth };
}
