/** One active parse and one latest queued snapshot per mounted editor owner.
 * Canceling a caller does not undo an invoke: the resulting immutable handle is released. */
export function latestSourceParser<I, O>(parse: (input: I) => Promise<O>, release: (output: O) => void,
  wait: (milliseconds: number) => Promise<void> = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))) {
  let generation = 0;
  let running = false;
  let pending: { input: I; generation: number; resolve: (value: O | null) => void; reject: (error: unknown) => void } | null = null;
  const cancel = () => { generation++; pending?.resolve(null); pending = null; };
  const drain = async () => {
    if (running) return;
    running = true;
    try {
      while (pending) {
        const job = pending; pending = null;
        try {
          let result!: O;
          let produced = false;
          let attempts = 0;
          while (true) {
            try { result = await parse(job.input); produced = true; break; }
            catch (error) {
              const busy = error as { code?: string; retryAfterMs?: number } | null;
              if (busy?.code !== "parse_busy" || ++attempts > 2 || job.generation !== generation) throw error;
              await wait(Math.max(1, Math.min(500, busy.retryAfterMs ?? 120)));
              if (job.generation !== generation) break;
            }
          }
          if (job.generation !== generation) {
            if (produced) release(result);
            job.resolve(null);
          } else job.resolve(result);
        } catch (error) {
          if (job.generation !== generation) job.resolve(null); else job.reject(error);
        }
      }
    } finally { running = false; }
  };
  return {
    cancel,
    load(input: I): Promise<O | null> {
      cancel();
      return new Promise((resolve, reject) => { pending = { input, generation, resolve, reject }; void drain(); });
    },
  };
}
