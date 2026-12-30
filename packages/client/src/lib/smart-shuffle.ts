import { foldArtist } from './music-automix-fold-artist';

/**
 * Deterministic smart shuffle: seeded PRNG order repaired so no artist
 * repeats inside the spacing window where avoidable.
 */
export function smartShuffle<T extends { artist: string }>(
  tracks: T[],
  seed = 1,
  artistSpacing = 3,
): T[] {
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pool = [...tracks];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j] as T, pool[i] as T];
  }
  const ordered: T[] = [];
  while (pool.length) {
    const recent = ordered.slice(-artistSpacing).map((track) => foldArtist(track.artist));
    // Among spacing-legal candidates prefer the artist with the most
    // tracks left, so the tail cannot paint itself into a corner.
    const remaining = new Map<string, number>();
    for (const track of pool)
      remaining.set(foldArtist(track.artist), (remaining.get(foldArtist(track.artist)) ?? 0) + 1);
    let index = -1;
    let bestRemaining = -1;
    pool.forEach((track, i) => {
      if (track.artist && recent.includes(foldArtist(track.artist))) return;
      const count = remaining.get(foldArtist(track.artist)) ?? 0;
      if (count > bestRemaining) {
        bestRemaining = count;
        index = i;
      }
    });
    ordered.push(pool.splice(index < 0 ? 0 : index, 1)[0] as T);
  }
  return ordered;
}
