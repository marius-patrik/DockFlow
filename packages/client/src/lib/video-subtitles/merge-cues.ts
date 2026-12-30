import type { Cue } from '../video-more';

export function mergeCues(cues: Cue[], index: number): Cue[] {
  const cue = cues[index];
  const next = cues[index + 1];
  if (!cue || !next) return cues;
  const merged = {
    startSec: cue.startSec,
    endSec: next.endSec,
    text: `${cue.text}\n${next.text}`,
  };
  return [...cues.slice(0, index), merged, ...cues.slice(index + 2)];
}
