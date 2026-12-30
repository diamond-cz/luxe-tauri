import { confirm } from "@tauri-apps/plugin-dialog";
import { assertSourceInputsSettled, sourceInputBlockReason, SourceInputBlocked } from "@/features/source/inputBuffers";
import { useSourceFeedbackStore, type SourceFeedbackReason } from "@/stores/sourceFeedbackStore";
import { sourceExitBarrier, sourceNavigationBarrier } from "@/features/source/transitionBarrier";
import { sourceDraftDirty } from "@/features/source/documentSession";
import { useDocumentStore } from "@/stores/documentStore";
import { i18n } from "@/locales/i18n";

let exitCommitting = false;

/** Shared feedback only; never relaxes input, disk or exit protection. */
export function reportSourceBlocked(error: unknown, onPublished?: (dismiss: () => void) => void): string {
  if (error instanceof SourceInputBlocked && error.code === "unsaved") return "";
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  let reason: SourceFeedbackReason = "error";
  if (code === "composition" || code === "changed_during_flush") reason = code;
  else if (code === "invalid_input" || code === "input_pending") reason = sourceInputBlockReason() ?? "changed_during_flush";
  const text = reason === "error" ? error instanceof Error ? error.message : String(error)
    : String(i18n.t(`document.feedback.${reason}`));
  const feedback = useSourceFeedbackStore.getState(), previous = feedback.notice;
  feedback.show(reason, text);
  const published = useSourceFeedbackStore.getState().notice;
  if (published && published !== previous) onPublished?.(() => useSourceFeedbackStore.getState().dismiss(published.id));
  return text;
}

/** Synchronous receivers cannot await input ACK. Refuse before any mutation. */
export function sourceTransitionReady({ feedback = true }: { feedback?: boolean } = {}): boolean {
  try {
    if (exitCommitting) throw new SourceInputBlocked("changed_during_flush");
    assertSourceInputsSettled();
    const { notice, dismiss } = useSourceFeedbackStore.getState();
    if (feedback && notice && notice.reason !== "error") dismiss(notice.id);
    return true;
  }
  catch (error) { if (feedback) reportSourceBlocked(error); return false; }
}

export function protectSourceClick(event: { target: EventTarget | null; preventDefault: () => void; stopPropagation: () => void }): void {
  // Input/caret interaction is never blocked. Other clicks (including a card
  // collapse that would unmount a rejected value) must not discard local input.
  const target = event.target as HTMLElement | null;
  if (target?.closest?.("input, textarea, [data-source-input-barrier], [data-source-input-passive]")) return;
  if (!sourceTransitionReady()) { event.preventDefault(); event.stopPropagation(); }
}

export async function runSourceNavigation(action: () => void): Promise<boolean> {
  const previousNotice = useSourceFeedbackStore.getState().notice;
  try {
    if (exitCommitting) throw new SourceInputBlocked("changed_during_flush");
    await sourceNavigationBarrier(action);
    if (previousNotice && previousNotice.reason !== "error") useSourceFeedbackStore.getState().dismiss(previousNotice.id);
    return true;
  }
  catch (error) { reportSourceBlocked(error); return false; }
}

let exitPending = false;
export async function runSourceExit(prepare: () => Promise<void>, commit: () => Promise<void>): Promise<void> {
  if (exitPending || exitCommitting) throw new SourceInputBlocked("changed_during_flush");
  exitPending = true;
  try {
    await sourceExitBarrier({
      drafts: () => Object.values(useDocumentStore.getState().sessions).map(session => session.draft),
      dirty: () => Object.values(useDocumentStore.getState().sessions).some(session => sourceDraftDirty(session.draft)),
      confirmDiscard: () => confirm(String(i18n.t("document.confirm.discard_exit")), { title: "LUXE", kind: "warning" }),
    }, prepare, async () => {
      // The host call is now authorized and may tear down asynchronously. Keep
      // the UI inert after success, so input cannot arrive in that final gap.
      exitCommitting = true;
      const root = typeof document === "undefined" ? null : document.getElementById("root");
      const wasInert = root?.inert ?? false;
      if (root) root.inert = true;
      try { await commit(); }
      catch (error) {
        exitCommitting = false;
        if (root) root.inert = wasInert;
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof SourceInputBlocked) error.message = String(i18n.t(error.code === "unsaved" ? "font_cancel" : "document.error.input_pending"));
    reportSourceBlocked(error); throw error;
  }
  finally { exitPending = false; }
}
