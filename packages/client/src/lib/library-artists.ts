import { foldEnrichmentText } from './fold-enrichment-text';
import type { EnrichmentTrack } from './music-enrichment';

export function libraryArtists(
  tracks: EnrichmentTrack[],
): { artist: string; tracks: number; albums: number }[] {
  const byArtist = new Map<string, { artist: string; tracks: number; albumKeys: Set<string> }>();
  for (const track of tracks) {
    const artist = (track.albumArtist || track.artist).trim();
    if (!artist) continue;
    const key = foldEnrichmentText(artist);
    const entry = byArtist.get(key) ?? { artist, tracks: 0, albumKeys: new Set<string>() };
    entry.tracks++;
    if (track.album.trim()) entry.albumKeys.add(foldEnrichmentText(track.album));
    byArtist.set(key, entry);
  }
  return [...byArtist.values()]
    .map((entry) => ({ artist: entry.artist, tracks: entry.tracks, albums: entry.albumKeys.size }))
    .sort((a, b) => b.tracks - a.tracks || a.artist.localeCompare(b.artist));
}
