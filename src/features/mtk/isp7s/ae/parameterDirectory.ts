import type { Isp7sAeDirectory, Isp7sAeHeader } from "@/types/isp7s";

export function selectableAeHeaders(directory: Isp7sAeDirectory): Isp7sAeHeader[] {
  const ids = new Set<number>();
  return directory.headers.filter(header => {
    if (header.param_id === null) return false;
    if (!Number.isSafeInteger(header.param_id) || header.param_id < 0 || ids.has(header.param_id)) throw Error("isp7s.ae_duplicate_id");
    ids.add(header.param_id);
    return true;
  }).sort((a, b) => a.param_id! - b.param_id!);
}

// One active scan and one latest pending request, no completed-result cache.
// Stale requests can finish native IO but cannot publish a directory or selection.
export function createAeDirectoryLoader<Input = string>(scan: (path: Input) => Promise<Isp7sAeDirectory>) {
  type Request = { path: Input; generation: number; resolve: (value: Isp7sAeDirectory | null) => void; reject: (reason: unknown) => void };
  let generation = 0, active = false, pending: Request | undefined;
  async function pump(request: Request) {
    active = true;
    try {
      const value = await scan(request.path);
      request.resolve(request.generation === generation ? value : null);
    } catch (error) {
      if (request.generation === generation) request.reject(error); else request.resolve(null);
    } finally {
      active = false;
      const next = pending; pending = undefined;
      if (next) void pump(next);
    }
  }
  return {
    load(path: Input) {
      const id = ++generation;
      pending?.resolve(null); pending = undefined;
      return new Promise<Isp7sAeDirectory | null>((resolve, reject) => {
        const request = { path, generation: id, resolve, reject };
        if (active) pending = request; else void pump(request);
      });
    },
    cancel() { generation++; pending?.resolve(null); pending = undefined; },
  };
}
