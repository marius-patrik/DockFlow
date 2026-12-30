import type { CaptionCue } from './music-accessibility';

export function sortCues(cues: CaptionCue[]): CaptionCue[] {
  return [...cues].sort((a, b) => a.startSec - b.startSec);
}
