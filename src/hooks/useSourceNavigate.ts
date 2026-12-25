import { useCallback } from "react";
import { useNavigate, type NavigateFunction, type NavigateOptions, type To } from "react-router-dom";
import { runSourceNavigation } from "@/services/sourceTransitions";

/** MemoryRouter has no data-router useBlocker. Guard its real navigation callers. */
export function useSourceNavigate(): NavigateFunction {
  const navigate = useNavigate();
  return useCallback((to: To | number, options?: NavigateOptions) => {
    void runSourceNavigation(() => {
      if (typeof to === "number") navigate(to);
      else navigate(to, options);
    });
  }, [navigate]);
}
