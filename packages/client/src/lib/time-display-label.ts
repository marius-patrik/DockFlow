import { formatPlaybackTime } from './format-playback-time';
import type { TimeDisplayMode } from './video-playback';

export function timeDisplayLabel(
  positionSec: number,
  durationSec: number,
  mode: TimeDisplayMode,
  showMs = false,
): string {
  if (mode === 'remaining') {
    const left = Math.max(0, durationSec - positionSec);
    return `-${formatPlaybackTime(left, showMs)} / ${formatPlaybackTime(durationSec, showMs)}`;
  }
  if (mode === 'total') return formatPlaybackTime(durationSec, showMs);
  return `${formatPlaybackTime(positionSec, showMs)} / ${formatPlaybackTime(durationSec, showMs)}`;
}
