/** Serializes writes per source, not keystrokes. Failed writes never poison later requests. */
const writes = new Map<string, Promise<unknown>>();
const depths = new Map<string, number>();
let pendingCount = 0;
let pendingBytes = 0;
let writeEpoch = 0;
export function documentWriteFence() { return { epoch: writeEpoch, pending: pendingCount }; }
export async function waitDocumentWrites(): Promise<void> {
  let failure: unknown;
  let failed = false;
  // Settle every observed queue, including queues added during the wait. A
  // failed save is not permission to skip another pending write and exit.
  while (writes.size) {
    const results = await Promise.allSettled([...writes.values()]);
    for (const result of results) if (result.status === "rejected") { failed = true; failure ??= result.reason; }
  }
  if (failed) throw failure ?? new Error("document-write-failed");
}

export function queueDocumentWrite<T>(path: string, write: () => Promise<T>, estimatedBytes = 0): Promise<T> {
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
