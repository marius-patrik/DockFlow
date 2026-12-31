import type {
  MixHistoryLike,
  MixTrackLike,
  Scored,
} from '@dockflow/plugin-music/functions/music-dynamic-mixes';
import { foldLibraryText } from './fold-library-text';
import { mixHash } from './mix-hash';
import { tasteProfile } from './taste-profile';

export function affinityScores(
  tracks: readonly MixTrackLike[],
  history: readonly MixHistoryLike[],
  now: number,
  seed: string,
  deepCuts: boolean,
): Scored[] {
  const profile = tasteProfile(tracks, history, now);
  const artistWeight = new Map(
    profile.artists.map((row) => [foldLibraryText(row.artist), row.weight]),
  );
  const genreWeight = new Map(
    profile.genres.map((row) => [foldLibraryText(row.genre), row.weight]),
  );
  const maxArtist = Math.max(1, ...artistWeight.values());
  return tracks.map((track) => {
    const artist = (artistWeight.get(foldLibraryText(track.artist)) ?? 0) / maxArtist;
    const genre = Math.min(
      1,
      (genreWeight.get(foldLibraryText(track.genre ?? '')) ?? 0) / maxArtist,
    );
    const plays = track.plays ?? 0;
    const depth = deepCuts ? 1 / (1 + plays) : Math.min(1, plays / 10);
    const score =
      artist * 3 +
      genre +
      depth +
      (track.favourite ? 0.7 : 0) +
      (track.rating ?? 0) / 10 +
      mixHash(seed, String(track.id)) * 1.6;
    const reason =
      artist > 0.4
        ? `Because you play ${track.artist}`
        : genre > 0.2
          ? `More ${track.genre} from your library`
          : track.favourite
            ? 'One of your favourites'
            : 'Rotated in from your library';
    return { track, score, reason };
  });
}
