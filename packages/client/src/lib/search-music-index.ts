import type { MusicSearchIndex, SearchableTrack } from './music-performance';
import { prefixPositions } from './music-performance-prefix-positions';
import { tokensOf } from './music-performance-tokens-of';

/**
 * Every query term must prefix-match some token; title matches rank
 * above artist above album/genre. Empty query returns the first
 * `limit` tracks in library order.
 */
export function searchMusicIndex(
  index: MusicSearchIndex,
  query: string,
  limit = 50,
): SearchableTrack[] {
  const cap = Math.max(0, Math.min(1000, Math.floor(limit) || 0));
  const terms = tokensOf(query);
  if (!terms.length) return index.tracks.slice(0, cap);
  let candidates: Map<number, number> | null = null;
  for (const term of terms) {
    const scored = new Map<number, number>();
    const title = new Set<number>();
    const artist = new Set<number>();
    const other = new Set<number>();
    prefixPositions(index.titleTokens, index.sorted.title, term, title);
    prefixPositions(index.artistTokens, index.sorted.artist, term, artist);
    prefixPositions(index.otherTokens, index.sorted.other, term, other);
    for (const position of other) scored.set(position, 1);
    for (const position of artist) scored.set(position, 2);
    for (const position of title) scored.set(position, 3);
    if (candidates === null) {
      candidates = scored;
    } else {
      for (const [position, score] of candidates) {
        const termScore = scored.get(position);
        if (termScore === undefined) candidates.delete(position);
        else candidates.set(position, score + termScore);
      }
    }
    if (!candidates.size) return [];
  }
  return [...(candidates ?? new Map<number, number>()).entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, cap)
    .map(([position]) => index.tracks[position] as SearchableTrack);
}
