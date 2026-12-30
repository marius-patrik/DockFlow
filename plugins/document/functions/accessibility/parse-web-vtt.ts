import type { CaptionCue } from './a11y-report-types';
import { parseTimestamp } from './parse-timestamp';

/** Parse a WebVTT caption track into cues (junk-tolerant). */
export function parseWebVtt(input: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim());
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, endRaw] = (lines[timingAt] ?? '').split('-->');
    const start = parseTimestamp(startRaw ?? '');
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    cues.push({
      startSeconds: start,
      endSeconds: end,
      text: lines
        .slice(timingAt + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim(),
    });
  }
  return cues;
}
