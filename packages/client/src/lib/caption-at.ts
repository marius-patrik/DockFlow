import type { CaptionCue } from './slide-media';

export function captionAt(cues: CaptionCue[], atSec: number): CaptionCue | null {
  return cues.find((c) => atSec >= c.startSec && atSec < c.endSec) ?? null;
}
