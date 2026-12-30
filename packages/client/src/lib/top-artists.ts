import type { TopArtist } from './music-social';

/** Aggregate play history into top artists (case-insensitive, stable). */
export function topArtists(plays: Array<{ artist: string }>, limit = 10): TopArtist[] {
  const counts = new Map<string, TopArtist>();
  for (const play of plays) {
    const artist = play.artist.trim();
    if (!artist) continue;
    const key = artist.toLowerCase();
    const entry = counts.get(key) ?? { artist, plays: 0 };
    entry.plays++;
    counts.set(key, entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.plays - a.plays || a.artist.localeCompare(b.artist))
    .slice(0, Math.max(0, limit));
}
