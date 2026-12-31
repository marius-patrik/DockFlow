import type { BufferedRange } from './video-playback';

export function bufferedAheadSec(ranges: BufferedRange[], positionSec: number): number {
  const range = ranges.find(
    (candidate) => positionSec >= candidate.startSec - 0.25 && positionSec <= candidate.endSec,
  );
  return range ? Math.max(0, range.endSec - positionSec) : 0;
}
