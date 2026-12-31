import type { Cue } from './video-more';

export function activeCue(cues: Cue[], positionSec: number): Cue | null {
  return cues.find((cue) => positionSec >= cue.startSec && positionSec < cue.endSec) ?? null;
}
