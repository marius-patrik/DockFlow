import type { Cue } from '../video-more';

export function shiftCues(cues: Cue[], deltaSec: number): Cue[] {
  return cues.map((cue) => ({
    ...cue,
    startSec: Math.max(0, cue.startSec + deltaSec),
    endSec: Math.max(0.1, cue.endSec + deltaSec),
  }));
}
