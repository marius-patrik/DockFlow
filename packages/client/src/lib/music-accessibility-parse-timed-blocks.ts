import { type CaptionCue, MAX_CUES } from './music-accessibility';
import { parseTimestamp } from './music-accessibility-parse-timestamp';
import { stripCaptionMarkup } from './music-accessibility-strip-caption-markup';

export function parseTimedBlocks(text: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, endRaw] = (lines[timingAt] as string).split('-->');
    const startSec = parseTimestamp(startRaw ?? '');
    const endSec = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (startSec === null || endSec === null) continue;
    let body = lines.slice(timingAt + 1).join(' ');
    let speaker = '';
    const voice = /<v\s+([^>]+)>/.exec(body);
    if (voice) speaker = (voice[1] as string).trim();
    body = stripCaptionMarkup(body);
    if (!body) continue;
    cues.push({ startSec, endSec: Math.max(endSec, startSec), text: body, speaker });
    if (cues.length >= MAX_CUES) break;
  }
  return cues;
}
