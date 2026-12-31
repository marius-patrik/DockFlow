import type { RemoteTrack } from './music-remote-sources';

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Merge per-source results into one ranked list: exact artist/title
 * matches first, duplicates across sources collapsed to the first
 * (most downloadable) copy, source order preserved as tie-break.
 */
export function unifyRemoteResults(groups: RemoteTrack[][], query: string): RemoteTrack[] {
  const foldedQuery = fold(query);
  const seen = new Map<string, RemoteTrack>();
  for (const group of groups) {
    for (const track of group) {
      const key = `${fold(track.artist)}|${fold(track.title)}`;
      const existing = seen.get(key);
      if (!existing || (track.downloadable && !existing.downloadable)) seen.set(key, track);
    }
  }
  const score = (track: RemoteTrack) => {
    if (!foldedQuery) return 0;
    const title = fold(track.title);
    const artist = fold(track.artist);
    let value = 0;
    if (title === foldedQuery) value += 8;
    else if (title.startsWith(foldedQuery)) value += 5;
    else if (title.includes(foldedQuery)) value += 3;
    if (artist && foldedQuery.includes(artist)) value += 4;
    if (track.downloadable) value += 1;
    return value;
  };
  return [...seen.values()]
    .map((track, index) => ({ track, index, score: score(track) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.track);
}
