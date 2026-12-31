import type { AlignedLyricPair, ParsedLyrics } from '@dockflow/lib/music-lyrics-depth';

/** Side-by-side translation pairing (timestamp-nearest or index). */
export function alignLyricsTranslation(
  primary: ParsedLyrics,
  translation: ParsedLyrics,
  toleranceMs = 1500,
): { pairs: AlignedLyricPair[]; paired: number; total: number; coverage: number } {
  const pairs: AlignedLyricPair[] = [];
  if (primary.synced && translation.synced) {
    const used = new Set<number>();
    for (const line of primary.lines) {
      let best = -1;
      let bestDelta = Infinity;
      translation.lines.forEach((candidate, index) => {
        if (used.has(index)) return;
        const delta = Math.abs(candidate.atMs - line.atMs);
        if (delta < bestDelta) {
          bestDelta = delta;
          best = index;
        }
      });
      if (best >= 0 && bestDelta <= toleranceMs) {
        used.add(best);
        pairs.push({
          primary: line.text,
          translation: translation.lines[best]?.text ?? null,
          atMs: line.atMs,
        });
      } else {
        pairs.push({ primary: line.text, translation: null, atMs: line.atMs });
      }
    }
  } else {
    const primaryText = primary.synced
      ? primary.lines.map((line) => line.text)
      : primary.plainLines;
    const translationText = translation.synced
      ? translation.lines.map((line) => line.text)
      : translation.plainLines;
    primaryText.forEach((text, index) => {
      pairs.push({ primary: text, translation: translationText[index] ?? null, atMs: null });
    });
  }
  const paired = pairs.filter((pair) => pair.translation != null).length;
  return {
    pairs,
    paired,
    total: pairs.length,
    coverage: pairs.length === 0 ? 0 : paired / pairs.length,
  };
}
