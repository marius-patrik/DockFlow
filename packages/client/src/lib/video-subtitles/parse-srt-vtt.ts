import type { Cue } from '../video-more';
import { cleanText } from './clean-text';
import { hms } from './hms';

export function parseSrtVtt(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of content.replace(/\r\n?/g, '\n').split(/\n\n+/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0) continue;
    const match =
      /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/.exec(
        lines[at]!,
      );
    if (!match) continue;
    const text = cleanText(lines.slice(at + 1).join('\n'));
    if (text)
      cues.push({
        startSec: hms(match[1], match[2]!, match[3]!, match[4]!),
        endSec: hms(match[5], match[6]!, match[7]!, match[8]!),
        text,
      });
  }
  return cues;
}
