import type { LyricLine } from '@dockflow/lib/music-lyrics-depth';

/** Active word + within-word fraction for karaoke highlighting. */
export function karaokeProgress(
  line: LyricLine,
  positionMs: number,
  nextLineAtMs?: number,
): { wordIndex: number; fraction: number; wordSynced: boolean } {
  if (line.words.length === 0) {
    const end = nextLineAtMs ?? line.atMs + 4000;
    const span = Math.max(1, end - line.atMs);
    return {
      wordIndex: -1,
      fraction: Math.min(1, Math.max(0, (positionMs - line.atMs) / span)),
      wordSynced: false,
    };
  }
  let wordIndex = -1;
  for (let i = 0; i < line.words.length; i += 1) {
    if ((line.words[i]?.atMs ?? Infinity) <= positionMs) wordIndex = i;
    else break;
  }
  if (wordIndex < 0) return { wordIndex, fraction: 0, wordSynced: true };
  const start = line.words[wordIndex]?.atMs ?? line.atMs;
  const end = line.words[wordIndex + 1]?.atMs ?? nextLineAtMs ?? start + 1000;
  const span = Math.max(1, end - start);
  return {
    wordIndex,
    fraction: Math.min(1, Math.max(0, (positionMs - start) / span)),
    wordSynced: true,
  };
}
