import type { Cue } from '../video-more';
import { cleanText } from './clean-text';
import { ttmlTime } from './ttml-time';

export function parseTtml(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const match of content.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = match[1]!;
    const begin = /\bbegin="([^"]+)"/.exec(attrs)?.[1];
    const end = /\bend="([^"]+)"/.exec(attrs)?.[1];
    const dur = /\bdur="([^"]+)"/.exec(attrs)?.[1];
    const startSec = begin ? ttmlTime(begin) : null;
    if (startSec === null) continue;
    const endSec = end ? ttmlTime(end) : dur ? startSec + (ttmlTime(dur) ?? 3) : startSec + 3;
    const text = cleanText(match[2]!);
    if (text && endSec !== null) cues.push({ startSec, endSec, text });
  }
  return cues;
}
