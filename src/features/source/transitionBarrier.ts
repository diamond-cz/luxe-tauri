import { assertSourceInputsSettled, flushSourceInputs, sourceInputEpoch, SourceInputBlocked } from "./inputBuffers";
import { documentWriteFence, waitDocumentWrites, sealDocumentWrites } from "./documentWrites";

export interface SourceExitPorts {
  /** Immutable draft identities, not copied source strings or another document store. */
  drafts: () => readonly unknown[];
  dirty: () => boolean;
  confirmDiscard: () => Promise<boolean>;
}

function sameDrafts(before: readonly unknown[], after: readonly unknown[]) {
  return before.length === after.length && before.every((draft, i) => draft === after[i]);
}

/** The callback starts synchronously after the final check; do not await before
 * starting its actual navigation/host action. No document or input is discarded here. */
export async function sourceNavigationBarrier(action: () => void): Promise<void> {
  const epoch = sourceInputEpoch();
  await flushSourceInputs();
  assertSourceInputsSettled();
  if (sourceInputEpoch() !== epoch) throw new SourceInputBlocked("changed_during_flush");
  action();
}

/** Drain writes, then fence every asynchronous confirmation/settings flush.
 * Fresh input (even accepted back to clean), a new save, or a new draft prevents exit. */
export async function sourceExitBarrier(ports: SourceExitPorts, prepare: () => Promise<void>, commit: () => Promise<void>): Promise<void> {
  const inputEpoch = sourceInputEpoch();
  await flushSourceInputs();
  assertSourceInputsSettled();
  if (sourceInputEpoch() !== inputEpoch) throw new SourceInputBlocked("changed_during_flush");
  await waitDocumentWrites();
  assertSourceInputsSettled();
  if (sourceInputEpoch() !== inputEpoch) throw new SourceInputBlocked("changed_during_flush");
  const drafts = ports.drafts();
  const writes = documentWriteFence();
  const assertUnchanged = () => {
    assertSourceInputsSettled();
    const currentWrites = documentWriteFence();
    if (sourceInputEpoch() !== inputEpoch || currentWrites.pending !== 0 || currentWrites.epoch !== writes.epoch
      || !sameDrafts(drafts, ports.drafts())) throw new SourceInputBlocked("changed_during_flush");
  };
  if (ports.dirty() && !await ports.confirmDiscard()) throw new SourceInputBlocked("unsaved");
  assertUnchanged();
  await prepare();
  assertUnchanged();
  let reopen: () => void;
  try { reopen = sealDocumentWrites(writes.epoch); }
  catch { throw new SourceInputBlocked("changed_during_flush"); }
  try { await commit(); }
  catch (error) { reopen(); throw error; }
}
