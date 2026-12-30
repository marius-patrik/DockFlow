import { foldLibraryText } from './fold-library-text';
import type { LibraryTrackLike } from './music-library';

/** Most-played ranking from history counts (trackId -> plays). */
export function rankByPlays<T extends LibraryTrackLike>(
  tracks: T[],
  plays: Map<number, number>,
  limit = 50,
): Array<{ track: T; plays: number }> {
  return tracks
    .map((track) => ({ track, plays: plays.get(track.id) ?? 0 }))
    .filter((entry) => entry.plays > 0)
    .sort(
      (a, b) =>
        b.plays - a.plays ||
        foldLibraryText(a.track.title).localeCompare(foldLibraryText(b.track.title)),
    )
    .slice(0, limit);
}
