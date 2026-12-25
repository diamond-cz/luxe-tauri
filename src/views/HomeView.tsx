import { useState } from "react";
import { Button, Tooltip } from "@fluentui/react-components";
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import {
  ArrowSync24Regular,
  ArrowDownload24Regular,
  DocumentText24Regular,
  Open24Regular,
  Sparkle24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { useSourceNavigate } from "@/hooks/useSourceNavigate";

import logo from "@/assets/luxe-logo.png";
import { SortableCard } from "@/components/common/SortableCard";
import { UpdateLogDialog } from "@/components/common/UpdateLogDialog";
import { FluentIcon, type LuxeIconName } from "@/components/icons/FluentIcon";
import { openUrl } from "@/ipc/shell";
import {
  GITHUB_RELEASES_URL,
  GITHUB_REPOSITORY_URL,
} from "@/services/updateCheck";
import { usePoetryStore } from "@/stores/poetryStore";
import { useUpdateStore } from "@/stores/updateStore";
import { installAvailableUpdate } from "@/services/installUpdate";
import { runUpdateCheck } from "@/services/runUpdateCheck";

interface PlatformCard {
  to: string;
  icon: LuxeIconName;
  titleKey: string;
  subtitleKey: string;
  accent: string;
}

const PLATFORM_CARDS: PlatformCard[] = [
  {
    to: "/mtk",
    icon: "ic_fluent_window_location_target_filled",
    titleKey: "home_mtk_title",
    subtitleKey: "home_mtk_description",
    accent: "#9558C1",
  },
  {
    to: "/qualcomm",
    icon: "ic_fluent_window_shield_filled",
    titleKey: "home_qualcomm_title",
    subtitleKey: "home_qualcomm_description",
    accent: "#2D7BF4",
  },
  {
    to: "/unisoc",
    icon: "ic_fluent_window_brush_filled",
    titleKey: "home_unisoc_title",
    subtitleKey: "home_unisoc_description",
    accent: "#E94B7A",
  },
];

export function HomeView() {
  const navigate = useSourceNavigate();
  const { t } = useTranslation();
  const poetry = usePoetryStore((s) => s.line);
  const updateStatus = useUpdateStore((s) => s.status);
  const currentVersion = useUpdateStore((s) => s.currentVersion);
  const latestVersion = useUpdateStore((s) => s.latestVersion);
  const releaseUrl = useUpdateStore((s) => s.releaseUrl);
  const downloadBytes = useUpdateStore((s) => s.downloadedBytes);
  const downloadTotal = useUpdateStore((s) => s.totalBytes);
  const setUpdateError = useUpdateStore((s) => s.setError);
  const [platformOrder, setPlatformOrder] = useState(
    PLATFORM_CARDS.map((card) => card.to),
  );
  const [updateLogOpen, setUpdateLogOpen] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const updateBusy = updateStatus === "checking" || updateStatus === "downloading" || updateStatus === "installing";
  const primaryUpdateLabel = updateStatus === "checking"
    ? t("home_update_checking")
    : updateStatus === "downloading"
      ? t("update_downloading")
      : updateStatus === "installing"
        ? t("update_installing")
      : updateStatus === "manual"
        ? t("update_open_release")
        : updateStatus === "available"
          ? t("home_download_install")
      : t("home_check_updates");

  const orderedCards = platformOrder
    .map((id) => PLATFORM_CARDS.find((card) => card.to === id))
    .filter((card): card is PlatformCard => Boolean(card));

  const onPlatformDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPlatformOrder((current) => {
      const oldIdx = current.indexOf(String(active.id));
      const newIdx = current.indexOf(String(over.id));
      if (oldIdx < 0 || newIdx < 0) return current;
      return arrayMove(current, oldIdx, newIdx);
    });
  };

  const openGithub = () => {
    openUrl(GITHUB_REPOSITORY_URL).catch((err) => setUpdateError(err, "manual"));
  };

  const openReleaseUrl = (url: string) => {
    openUrl(url)
      .catch((err) => setUpdateError(err, "manual"));
  };

  const checkUpdate = async () => {
    if (updateBusy) return;
    await runUpdateCheck("manual");
  };

  return (
    <div className="h-full w-full overflow-y-auto overflow-x-hidden">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-10 py-10">
        <header className="flex items-center gap-5">
          <img src={logo} alt="LUXE" className="h-16 w-16 rounded-lg" />
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight"
                style={{ color: "var(--colorNeutralForeground1)" }}>
              LUXE
            </h1>
            <p className="mt-1 text-sm"
               style={{ color: "var(--colorNeutralForeground3)" }}>
              {t("app_desc", { defaultValue: "影像效果跨平台AE算法可视化" })}
              <span className="mx-2">·</span>
              <span style={{ color: "var(--colorBrandForeground1)" }}>
                {poetry}
              </span>
            </p>
          </div>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-3 text-base font-semibold">
            <span aria-hidden className="inline-block h-4 w-1 rounded-sm"
                  style={{ background: "var(--colorBrandBackground)" }} />
            <span style={{ color: "var(--colorNeutralForeground1)" }}>{t("home_platform_section")}</span>
          </h2>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onPlatformDragEnd}
          >
            <SortableContext items={platformOrder} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {orderedCards.map((card) => (
                  <SortableCard key={card.to} id={card.to}>
                    <button
                      type="button"
                      onClick={() => navigate(card.to)}
                      className="group flex h-full w-full flex-col gap-3 rounded-lg border p-5 pl-8 text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
                      style={{
                        background: "var(--colorNeutralBackground2)",
                        borderColor: "var(--colorNeutralStroke2)",
                      }}
                    >
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-md"
                        style={{ background: `${card.accent}33`, color: card.accent }}
                      >
                        <FluentIcon name={card.icon} />
                      </div>
                      <div className="text-base font-semibold"
                           style={{ color: "var(--colorNeutralForeground1)" }}>
                        {t(card.titleKey)}
                      </div>
                      <div className="text-xs"
                           style={{ color: "var(--colorNeutralForeground3)" }}>
                        {t(card.subtitleKey)}
                      </div>
                    </button>
                  </SortableCard>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-3 text-base font-semibold">
            <span aria-hidden className="inline-block h-4 w-1 rounded-sm"
                  style={{ background: "var(--colorBrandBackground)" }} />
            <span style={{ color: "var(--colorNeutralForeground1)" }}>{t("home_about_section")}</span>
          </h2>

          <div
            className="relative flex min-h-28 flex-col gap-4 overflow-hidden rounded-xl border p-5 shadow-sm"
            style={{
              background: "var(--colorNeutralBackground2)",
              borderColor: "var(--colorNeutralStroke2)",
            }}
          >
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="min-w-0">
                <div className="text-2xl font-semibold"
                     style={{ color: "var(--colorNeutralForeground1)" }}>
                  LUXE
                </div>
                <div className="mt-1 flex items-center gap-1 text-sm" style={{ color: "var(--colorNeutralForeground3)" }}>
                  <span>{t("home_version_label")}</span>
                  <Tooltip content={t("home_current_version", { version: currentVersion })} relationship="description" positioning="above">
                    <span
                      tabIndex={0}
                      className="inline-flex min-h-6 items-center rounded px-1.5 font-mono font-semibold tabular-nums text-[var(--colorNeutralForeground2)] transition-all duration-150 hover:-translate-y-px hover:bg-[var(--colorBrandBackground2)] hover:text-[var(--colorBrandForeground1)] focus-visible:bg-[var(--colorBrandBackground2)] focus-visible:text-[var(--colorBrandForeground1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--colorBrandForeground1)] motion-reduce:transform-none motion-reduce:transition-none"
                    >
                      v{currentVersion}
                    </span>
                  </Tooltip>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                <Button
                  appearance="primary"
                  icon={updateStatus === "manual"
                    ? <Open24Regular />
                    : updateStatus === "available"
                    ? <ArrowDownload24Regular />
                    : <ArrowSync24Regular className={updateStatus === "checking" ? "animate-spin motion-reduce:animate-none" : undefined} />}
                  disabled={updateBusy}
                  onClick={updateStatus === "available" ? () => void installAvailableUpdate()
                    : updateStatus === "manual" ? () => openReleaseUrl(releaseUrl) : checkUpdate}
                >
                  {primaryUpdateLabel}
                </Button>
              </div>
            </div>

            <div
              className="flex min-w-0 items-center gap-2 border-t pt-3 text-sm"
              style={{
                borderColor: "var(--colorNeutralStroke2)",
                color: updateStatus === "error" ? "var(--colorPaletteRedForeground1)" : updateStatus === "ok" ? "var(--colorPaletteGreenForeground1)" : "var(--colorNeutralForeground2)",
              }}
            >
              {updateStatus === "ok" ? <span aria-hidden>✓</span> : updateStatus === "available" || updateStatus === "manual" ? <span aria-hidden>✦</span> : null}
              {updateStatus === "checking" ? t("home_update_checking") : updateStatus === "downloading" ? t("home_update_downloading", { progress: downloadTotal ? ` · ${Math.min(100, Math.floor(downloadBytes / downloadTotal * 100))}%` : "" }) : updateStatus === "installing" ? t("home_update_installing") : updateStatus === "available" ? t("home_update_available", { version: latestVersion }) : updateStatus === "manual" ? t("update_manual_release", { version: latestVersion }) : updateStatus === "ok" ? t("home_update_current", { version: currentVersion }) : updateStatus === "error" ? t("home_update_error") : t("home_update_idle")}
            </div>

            <div
              className="flex flex-wrap items-center gap-2 border-t pt-3"
              style={{ borderColor: "var(--colorNeutralStroke2)" }}
            >
              <Button
                className="transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                appearance="secondary"
                icon={
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.438 9.8 8.205 11.385.6.11.82-.26.82-.577v-2.234c-3.338.726-4.043-1.416-4.043-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.73.083-.73 1.205.085 1.84 1.237 1.84 1.237 1.07 1.835 2.807 1.305 3.492.998.108-.776.418-1.305.762-1.605-2.665-.3-5.467-1.334-5.467-5.93 0-1.31.468-2.38 1.235-3.22-.123-.303-.535-1.523.117-3.176 0 0 1.008-.322 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.873.12 3.176.77.84 1.233 1.91 1.233 3.22 0 4.61-2.807 5.625-5.48 5.92.43.372.823 1.103.823 2.222v3.293c0 .32.216.694.825.576C20.565 21.796 24 17.3 24 12 24 5.37 18.63 0 12 0z"
                    />
                  </svg>
                }
                onClick={openGithub}
                style={{ background: "var(--colorNeutralBackground1)" }}
              >
                GitHub
              </Button>
              <Button
                className="transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                appearance="secondary"
                icon={<DocumentText24Regular />}
                onClick={() => openReleaseUrl(GITHUB_RELEASES_URL)}
                style={{ background: "var(--colorNeutralBackground1)" }}
              >
                {t("home_update_log")}
              </Button>
              <Button
                className="transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                appearance="secondary"
                icon={<Sparkle24Regular />}
                onClick={() => setUpdateLogOpen(true)}
                style={{ background: "var(--colorNeutralBackground1)" }}
              >
                {t("home_recent_updates")}
              </Button>
            </div>

            {updateStatus === "downloading" && (
              <progress
                className="absolute inset-x-0 bottom-0 block h-1 w-full"
                value={downloadTotal ? Math.min(downloadBytes, downloadTotal) : undefined}
                max={downloadTotal ?? undefined}
                aria-label={t("update_download_progress")}
                style={{ accentColor: "var(--colorBrandBackground)" }}
              />
            )}
          </div>
        </section>
      </div>

      {updateLogOpen && (
        <UpdateLogDialog
          open
          onClose={() => setUpdateLogOpen(false)}
          onOpenRelease={openReleaseUrl}
        />
      )}

    </div>
  );
}
