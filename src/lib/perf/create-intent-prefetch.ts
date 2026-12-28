/**
 * Hover/focus intent prefetch (UX checklist §10, TODO row 45):
 * warming what a row will open — file contents, folder listings,
 * table schema/rows — only once the pointer or focus dwells on the
 * row, so sweeping across a list never fires a request per row.
 * Leaving before the dwell cancels; each key loads once until it
 * fails, and a failure clears the key so the next dwell retries.
 * Idle panel-chunk prefetch stays sequential in the panel registry
 * scheduler, so intent work never queues behind idle work.
 */
export interface IntentPrefetch {
  schedule: (key: string, load: () => Promise<unknown> | unknown) => void;
  cancel: (key: string) => void;
}

export function createIntentPrefetch(options?: {
  delayMs?: number;
  setTimer?: (run: () => void, delayMs: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}): IntentPrefetch {
  const delayMs = options?.delayMs ?? 80;
  const setTimer =
    options?.setTimer ?? ((run: () => void, delay: number) => setTimeout(run, delay));
  const clearTimer =
    options?.clearTimer ??
    ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const pending = new Map<string, unknown>();
  const settled = new Set<string>();

  return {
    schedule(key, load) {
      if (pending.has(key) || settled.has(key)) return;
      const timer = setTimer(() => {
        pending.delete(key);
        settled.add(key);
        Promise.resolve()
          .then(load)
          .catch(() => settled.delete(key));
      }, delayMs);
      pending.set(key, timer);
    },
    cancel(key) {
      const timer = pending.get(key);
      if (timer === undefined) return;
      clearTimer(timer);
      pending.delete(key);
    },
  };
}
