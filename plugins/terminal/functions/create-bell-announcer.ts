/**
 * Coalesces terminal bell bursts into screen-reader announcements:
 * the first bell announces immediately, bells inside the quiet window
 * fold into one follow-up carrying the burst count, so a program
 * ringing in a loop never floods the live region.
 */
export function createBellAnnouncer(
  announce: (count: number) => void,
  quietMs = 1500,
  schedule: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms),
  cancel: (handle: unknown) => void = (handle) =>
    clearTimeout(handle as ReturnType<typeof setTimeout>),
) {
  let pending = 0;
  let timer: unknown = null;
  const flush = () => {
    timer = null;
    if (pending > 0) announce(pending);
    pending = 0;
  };
  return {
    ring() {
      pending += 1;
      if (timer === null) {
        announce(pending);
        pending = 0;
        timer = schedule(flush, quietMs);
      }
    },
    dispose() {
      if (timer !== null) cancel(timer);
      timer = null;
      pending = 0;
    },
  };
}
