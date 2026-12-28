/**
 * Deferred, deduped notice for Sheet snapshot failures.
 *
 * Sidebar sections read the workbook during render
 * (`snapshot()?.calculation` etc.), so a snapshot failure must never
 * notify synchronously: a toast add inside render updates ToastList
 * while another component is rendering (React warning, Patrik
 * 2026-12-28 21:59). Scheduling on a microtask moves the toast past
 * the render commit, and deduping while one notice is pending keeps
 * a section re-render loop from queueing a toast per render.
 */
export function createDeferredNotice(
  notify: () => void,
  schedule: (run: () => void) => void = (run) => queueMicrotask(run),
): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    schedule(() => {
      pending = false;
      notify();
    });
  };
}
