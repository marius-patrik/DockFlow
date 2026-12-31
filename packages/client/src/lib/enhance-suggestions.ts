import type { ExportableTrack } from '@dockflow/plugin-music/functions/music-playlist-tools';
import type { EnhanceSuggestion } from './music-playlist-depth';
import { normalizeForMatch } from './normalize-for-match';

/**
 * Enhance: suggest library tracks not already in the playlist, scored
 * by shared artist/genre/album with the playlist plus rating/favourite.
 */
export function enhanceSuggestions(
  library: Array<ExportableTrack & { favourite?: boolean }>,
  playlistTrackIds: number[],
  limit = 20,
): EnhanceSuggestion[] {
  const inPlaylist = new Set(playlistTrackIds);
  const seed = library.filter((track) => inPlaylist.has(track.id));
  const artists = new Set(seed.map((track) => normalizeForMatch(track.artist)).filter(Boolean));
  const genres = new Set(seed.map((track) => normalizeForMatch(track.genre ?? '')).filter(Boolean));
  const albums = new Set(seed.map((track) => normalizeForMatch(track.album)).filter(Boolean));
  const suggestions: EnhanceSuggestion[] = [];
  for (const track of library) {
    if (inPlaylist.has(track.id)) continue;
    let score = 0;
    const reasons: string[] = [];
    if (artists.has(normalizeForMatch(track.artist))) {
      score += 4;
      reasons.push(`same artist (${track.artist})`);
    }
    if (track.genre && genres.has(normalizeForMatch(track.genre))) {
      score += 2;
      reasons.push(`same genre (${track.genre})`);
    }
    if (albums.has(normalizeForMatch(track.album))) {
      score += 3;
      reasons.push(`same album (${track.album})`);
    }
    if (track.favourite) {
      score += 1;
      reasons.push('favourite');
    }
    if ((track.rating ?? 0) >= 4) {
      score += 1;
      reasons.push(`rated ${track.rating}`);
    }
    if (score > 0) suggestions.push({ trackId: track.id, score, reasons });
  }
  return suggestions
    .sort((a, b) => b.score - a.score || a.trackId - b.trackId)
    .slice(0, Math.max(0, limit));
}
