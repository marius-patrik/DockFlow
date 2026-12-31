import type { RawChapter } from './video-chapters';
import { round3 } from './video-chapters-round3';

/** Parse ffmetadata `[CHAPTER]` blocks back into raw chapters. */
export function parseFfmetadataChapters(text: string): RawChapter[] {
  const chapters: RawChapter[] = [];
  let current: { start?: number; end?: number; title?: string; timebase: number } | null = null;
  const flush = () => {
    if (current && current.start != null)
      chapters.push({
        startSec: round3(current.start * current.timebase),
        endSec: current.end != null ? round3(current.end * current.timebase) : null,
        title: current.title ?? null,
      });
    current = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '[CHAPTER]') {
      flush();
      current = { timebase: 1 / 1000 };
      continue;
    }
    if (!current) continue;
    const match = /^([^=]+)=(.*)$/.exec(trimmed);
    if (!match) continue;
    const [, key, value] = match as unknown as [string, string, string];
    if (key === 'TIMEBASE') {
      const [num, den] = value.split('/').map(Number);
      if (num && den) current.timebase = num / den;
    } else if (key === 'START') current.start = Number(value);
    else if (key === 'END') current.end = Number(value);
    else if (key === 'title') current.title = value.replace(/\\([=;#\\])/g, '$1');
  }
  flush();
  return chapters;
}
