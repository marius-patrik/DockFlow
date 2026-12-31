import type { CaptionCue } from '@dockflow/lib/music-accessibility';

/** Index of the cue covering `positionSec`, else the last cue before it; -1 before the first. */
export function activeCueIndex(cues: CaptionCue[], positionSec: number): number {
  let low = 0;
  let high = cues.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((cues[mid] as CaptionCue).startSec <= positionSec) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}
