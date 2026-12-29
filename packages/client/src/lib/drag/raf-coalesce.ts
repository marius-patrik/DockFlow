/**
 * Coalesce a burst of calls (pointermove can fire far above display
 * rate) into at most one call per animation frame, latest value
 * wins. `flush` runs the pending value synchronously (drag end must
 * land on the exact final position); `cancel` drops it.
 */
export interface RafCoalesced<T> {
  schedule: (value: T) => void;
  flush: () => void;
  cancel: () => void;
}

export function rafCoalesce<T>(
  apply: (value: T) => void,
  requestFrame: (callback: () => void) => number = (callback) => requestAnimationFrame(callback),
  cancelFrame: (handle: number) => void = (handle) => cancelAnimationFrame(handle),
): RafCoalesced<T> {
  let handle: number | null = null;
  let pending: { value: T } | null = null;
  const run = () => {
    handle = null;
    if (!pending) return;
    const { value } = pending;
    pending = null;
    apply(value);
  };
  return {
    schedule(value) {
      pending = { value };
      if (handle === null) handle = requestFrame(run);
    },
    flush() {
      if (handle !== null) cancelFrame(handle);
      run();
    },
    cancel() {
      if (handle !== null) cancelFrame(handle);
      handle = null;
      pending = null;
    },
  };
}
