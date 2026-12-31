import { type LyricWord, WORD_STAMP } from '@dockflow/lib/music-lyrics-depth';
import { stampMs } from '@dockflow/lib/music-lyrics-depth-stamp-ms';

export function parseWords(rest: string, offsetMs: number): { text: string; words: LyricWord[] } {
  const words: LyricWord[] = [];
  let text = '';
  let lastIndex = 0;
  let pendingAt: number | null = null;
  for (const match of rest.matchAll(WORD_STAMP)) {
    const before = rest.slice(lastIndex, match.index);
    if (pendingAt != null && before.trim()) {
      words.push({ atMs: Math.max(0, pendingAt + offsetMs), text: before.trim() });
    }
    text += before;
    pendingAt = stampMs(match[1] ?? '0', match[2] ?? '0', match[3]);
    lastIndex = (match.index ?? 0) + match[0].length;
  }
  const tail = rest.slice(lastIndex);
  if (pendingAt != null && tail.trim()) {
    words.push({ atMs: Math.max(0, pendingAt + offsetMs), text: tail.trim() });
  }
  text += tail;
  return { text: text.replace(/\s+/g, ' ').trim(), words };
}
