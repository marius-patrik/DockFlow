import type { Cue } from './video-more';
import { parseTimestamp } from './video-more-parse-timestamp';
import { stripCueMarkup } from './video-more-strip-cue-markup';

/** Parse WebVTT or SRT cue text (ffmpeg converts any text track to VTT). */
export function parseCues(content: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = content.replace(/\r\n?/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim() !== '');
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, rest] = lines[timingAt]!.split('-->');
    const startSec = parseTimestamp(startRaw ?? '');
    const endSec = parseTimestamp((rest ?? '').trim().split(/\s+/)[0] ?? '');
    if (startSec === null || endSec === null || endSec < startSec) continue;
    const text = stripCueMarkup(lines.slice(timingAt + 1).join(' '));
    if (text) cues.push({ startSec, endSec, text });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}
