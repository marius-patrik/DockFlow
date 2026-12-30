import type { Cue } from '../video-more';

export function editCue(cues: Cue[], index: number, patch: Partial<Cue>): Cue[] {
  return cues.map((cue, i) => {
    if (i !== index) return cue;
    const next = { ...cue, ...patch };
    next.startSec = Math.max(0, next.startSec);
    next.endSec = Math.max(next.startSec + 0.1, next.endSec);
    return next;
  });
}
