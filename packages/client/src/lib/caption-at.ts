import type { CaptionCue } from './music-accessibility';

export function captionAt(cues: CaptionCue[], atSec: number): CaptionCue | null {
  return cues.find((c) => atSec >= c.startSec && atSec < c.endSec) ?? null;
}
