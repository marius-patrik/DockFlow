import type { Cue } from '../video-more';
import { cleanText } from './clean-text';
import { hms } from './hms';

export function parseSubViewer(content: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = content.replace(/\r\n?/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const match = /^(\d+):(\d{2}):(\d{2})\.(\d{1,3}),(\d+):(\d{2}):(\d{2})\.(\d{1,3})/.exec(
      lines[0] ?? '',
    );
    if (!match) continue;
    const text = cleanText(
      lines
        .slice(1)
        .join('\n')
        .replace(/\[br\]/gi, '\n'),
    );
    if (text)
      cues.push({
        startSec: hms(match[1], match[2]!, match[3]!, match[4]!),
        endSec: hms(match[5], match[6]!, match[7]!, match[8]!),
        text,
      });
  }
  return cues;
}
