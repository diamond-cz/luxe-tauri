import { Button } from "@fluentui/react-components";
import { Dismiss16Regular } from "@fluentui/react-icons";
import { useEffect, useState } from "react";

export type ToastKind = "success" | "error" | "info";

interface Props {
  kind:     ToastKind;
  title:    string;
  detail?:  string;
  /** Auto-dismiss delay in ms. Default 3000. Set to 0 to disable. */
  duration?: number;
  onClose:  () => void;
  /** Enables an accessible dismiss button for persistent feedback. */
  dismissLabel?: string;
}

/**
 * Lightweight self-dismissing toast. Floats at the top-center of the viewport
 * and fades out after `duration` ms. We render our own rather than wiring up
 * `@fluentui/react-toast` because there's no global Toaster mount point in
 * this app and we only need one tiny variant.
 */
export function Toast({ kind, title, detail, duration = 3000, onClose, dismissLabel }: Props) {
  const [open, setOpen] = useState(false);

  /* Slide-in on mount. */
  useEffect(() => {
    const t = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(t);
  }, []);

  /* Auto-dismiss. */
  useEffect(() => {
    if (duration <= 0) return;
    let closing: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(() => {
      setOpen(false);
      // Wait for fade-out to finish before unmounting upstream.
      closing = setTimeout(onClose, 200);
    }, duration);
    return () => { clearTimeout(t); if (closing !== undefined) clearTimeout(closing); };
  }, [duration, onClose]);

  const palette = {
    success: {
      bg:     "var(--colorPaletteGreenBackground2)",
      border: "var(--colorPaletteGreenBorder2)",
      fg:     "var(--colorPaletteGreenForeground1)",
    },
    error: {
      bg:     "var(--colorPaletteRedBackground2)",
      border: "var(--colorPaletteRedBorder2)",
      fg:     "var(--colorPaletteRedForeground1)",
    },
    info: {
      bg:     "var(--colorNeutralBackground3)",
      border: "var(--colorNeutralStroke1)",
      fg:     "var(--colorNeutralForeground1)",
    },
  }[kind];

  return (
    <div
      role="status"
      aria-live="polite"
      data-source-input-passive={dismissLabel ? true : undefined}
      style={{
        position:  "fixed",
        top:       72,
        left:      "50%",
        zIndex:    1000,
        width:     "max-content",
        minWidth:  "min(280px, calc(100vw - 32px))",
        maxWidth:  "min(420px, calc(100vw - 32px))",
        boxSizing: "border-box",
        overflowWrap: "anywhere",
        maxHeight: "calc(100vh - 100px)",
        overflowY: "auto",
        padding:   "10px 14px",
        background:  palette.bg,
        border:      "1px solid " + palette.border,
        borderRadius: 8,
        boxShadow:   "0 8px 24px rgba(0,0,0,0.2)",
        color:       palette.fg,
        transform:   open ? "translate(-50%, 0)" : "translate(-50%, -24px)",
        opacity:     open ? 1 : 0,
        transition:  "transform 200ms ease, opacity 200ms ease",
        pointerEvents: open ? "auto" : "none",
      }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 text-sm font-semibold">{title}</div>
        {dismissLabel && <Button size="small" appearance="subtle" icon={<Dismiss16Regular />}
          aria-label={dismissLabel} title={dismissLabel} onClick={onClose} data-source-input-passive />}
      </div>
      {detail && (
        <div className="mt-0.5 text-xs" style={{ opacity: 0.85, whiteSpace: "pre-wrap" }}>
          {detail}
        </div>
      )}
    </div>
  );
}
