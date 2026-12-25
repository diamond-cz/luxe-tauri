import { useCallback, useEffect, useRef, useState } from "react";
import { useSourceNavigate } from "@/hooks/useSourceNavigate";
import { Button } from "@fluentui/react-components";
import { useTranslation } from "react-i18next";
import {
  Pin24Regular,
  Pin24Filled,
  Subtract16Regular,
  Square16Regular,
  SquareMultiple16Regular,
  Dismiss16Regular,
  ArrowCircleUp24Regular,
} from "@fluentui/react-icons";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { fetchPoetry, openUrl } from "@/ipc/shell";
import { usePoetryStore } from "@/stores/poetryStore";
import { useUpdateStore } from "@/stores/updateStore";
import { getUpdateNotes } from "@/services/updateNotes";
import { installAvailableUpdate } from "@/services/installUpdate";
import { runUpdateCheck } from "@/services/runUpdateCheck";
import { UpdateNoteList } from "@/components/common/UpdateNoteList";

/**
 * Frameless title bar — replaces the OS-drawn title bar (`decorations: false`).
 *
 * Left: 👀 + 今日诗词 (subscribed to poetryStore; fed by EVT_POETRY_UPDATED)
 * Right: 置顶 / 最小化 / 最大化↔还原 / 关闭
 *
 * Buttons are wrapped inside a non-drag container so click events don't
 * accidentally start a window move. Double-clicking the drag region toggles
 * maximize (matches native title bar behaviour).
 */
interface TitleBarProps {
  sideNavVisible: boolean;
  onToggleSideNav: () => void;
}

export function TitleBar({ sideNavVisible, onToggleSideNav }: TitleBarProps) {
  const navigate = useSourceNavigate();
  const { t } = useTranslation();
  const poetry = usePoetryStore((s) => s.line);

  const [pinned,    setPinned]    = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [refreshingPoetry, setRefreshingPoetry] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    let disposed = false;
    let unlisten: (() => void) | undefined;
    win.isMaximized().then((value) => {
      if (!disposed) setMaximized(value);
    }).catch(() => {});
    win.onResized(() => {
      win.isMaximized().then((value) => {
        if (!disposed) setMaximized(value);
      }).catch(() => {});
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    }).catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const togglePin = useCallback(async () => {
    const win = getCurrentWindow();
    const next = !pinned;
    setPinned(next);
    try {
      await win.setAlwaysOnTop(next);
    } catch (err) {
      console.warn("setAlwaysOnTop failed", err);
      setPinned(!next);
    }
  }, [pinned]);

  const onMin   = () => getCurrentWindow().minimize().catch(() => {});
  const onMax   = () => getCurrentWindow().toggleMaximize().catch(() => {});
  const onClose = () => getCurrentWindow().close().catch(() => {});
  const goHome = useCallback(() => {
    navigate("/home");
  }, [navigate]);
  const onRefreshPoetry = useCallback(async () => {
    if (refreshingPoetry) return;
    setRefreshingPoetry(true);
    try {
      await fetchPoetry();
    } catch (err) {
      console.warn("fetchPoetry failed", err);
    } finally {
      setRefreshingPoetry(false);
    }
  }, [refreshingPoetry]);

  return (
    <div
      data-tauri-drag-region
      onDoubleClick={onMax}
      className="flex h-9 w-full shrink-0 items-center select-none"
      style={{
        background:  "var(--colorNeutralBackground1)",
        borderBottom:"1px solid var(--colorNeutralStroke2)",
      }}
    >
      {/* Poetry — left-aligned, single line, ellipsis, draggable */}
      <div
        data-tauri-drag-region
        className="flex h-full min-w-0 flex-1 items-center gap-2 px-3"
      >
        <BlinkingEyesButton onClick={onToggleSideNav} sideNavVisible={sideNavVisible} />
        <button
          type="button"
          aria-label={t("shortcut_home_label", { defaultValue: "跳转到主页" })}
          onClick={goHome}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void onRefreshPoetry();
          }}
          onDoubleClick={(event) => event.stopPropagation()}
          className="min-w-0 truncate rounded px-1 py-0.5 text-left text-xs transition-colors hover:bg-black/5"
          style={{ color: "var(--colorNeutralForeground2)" }}
        >
          {poetry}
        </button>
      </div>

      <div className="flex h-full items-stretch">
        <AvailableUpdateButton />
        <CtrlButton
          title={pinned ? "取消置顶" : "置顶窗口"}
          onClick={togglePin}
          active={pinned}
        >
          {pinned ? <Pin24Filled className="h-4 w-4" /> : <Pin24Regular className="h-4 w-4" />}
        </CtrlButton>
        <CtrlButton title="最小化" onClick={onMin}>
          <Subtract16Regular />
        </CtrlButton>
        <CtrlButton title={maximized ? "还原" : "最大化"} onClick={onMax}>
          {maximized ? <SquareMultiple16Regular /> : <Square16Regular />}
        </CtrlButton>
        <CtrlButton title="关闭" onClick={onClose} variant="danger">
          <Dismiss16Regular />
        </CtrlButton>
      </div>
    </div>
  );
}

function AvailableUpdateButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const status = useUpdateStore((state) => state.status);
  const version = useUpdateStore((state) => state.latestVersion);
  const releaseUrl = useUpdateStore((state) => state.releaseUrl);
  const notes = useUpdateStore((state) => state.notes);
  const error = useUpdateStore((state) => state.message);
  const downloaded = useUpdateStore((state) => state.downloadedBytes);
  const total = useUpdateStore((state) => state.totalBytes);
  const update = useUpdateStore((state) => state.update);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const visible = Boolean(version && (update || status === "error" || status === "manual") &&
    ["available", "manual", "downloading", "installing", "error"].includes(status));
  if (!visible || !version) return null;

  const items = getUpdateNotes(version, notes);
  const percent = total ? Math.min(100, Math.floor(downloaded / total * 100)) : null;
  const busy = status === "downloading" || status === "installing";
  const showProgressRing = status === "downloading" || status === "installing";
  const label = status === "downloading"
    ? t("update_downloading")
    : status === "installing" ? t("update_installing")
      : status === "manual" ? t("update_open_release")
        : status === "error" ? t("update_retry") : t("update_install_now");

  return (
    <div
      ref={rootRef}
      className="relative flex h-full items-stretch"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={t("update_available_version", { version })}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-full w-11 items-center justify-center transition-colors hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        style={{ color: "var(--colorPaletteGreenForeground1)" }}
      >
        {showProgressRing ? (
          <UpdateProgressRing
            percent={status === "downloading" ? percent : null}
            label={status === "downloading" ? t("update_downloading") : t("update_installing")}
          />
        ) : (
          <ArrowCircleUp24Regular className="h-5 w-5" />
        )}
      </button>
      <div
        className={`${open ? "visible opacity-100" : "invisible opacity-0"} absolute right-1 top-full z-50 w-[min(23rem,calc(100vw-1rem))] pt-2 transition duration-150`}
      >
        <div
          role="dialog"
          aria-label={t("update_available_version", { version })}
          className="overflow-hidden rounded-lg border shadow-xl"
          style={{ background: "var(--colorNeutralBackground1)", borderColor: "var(--colorNeutralStroke2)" }}
        >
          <div className="border-b px-4 py-3 text-sm font-semibold" style={{ color: "var(--colorNeutralForeground1)", borderColor: "var(--colorNeutralStroke2)" }}>
            {t("update_available_version", { version })}
          </div>
          {items.length > 0 && (
            <div className="max-h-64 overflow-y-auto px-4 py-3">
              <UpdateNoteList items={items} compact />
            </div>
          )}
          {status === "manual" && (
            <p className="px-4 pt-3 text-xs" style={{ color: "var(--colorNeutralForeground2)" }}>
              {t("update_manual_release", { version })}
            </p>
          )}
          <div className="border-t px-4 py-3" style={{ borderColor: "var(--colorNeutralStroke2)" }}>
            {status === "downloading" && (
              <div className="mb-3" aria-live="polite">
                <div className="mb-1 flex justify-between text-xs" style={{ color: "var(--colorNeutralForeground2)" }}>
                  <span>{t("update_downloading")}</span>
                  <span className="tabular-nums">{percent === null ? `${(downloaded / 1048576).toFixed(1)} MB` : `${percent}%`}</span>
                </div>
                <progress className="block h-1.5 w-full" value={percent === null ? undefined : downloaded} max={total ?? undefined} aria-label={t("update_download_progress")} style={{ accentColor: "var(--colorBrandBackground)" }} />
              </div>
            )}
            {status === "error" && <p className="mb-2 break-words text-xs" role="alert" style={{ color: "var(--colorPaletteRedForeground1)" }}>{error}</p>}
            <div className="flex justify-end">
              <Button
                appearance="primary"
                size="small"
                disabled={busy}
                onClick={() => void (status === "manual" ? openUrl(releaseUrl).catch((error) => console.warn("open release failed", error))
                  : status === "error" ? runUpdateCheck("manual") : installAvailableUpdate())}
              >
                {label}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UpdateProgressRing({ percent, label }: { percent: number | null; label: string }) {
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const determinate = percent !== null;

  return (
    <svg
      className={`h-5 w-5 ${determinate ? "" : "animate-spin motion-reduce:animate-none"}`}
      viewBox="0 0 20 20"
      role="img"
      aria-label={determinate ? `${label} ${percent}%` : label}
    >
      <circle
        cx="10"
        cy="10"
        r={radius}
        fill="none"
        stroke="var(--colorNeutralStroke2)"
        strokeWidth="2.5"
      />
      <circle
        cx="10"
        cy="10"
        r={radius}
        fill="none"
        stroke="var(--colorBrandBackground)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={determinate ? circumference : circumference * 0.3}
        strokeDashoffset={determinate ? circumference * (1 - percent / 100) : 0}
        transform="rotate(-90 10 10)"
      />
      {determinate && (
        <text
          x="10"
          y="10"
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--colorNeutralForeground1)"
          fontSize="5.5"
          fontWeight="600"
        >
          {percent}
        </text>
      )}
    </svg>
  );
}

