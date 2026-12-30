import type { Cue } from '../video-more';
import { cleanText } from './clean-text';

export function parseMicroDvd(content: string, fps = 25): Cue[] {
  const cues: Cue[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = /^\{(\d+)\}\{(\d*)\}(.*)$/.exec(line.trim());
    if (!match) continue;
    const startFrame = Number(match[1]);
    const endFrame = match[2] ? Number(match[2]) : startFrame + fps * 3;
    const text = cleanText(match[3]!.replace(/\|/g, '\n'));
    if (text) cues.push({ startSec: startFrame / fps, endSec: endFrame / fps, text });
  }
  return cues;
}
