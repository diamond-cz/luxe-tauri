import { hideMainWindowCommand, quitAppCommand, restartAppCommand } from "@/ipc/shell";
import { flushStateNow } from "@/ipc/stateIo";
import { sourceInputEpoch, assertSourceInputsSettled, SourceInputBlocked } from "@/features/source/inputBuffers";
import { runSourceExit, runSourceNavigation } from "./sourceTransitions";

/** Guarded application actions. UI callers must not invoke lifecycle commands directly. */
export const hideMainWindow = async () => {
  if (!await runSourceNavigation(() => {})) throw new SourceInputBlocked("invalid_input");
  const epoch = sourceInputEpoch();
  assertSourceInputsSettled();
  await flushStateNow();
  assertSourceInputsSettled();
  if (sourceInputEpoch() !== epoch) throw new SourceInputBlocked("changed_during_flush");
  await hideMainWindowCommand();
};

export const quitApp = () => runSourceExit(flushStateNow, quitAppCommand);
export const restartApp = () => runSourceExit(flushStateNow, restartAppCommand);
