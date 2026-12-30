import { assertSourceInputsSettled, sourceInputEpoch } from "@/features/source/inputBuffers";
import { sourceDraftDirty } from "@/features/source/documentSession";
import { documentWriteFence } from "@/features/source/documentWrites";
import { retainDocumentSnapshot, useDocumentStore } from "@/stores/documentStore";
import { DocumentFileError, refreshDocumentFile, releaseDocumentFile } from "@/ipc/text";
import { cppClearCache } from "@/ipc/cppParser";

type Listener = (error: string | null) => void;
/** One serial probe loop for mounted .h readers only, no catalogue/text cache.
 * The existing store bounds canonical sessions to 16; aliases share a probe.
 */
const readers = new Map<string, Set<Listener>>();
let timer: ReturnType<typeof setTimeout> | undefined;
let running = false;
const visible = () => typeof document !== "undefined" && document.visibilityState !== "hidden";
const notify = (path: string, error: string | null) => readers.get(path)?.forEach(listener => listener(error));
const inputReady = () => { try { assertSourceInputsSettled(); return true; } catch { return false; } };
function schedule() {
  if (!readers.size || timer !== undefined || running) return;
  timer = setTimeout(() => { timer = undefined; void probe(); }, 1500);
}
async function probe() {
  if (running) return;
  running = true;
  try {
    if (!visible()) return;
    for (const [path, owners] of [...readers]) {
      const previous = useDocumentStore.getState().sessions[path];
      const fence = documentWriteFence(), epoch = sourceInputEpoch();
      if (!previous?.baseline || sourceDraftDirty(previous.draft) || fence.pending || !inputReady()) continue;
      const current = () => readers.get(path) === owners && visible()
        && useDocumentStore.getState().sessions[path] === previous && !sourceDraftDirty(previous.draft)
        && documentWriteFence().epoch === fence.epoch && !documentWriteFence().pending
        && sourceInputEpoch() === epoch && inputReady();
      let release: (() => void) | undefined;
      let token: string | undefined;
      try {
        release = retainDocumentSnapshot(previous.draft);
        const file = await refreshDocumentFile(previous.baseline.disk_token);
        token = file?.disk_token;
        if (!current()) continue;
        if (file) {
          if (file.canonical_path !== path) throw new DocumentFileError("conflict", "source canonical target changed");
          // Equal-size/equal-mtime writes must not reuse a disk parser cache entry.
          await cppClearCache();
          if (!current()) continue;
          if (useDocumentStore.getState().refresh(path, previous, file.text, file)) token = undefined;
        }
        notify(path, null);
      } catch (reason) {
        if (current()) notify(path, reason instanceof Error ? reason.message : String(reason));
      } finally {
        try { if (token) await releaseDocumentFile(token).catch(error => console.warn("release unused refresh baseline", error)); }
        finally { release?.(); }
      }
    }
  } finally { running = false; schedule(); }
}
const wake = () => {
  if (timer !== undefined) { clearTimeout(timer); timer = undefined; }
  void probe();
};
export function retainHeaderRefresh(path: string, onError: Listener): () => void {
  if (!/\.h$/i.test(path) || typeof window === "undefined" || typeof document === "undefined") return () => {};
  let owners = readers.get(path);
  if (!owners) { owners = new Set(); readers.set(path, owners); }
  owners.add(onError);
  if ([...readers.values()].reduce((count, items) => count + items.size, 0) === 1) {
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
  }
  schedule();
  let released = false;
  return () => {
    if (released) return; released = true;
    owners!.delete(onError);
    if (!owners!.size) readers.delete(path);
    if (!readers.size) {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    }
  };
}
