import type { Cue } from '../video-more';
import { stamp } from './stamp';

export function cuesToVtt(cues: Cue[]): string {
  return `WEBVTT\n\n${cues.map((cue) => `${stamp(cue.startSec, '.')} --> ${stamp(cue.endSec, '.')}\n${cue.text}`).join('\n\n')}\n`;
}
