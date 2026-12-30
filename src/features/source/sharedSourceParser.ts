import { latestSourceParser } from "./latestSourceParser";

interface SnapshotInput { filePath: string; sessionId: number; version: number; text: string }
export interface SharedSourceSnapshot<O> { result: Promise<O | null>; release: () => void }

/** Immutable parse leases, not another document store.
 * One native worker globally; at most 32 live/in-flight entries. Queued inputs
 * borrow the caller's already-budgeted document reservation. No completed cache:
 * the last owner releases its handle, and canceled queued input is discarded.
 */
export function createSharedSourceParser<I extends SnapshotInput, O>(parse: (input: I) => Promise<O>, releaseOutput: (result: O) => void) {
  type Entry = { key: string; input?: I; owners: number; running: boolean; done: boolean; output?: O;
    result: Promise<O | null>; resolve: (result: O | null) => void; reject: (reason: unknown) => void };
  const entries = new Map<string, Entry>();
  const retained = new Set<Entry>();
  const queue: Entry[] = [];
  const runner = latestSourceParser(parse, releaseOutput);
  let active = false;
  const remove = (entry: Entry) => {
    retained.delete(entry);
    if (entries.get(entry.key) === entry) entries.delete(entry.key);
  };
  async function pump() {
    if (active) return;
    active = true;
    try {
      while (queue.length) {
        const entry = queue.shift()!;
        if (!entry.owners || !entry.input) continue;
        entry.running = true;
        const input = entry.input; entry.input = undefined;
        try {
          const output = await runner.load(input);
          entry.done = true;
          if (!entry.owners) {
            if (output !== null) releaseOutput(output);
            remove(entry); entry.resolve(null);
          } else {
            if (output !== null) entry.output = output;
            entry.resolve(output);
          }
        } catch (reason) {
          entry.done = true; remove(entry); entry.reject(reason);
        } finally { entry.running = false; }
      }
    } finally { active = false; }
  }
  return {
    acquire(input: I): SharedSourceSnapshot<O> {
      const key = JSON.stringify([input.filePath, input.sessionId, input.version]);
      let entry = entries.get(key);
      // A canceled in-flight job cannot be reauthorized by a later remount.
      if (!entry || !entry.owners) {
        if (retained.size >= 32) throw Object.assign(new Error("source snapshot owner budget exhausted"), { code: "capacity" });
        let resolve!: Entry["resolve"], reject!: Entry["reject"];
        const result = new Promise<O | null>((yes, no) => { resolve = yes; reject = no; });
        entry = { key, input, owners: 0, running: false, done: false, result, resolve, reject };
        entries.set(key, entry); retained.add(entry); queue.push(entry);
      }
      const owned = entry;
      owned.owners++;
      void pump();
      let released = false;
      return { result: owned.result, release() {
        if (released) return; released = true;
        if (--owned.owners) return;
        if (owned.done) {
          if (owned.output !== undefined) releaseOutput(owned.output);
          remove(owned);
        } else if (!owned.running) {
          const at = queue.indexOf(owned); if (at >= 0) queue.splice(at, 1);
          owned.input = undefined; remove(owned); owned.resolve(null);
        } else {
          // Stops congestion retries; an already-started invoke must still settle.
          runner.cancel();
        }
      } };
    },
  };
}
