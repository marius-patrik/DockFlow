import { clampSeek } from './clamp-seek';
import type { BufferedRange } from './video-playback';

/** Merge/clamp raw TimeRanges pairs into sorted display ranges. */
export function normalizeBufferedRanges(
  raw: Array<[number, number]>,
  durationSec: number,
): BufferedRange[] {
  const ranges = raw
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]) => ({
      startSec: clampSeek(start, durationSec),
      endSec: clampSeek(end, durationSec),
    }))
    .filter((range) => range.endSec > range.startSec)
    .sort((a, b) => a.startSec - b.startSec);
  const merged: BufferedRange[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.startSec <= last.endSec + 0.25)
      last.endSec = Math.max(last.endSec, range.endSec);
    else merged.push({ ...range });
  }
  return merged;
}
