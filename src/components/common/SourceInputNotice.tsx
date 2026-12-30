import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { assertSourceInputsSettled, subscribeSourceInputCompletion } from "@/features/source/inputBuffers";
import { useSourceFeedbackStore } from "@/stores/sourceFeedbackStore";
import { Toast } from "./Toast";

/** Non-modal and non-focusing. Only this leaf subscribes, not the workspace. */
export function SourceInputNotice() {
  const { t } = useTranslation();
  const notice = useSourceFeedbackStore(state => state.notice);
  useEffect(() => subscribeSourceInputCompletion(() => {
    const { notice, dismiss } = useSourceFeedbackStore.getState();
    if (!notice || !["composition", "invalid_input", "settling"].includes(notice.reason)) return;
    try { assertSourceInputsSettled(); dismiss(notice.id); } catch { /* Other controls still need attention. */ }
  }), []);
  const dismiss = useCallback(() => {
    if (notice) useSourceFeedbackStore.getState().dismiss(notice.id);
  }, [notice]);
  if (!notice) return null;
  return <Toast kind={notice.reason === "settling" || notice.reason === "changed_during_flush" ? "info" : "error"}
    title={t("document.feedback.title")} detail={notice.message} duration={0}
    dismissLabel={t("document.feedback.dismiss")} onClose={dismiss} />;
}
