import type { Cue } from '../video-more';

export function splitCue(cues: Cue[], index: number, atSec?: number): Cue[] {
  const cue = cues[index];
  if (!cue) return cues;
  const at = atSec ?? (cue.startSec + cue.endSec) / 2;
  if (at <= cue.startSec || at >= cue.endSec) return cues;
  const words = cue.text.split(/\s+/);
  const ratio = (at - cue.startSec) / (cue.endSec - cue.startSec);
  const cut = Math.min(words.length - 1, Math.max(1, Math.round(words.length * ratio)));
  const first = { startSec: cue.startSec, endSec: at, text: words.slice(0, cut).join(' ') };
  const second = { startSec: at, endSec: cue.endSec, text: words.slice(cut).join(' ') };
  return [...cues.slice(0, index), first, second, ...cues.slice(index + 1)];
}
