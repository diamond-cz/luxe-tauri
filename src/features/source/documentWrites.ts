/** Serializes writes per source, not keystrokes. Failed writes never poison later requests. */
const writes = new Map<string, Promise<unknown>>();
const depths = new Map<string, number>();
let pendingCount = 0;
let pendingBytes = 0;
let writeEpoch = 0;
const operations = new Map<symbol, Promise<unknown>>();
let operationBytes = 0;
let sealed = false;
const closed = () => Object.assign(new Error("document-operations-closed"), { code: "operation_blocked" });
export interface DocumentOperation {
  reserve: (bytes: number) => void;
  check: () => void;
}
/** Registers synchronously before the first await, covering flush/capture,
 * target preparation, nested queue work, cache/lease cleanup and final settle.
 * Operation bodies await their own work, never waitDocumentWrites (self-deadlock). */
export function runDocumentOperation<T>(run: (operation: DocumentOperation) => Promise<T>): Promise<T> {
  if (sealed) return Promise.reject(closed());
  if (operations.size >= 32) return Promise.reject(Object.assign(new Error("document-operation-capacity"), { code: "capacity" }));
  const id = Symbol("document-operation");
  let reserved = 0;
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const pending = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  operations.set(id, pending); writeEpoch++;
  const check = () => { if (sealed || !operations.has(id)) throw closed(); };
  const settle = () => { operations.delete(id); operationBytes -= reserved; writeEpoch++; };
  try {
    Promise.resolve(run({ check, reserve(bytes) {
      check();
      if (!Number.isSafeInteger(bytes) || bytes < 0 || operationBytes - reserved + bytes > 64 * 1024 * 1024)
        throw Object.assign(new Error("document-operation-capacity"), { code: "capacity" });
      operationBytes += bytes - reserved; reserved = bytes;
    } })).then(value => { settle(); resolve(value); }, error => { settle(); reject(error); });
  } catch (error) { settle(); reject(error); }
  return pending;
}
export function documentWriteFence() { return { epoch: writeEpoch, pending: pendingCount + operations.size, operations: operations.size }; }
/** Atomically closes admission after the final fence. Success stays closed until
 * native teardown; a rejected host call releases admission for a safe retry. */
export function sealDocumentWrites(epoch: number): () => void {
  if (sealed || pendingCount || operations.size || writeEpoch !== epoch) throw closed();
  sealed = true; writeEpoch++;
  let released = false;
  return () => { if (!released) { released = true; sealed = false; writeEpoch++; } };
}
export async function waitDocumentWrites(): Promise<void> {
  let failure: unknown;
  let failed = false;
  // Settle every observed queue, including queues added during the wait. A
  // failed save is not permission to skip another pending write and exit.
  while (writes.size || operations.size) {
    const results = await Promise.allSettled([...new Set([...writes.values(), ...operations.values()])]);
    for (const result of results) if (result.status === "rejected") { failed = true; failure ??= result.reason; }
  }
  if (failed) throw failure ?? new Error("document-write-failed");
}

export function queueDocumentWrite<T>(path: string, write: () => Promise<T>, estimatedBytes = 0): Promise<T> {
  if (sealed) return Promise.reject(closed());
  if ((depths.get(path) ?? 0) >= 8 || pendingCount >= 32 || pendingBytes + estimatedBytes > 64 * 1024 * 1024)
    return Promise.reject(Object.assign(new Error("document-write-queue-capacity"), { code: "capacity" }));
  depths.set(path, (depths.get(path) ?? 0) + 1);
  pendingCount++; writeEpoch++;
  pendingBytes += estimatedBytes;
  const pending = (writes.get(path) ?? Promise.resolve()).catch(() => {}).then(write);
  writes.set(path, pending);
  void pending.finally(() => {
    if (writes.get(path) === pending) writes.delete(path);
    const depth = (depths.get(path) ?? 1) - 1;
    if (depth) depths.set(path, depth); else depths.delete(path);
    pendingCount--; pendingBytes -= estimatedBytes; writeEpoch++;
  }).catch(() => {});
  return pending;
}
