import { confirm, message } from "@tauri-apps/plugin-dialog";
import { assertSourceInputsSettled, SourceInputBlocked } from "@/features/source/inputBuffers";
import { sourceExitBarrier, sourceNavigationBarrier } from "@/features/source/transitionBarrier";
import { sourceDraftDirty } from "@/features/source/documentSession";
import { useDocumentStore } from "@/stores/documentStore";
import { i18n } from "@/locales/i18n";

let exitCommitting = false;
let feedbackPending = false;

function explainBlocked(error: unknown) {
  if ((error instanceof SourceInputBlocked && error.code === "unsaved") || feedbackPending) return;
  const text = error instanceof SourceInputBlocked
    ? String(i18n.t("document.error.input_pending"))
    : error instanceof Error ? error.message : String(error);
  feedbackPending = true;
  void message(text, { title: "LUXE", kind: "warning" })
    .catch(reason => console.warn("source barrier feedback", reason))
    .finally(() => { feedbackPending = false; });
}

/** Synchronous receivers cannot await input ACK. Refuse before any mutation. */
export function sourceTransitionReady(): boolean {
  try {
    if (exitCommitting) throw new SourceInputBlocked("changed_during_flush");
    assertSourceInputsSettled(); return true;
  }
  catch (error) { explainBlocked(error); return false; }
}

export function protectSourceClick(event: { target: EventTarget | null; preventDefault: () => void; stopPropagation: () => void }): void {
  // Input/caret interaction is never blocked. Other clicks (including a card
  // collapse that would unmount a rejected value) must not discard local input.
  const target = event.target as HTMLElement | null;
  if (target?.closest?.("input, textarea, [data-source-input-barrier]")) return;
  if (!sourceTransitionReady()) { event.preventDefault(); event.stopPropagation(); }
}

export async function runSourceNavigation(action: () => void): Promise<boolean> {
  try {
    if (exitCommitting) throw new SourceInputBlocked("changed_during_flush");
    await sourceNavigationBarrier(action); return true;
  }
  catch (error) { explainBlocked(error); return false; }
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
    explainBlocked(error); throw error;
  }
  finally { exitPending = false; }
}
