import type { SeekBarModel } from './music-playback-engine';
import { normaliseBufferedRanges } from './normalise-buffered-ranges';

export function seekBarModel(input: {
  positionSec: number;
  durationSec: number;
  buffered: readonly (readonly [number, number])[];
}): SeekBarModel {
  const { positionSec, durationSec } = input;
  const ranges = normaliseBufferedRanges(input.buffered, durationSec);
  const ahead = ranges.find(([start, end]) => positionSec >= start - 0.25 && positionSec <= end);
  return {
    playedFraction: durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0,
    buffered:
      durationSec > 0
        ? ranges.map(([start, end]) => ({
            startFraction: start / durationSec,
            endFraction: end / durationSec,
          }))
        : [],
    remainingSec: durationSec > 0 ? Math.max(0, durationSec - positionSec) : null,
    bufferedAheadSec: ahead ? Math.max(0, ahead[1] - positionSec) : 0,
  };
}
