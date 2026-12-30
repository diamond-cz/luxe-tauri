/** Focused controls own transient input; the document store owns accepted edits.
 * The registry stores callbacks, never a second document text snapshot. */
export interface SourceInputBuffer {
  pending: () => boolean;
  composing: () => boolean;
  flush: () => boolean | Promise<boolean>;
  settling?: () => boolean;
}
const buffers = new Map<symbol, SourceInputBuffer>();
const completionListeners = new Set<() => void>();
export function subscribeSourceInputCompletion(listener: () => void): () => void {
  completionListeners.add(listener);
  return () => { completionListeners.delete(listener); };
}
function completed() {
  for (const listener of completionListeners) {
    try { listener(); } catch (error) { console.warn("source input feedback listener", error); }
  }
}
export function sourceInputBlockReason(): "composition" | "invalid_input" | "settling" | null {
  const active = [...buffers.values()];
  if (active.some(buffer => buffer.composing())) return "composition";
  const pending = active.filter(buffer => buffer.pending());
  return pending.length ? pending.every(buffer => buffer.settling?.()) ? "settling" : "invalid_input" : null;
}
let inputEpoch = 0;
export function sourceInputChanged(): void { inputEpoch++; }
export function registerSourceInput(buffer: SourceInputBuffer): () => void {
  const id = Symbol("source-input");
  buffers.set(id, buffer);
  inputEpoch++;
  return () => { if (buffers.delete(id)) { inputEpoch++; completed(); } };
}
export class SourceInputBlocked extends Error {
  constructor(readonly code: "composition" | "invalid_input" | "changed_during_flush" | "unsaved") { super(code); }
}

/** Composition is fail-closed before any commit. No transition may discard input. */
export async function flushSourceInputs(): Promise<void> {
  const active = [...buffers.values()];
  if (active.some(buffer => buffer.composing())) throw new SourceInputBlocked("composition");
  const epoch = inputEpoch;
  for (const buffer of active) {
    if (!buffer.pending()) continue;
    if (!await buffer.flush()) throw new SourceInputBlocked("invalid_input");
    if (inputEpoch !== epoch) throw new SourceInputBlocked("changed_during_flush");
  }
  if (inputEpoch !== epoch) throw new SourceInputBlocked("changed_during_flush");
  if ([...buffers.values()].some(buffer => buffer.composing() || buffer.pending())) throw new SourceInputBlocked("invalid_input");
}

export function sourceInputEpoch(): number { return inputEpoch; }
export function assertSourceInputsSettled(): void {
  if ([...buffers.values()].some(buffer => buffer.composing())) throw new SourceInputBlocked("composition");
  if ([...buffers.values()].some(buffer => buffer.pending())) throw new SourceInputBlocked("invalid_input");
}

export interface SourceInputOptions {
  value: () => string;
  pending: () => boolean;
  commit: () => boolean | Promise<boolean>;
  /** Identity of the rendered source/field and side-effect callbacks. */
  projection?: readonly unknown[];
}

/** Single-control ACK/dedup state; shared by React controls and behavior tests. */
export function createSourceInputBuffer(options: () => SourceInputOptions) {
  let composing = false;
  let acknowledged: string | undefined;
  let unregister: (() => void) | undefined;
  let inFlight: Promise<boolean> | undefined;
  let generation = 0;
  let editCommit: SourceInputOptions["commit"] | undefined;
  const pending = () => composing || options().pending() && acknowledged !== options().value();
  const flush = (): Promise<boolean> => {
    if (composing) return Promise.resolve(false);
    if (inFlight) return inFlight;
    if (!pending()) { completed(); return Promise.resolve(true); }
    const submitted = options().value();
    const submittedGeneration = generation;
    // Invoke synchronously so an input event before a microtask cannot change what
    // commit reads. Install the shared Promise first, including reentrant flushes.
    let resolve!: (accepted: boolean) => void;
    const result = new Promise<boolean>(done => { resolve = done; });
    inFlight = result;
    const settle = (accepted: boolean) => {
      const unchanged = generation === submittedGeneration && options().value() === submitted;
      if (accepted === true && unchanged) { acknowledged = submitted; editCommit = undefined; }
      inFlight = undefined;
      completed();
      resolve(accepted === true && unchanged);
    };
    try { Promise.resolve((editCommit ?? options().commit)()).then(settle, () => settle(false)); }
    catch { settle(false); }
    return result;
  };
  const activate = () => {
    unregister ??= registerSourceInput({ pending: () => Boolean(inFlight) || pending(), composing: () => composing, settling: () => Boolean(inFlight), flush });
  };
  const changed = () => { activate(); editCommit ??= options().commit; generation++; acknowledged = undefined; sourceInputChanged(); };
  return {
    activate, flush,
    // ACK acceptance and permission to perform a later UI action are different
    // receipts. This also fences already-resolved/no-op flushes after dispose.
    actionReceipt() {
      const at = generation;
      const projection = [...(options().projection ?? [])];
      return () => {
        const current = options().projection ?? [];
        return generation === at && projection.length === current.length
          && projection.every((value, index) => Object.is(value, current[index]));
      };
    },
    changed,
    compositionStart() { changed(); composing = true; },
    compositionEnd() { composing = false; generation++; sourceInputChanged(); },
    composing: () => composing,
    reset() { generation++; editCommit = undefined; acknowledged = options().value(); composing = false; sourceInputChanged(); completed(); },
    dispose() { generation++; unregister?.(); unregister = undefined; },
  };
}

export function sourceInputBufferCount(): number { return buffers.size; }
