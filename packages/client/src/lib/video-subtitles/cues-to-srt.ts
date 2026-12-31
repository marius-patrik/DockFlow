import type { Cue } from '../video-more';
import { stamp } from './stamp';

export function cuesToSrt(cues: Cue[]): string {
  return `${cues.map((cue, i) => `${i + 1}\n${stamp(cue.startSec, ',')} --> ${stamp(cue.endSec, ',')}\n${cue.text}`).join('\n\n')}\n`;
}
