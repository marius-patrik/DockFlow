import { clampSeek } from './clamp-seek';

/** One frame forward/back at the stream fps (24 assumed when unknown). */
export function frameStepTarget(
  positionSec: number,
  fps: number | null,
  direction: 1 | -1,
  durationSec: number,
): number {
  const rate = fps && Number.isFinite(fps) && fps > 0 && fps <= 240 ? fps : 24;
  // Land mid-frame so the displayed frame is unambiguous after seeking.
  const frame = Math.round(positionSec * rate) + direction;
  return clampSeek((frame + 0.5) / rate, durationSec);
}
