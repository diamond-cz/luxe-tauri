/** One active parse and one latest queued snapshot per mounted editor owner.
 * Canceling a caller does not undo an invoke: the resulting immutable handle is released. */
export function latestSourceParser<I, O>(parse: (input: I) => Promise<O>, release: (output: O) => void) {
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
          const result = await parse(job.input);
          if (job.generation !== generation) { release(result); job.resolve(null); }
          else job.resolve(result);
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
