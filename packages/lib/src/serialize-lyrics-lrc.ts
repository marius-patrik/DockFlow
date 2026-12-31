import type { LyricLine } from '@dockflow/lib/music-lyrics-depth';
import { formatStamp } from '@dockflow/lib/music-lyrics-depth-format-stamp';

/** Serialise timed lines (+ metadata) back to LRC text. */
export function serializeLyricsLrc(
  lines: LyricLine[],
  metadata: Record<string, string> = {},
): string {
  const head = ['ti', 'ar', 'al', 'by']
    .filter((key) => metadata[key])
    .map((key) => `[${key}:${metadata[key]}]`);
  const body = [...lines]
    .sort((a, b) => a.atMs - b.atMs)
    .map((line) => {
      if (line.words.length === 0) return `${formatStamp(line.atMs)}${line.text}`;
      const words = line.words
        .map((word) => `<${formatStamp(word.atMs).slice(1, -1)}>${word.text}`)
        .join(' ');
      return `${formatStamp(line.atMs)}${words}`;
    });
  return [...head, ...body].join('\n');
}
