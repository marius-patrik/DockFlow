import type { CaptionCue } from './music-accessibility';

function parseVttTime(raw: string): number {
  const parts = raw.trim().replace(',', '.').split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function parseWebVtt(vtt: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = vtt.replace(/\r\n/g, '\n').split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const timing = lines.find((l) => l.includes('-->'));
    if (!timing) continue;
    const [start = '', end = ''] = timing.split('-->').map((s) => s.trim().split(' ')[0]);
    const text = lines
      .slice(lines.indexOf(timing) + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (text)
      cues.push({ startSec: parseVttTime(start), endSec: parseVttTime(end), text, speaker: '' });
  }
  return cues.sort((a, b) => a.startSec - b.startSec);
}
