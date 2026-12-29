import type { ImageMetadataContext } from "@/ipc/imageScan";

type Load = (paths: string[], keys: string[], context: ImageMetadataContext) => Promise<Record<string, Record<string, string>>>;

/** At most one active and one latest pending single-key read per mounted workspace.
 * Cancellation fences publication; it does not claim to physically abort native IO. */
export function createImageParamIdLoader(load: Load) {
  type Request = { path: string; context: ImageMetadataContext; generation: number;
    resolve: (data: Record<string, string> | null) => void; reject: (error: unknown) => void };
  let generation = 0, active = false, pending: Request | undefined;
  async function pump(request: Request) {
    active = true;
    try {
      const batch = await load([request.path], ["AE_TAG_AEDB_ID"], request.context);
      request.resolve(request.generation === generation ? batch[request.path] ?? {} : null);
    } catch (error) { if (request.generation === generation) request.reject(error); else request.resolve(null); }
    finally {
      active = false;
      const next = pending; pending = undefined;
      if (next) void pump(next);
    }
  }
  return {
    load(path: string, context: ImageMetadataContext) {
      const ticket = ++generation;
      pending?.resolve(null); pending = undefined;
      return new Promise<Record<string, string> | null>((resolve, reject) => {
        const request = { path, context, generation: ticket, resolve, reject };
        if (active) pending = request; else void pump(request);
      });
    },
    cancel() { generation++; pending?.resolve(null); pending = undefined; },
  };
}
