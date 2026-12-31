import type { TimeshiftBufferStats } from './video-recording';

/** Clamp a requested "seconds behind live" into the buffered window.
 * 0 = live edge. Returns null when nothing is buffered yet. */
export function clampBehindLive(requestedSec: number, stats: TimeshiftBufferStats): number | null {
  if (stats.segmentCount === 0) return null;
  if (!Number.isFinite(requestedSec)) return 0;
  return Math.min(stats.maxBehindLiveSec, Math.max(0, requestedSec));
}
