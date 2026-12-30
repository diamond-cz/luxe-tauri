import { create } from "zustand";

export type SourceFeedbackReason = "composition" | "invalid_input" | "settling" | "changed_during_flush" | "error";
export interface SourceFeedback { id: number; reason: SourceFeedbackReason; message: string }
interface SourceFeedbackState {
  notice: SourceFeedback | null;
  show: (reason: SourceFeedbackReason, message: string) => void;
  dismiss: (id: number) => void;
}
let sequence = 0;
/** One transient, replaceable notice. No history, timer, persistence or document data. */
export const useSourceFeedbackStore = create<SourceFeedbackState>(set => ({
  notice: null,
  show: (reason, message) => set(state => state.notice?.reason === "error" && reason !== "error"
    ? state : { notice: { id: ++sequence, reason, message } }),
  dismiss: id => set(state => state.notice?.id === id ? { notice: null } : state),
}));
