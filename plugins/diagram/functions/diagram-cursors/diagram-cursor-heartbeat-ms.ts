/**
 * Heartbeat cadence for a stationary diagram cursor: half the stale
 * window, capped at 1s so a peer using the minimum stale setting
 * (2s) still sees two beats per window, floored at 250ms so a tiny
 * stale window cannot turn presence into a frame flood. An unusable
 * stale window falls back to the 1s cap.
 */
export function diagramCursorHeartbeatMs(staleMs: number): number {
  if (!Number.isFinite(staleMs) || staleMs <= 0) return 1000;
  return Math.min(1000, Math.max(250, Math.floor(staleMs / 2)));
}
