/**
 * Idle auto-lock: calls `onLock` after `minutes` without pointer/keyboard
 * activity (0 = disabled). Returns a dispose function.
 */
export function startAutoLock(
  minutes: number,
  onLock: () => void,
  onDeadline?: (deadlineMs: number | null) => void,
): () => void {
  if (minutes <= 0 || typeof window === 'undefined') {
    onDeadline?.(null);
    return () => undefined;
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const arm = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onLock, minutes * 60_000);
    onDeadline?.(Date.now() + minutes * 60_000);
  };
  const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
  for (const event of events) window.addEventListener(event, arm, { passive: true });
  arm();
  return () => {
    onDeadline?.(null);
    if (timer) clearTimeout(timer);
    for (const event of events) window.removeEventListener(event, arm);
  };
}
