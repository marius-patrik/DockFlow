import type { Cue } from '../video-more';
import { cleanText } from './clean-text';

export function parseMpl2(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^\[(\d+)\]\[(\d+)\](.*)$/.exec(line.trim());
    if (!match) continue;
    const text = cleanText(match[3]!.replace(/\|/g, '\n'));
    if (text) cues.push({ startSec: Number(match[1]) / 10, endSec: Number(match[2]) / 10, text });
  }
  return cues;
}
