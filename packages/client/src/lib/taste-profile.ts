import {
  DAY_MS,
  type MixHistoryLike,
  type MixTrackLike,
  type TasteProfile,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { foldLibraryText } from './fold-library-text';
import { timeMs } from './music-dynamic-mixes-time-ms';

/** Artist/genre affinity weights from history (shareable for blend). */
export function tasteProfile(
  tracks: readonly MixTrackLike[],
  history: readonly MixHistoryLike[],
  now = Date.now(),
): TasteProfile {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  const artists = new Map<string, { artist: string; weight: number }>();
  const genres = new Map<string, { genre: string; weight: number }>();
  let totalPlays = 0;
  for (const entry of history) {
    const track = entry.trackId == null ? undefined : byId.get(entry.trackId);
    if (!track) continue;
    const played = timeMs(entry.playedAt);
    const ageDays = played == null ? 365 : Math.max(0, (now - played) / DAY_MS);
    const weight = 1 / (1 + ageDays / 90);
    totalPlays += 1;
    const artistKey = foldLibraryText(track.artist);
    const artist = artists.get(artistKey) ?? { artist: track.artist, weight: 0 };
    artist.weight += weight;
    artists.set(artistKey, artist);
    if (track.genre) {
      const genreKey = foldLibraryText(track.genre);
      const genre = genres.get(genreKey) ?? { genre: track.genre, weight: 0 };
      genre.weight += weight;
      genres.set(genreKey, genre);
    }
  }
  const sort = <T extends { weight: number }>(rows: T[]) =>
    rows.sort((a, b) => b.weight - a.weight).slice(0, 50);
  return { artists: sort([...artists.values()]), genres: sort([...genres.values()]), totalPlays };
}
