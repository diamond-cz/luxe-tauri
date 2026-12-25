import { useEffect, useRef } from "react";
import { createSourceInputBuffer, type SourceInputOptions } from "@/features/source/inputBuffers";

/** Registers only activated controls; no per-cell global DOM listener. */
export function useSourceInputBuffer(options: SourceInputOptions) {
  const latest = useRef(options);
  latest.current = options;
  const buffer = useRef<ReturnType<typeof createSourceInputBuffer>>();
  buffer.current ??= createSourceInputBuffer(() => latest.current);
  useEffect(() => () => buffer.current?.dispose(), []);
  return buffer.current;
}