function BlinkingEyesButton({ onClick, sideNavVisible }: { onClick: () => void; sideNavVisible: boolean }) {
  const [blinking, setBlinking] = useState(false);
  const [lookOffset, setLookOffset] = useState({ x: 0, y: 0 });
  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const blink = useCallback(() => {
    setBlinking(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setBlinking(false);
      timerRef.current = null;
    }, 150);
  }, []);

  useEffect(() => {
    intervalRef.current = window.setInterval(blink, 4800);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    };
  }, [blink]);

  useEffect(() => {
    let frame = 0;

    const updateLookOffset = (event: PointerEvent) => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;
        if (centerX <= 0 || centerY <= 0) return;

        const x = clamp(((event.clientX - centerX) / centerX) * 4, -4, 4);
        const y = clamp(((event.clientY - centerY) / centerY) * 3.5, -3.5, 3.5);
        setLookOffset((current) =>
          Math.abs(current.x - x) < 0.2 && Math.abs(current.y - y) < 0.2
            ? current
            : { x, y },
        );
        frame = 0;
      });
    };

    window.addEventListener("pointermove", updateLookOffset, { passive: true });
    return () => {
      window.removeEventListener("pointermove", updateLookOffset);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <button
      type="button"
      aria-label={sideNavVisible ? "隐藏侧边栏" : "显示侧边栏"}
      title={sideNavVisible ? "隐藏侧边栏" : "显示侧边栏"}
      aria-pressed={sideNavVisible}
      onClick={onClick}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        blink();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      className="relative flex h-6 w-7 shrink-0 items-center justify-center overflow-hidden rounded transition-colors hover:bg-black/5"
      style={{ color: "var(--colorNeutralForeground1)" }}
    >
      <span style={eyePairStyle(lookOffset)}>
        <span style={eyeStyle(blinking)}>
          <span style={pupilStyle(blinking)} />
        </span>
        <span style={eyeStyle(blinking)}>
          <span style={pupilStyle(blinking)} />
        </span>
      </span>
    </button>
  );
}

interface CtrlBtnProps {
  title:    string;
  onClick:  () => void;
  children: React.ReactNode;
  variant?: "default" | "danger";
  active?:  boolean;
}

function eyePairStyle(offset: { x: number; y: number }): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    transform: `translate(${offset.x}px, ${offset.y}px)`,
    transition: "transform 120ms ease-out",
  };
}

function eyeStyle(blinking: boolean): React.CSSProperties {
  return {
    position: "relative",
    width: 9,
    height: blinking ? 2 : 12,
    boxSizing: "border-box",
    border: "1.8px solid currentColor",
    borderRadius: "999px",
    background: "var(--colorNeutralBackground1)",
    overflow: "hidden",
    transition: "height 90ms ease-out, transform 90ms ease-out",
    transform: blinking ? "translateY(1px)" : "translateY(0)",
  };
}

function pupilStyle(blinking: boolean): React.CSSProperties {
  return {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 3,
    height: 3,
    borderRadius: "999px",
    background: "currentColor",
    opacity: blinking ? 0 : 1,
    transform: "translate(-50%, -50%)",
    transition: "opacity 60ms ease-out",
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function CtrlButton({ title, onClick, children, variant = "default", active }: CtrlBtnProps) {
  const dangerHover = variant === "danger";
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="flex h-full w-11 items-center justify-center transition-colors"
      style={{
        color: active
          ? "var(--colorBrandForeground1)"
          : "var(--colorNeutralForeground2)",
        background: active
          ? "var(--colorBrandBackground2)"
          : "transparent",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = dangerHover
          ? "#e81123"
          : "var(--colorNeutralBackground3)";
        (e.currentTarget as HTMLButtonElement).style.color = dangerHover
          ? "#ffffff"
          : "var(--colorNeutralForeground1)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = active
          ? "var(--colorBrandBackground2)"
          : "transparent";
        (e.currentTarget as HTMLButtonElement).style.color = active
          ? "var(--colorBrandForeground1)"
          : "var(--colorNeutralForeground2)";
      }}
    >
      {children}
    </button>
  );
}
