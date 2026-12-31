import { groupAlbums } from './group-albums';
import { groupArtists } from './group-artists';
import type { LibraryStatistics, LibraryTrackLike } from './music-library';

export function libraryStatistics(tracks: LibraryTrackLike[]): LibraryStatistics {
  const byResidency: Record<string, number> = {};
  const byFormat: Record<string, number> = {};
  const byGenre: Record<string, number> = {};
  const byDecade: Record<string, number> = {};
  let ratedCount = 0;
  let ratingTotal = 0;
  let totalDurationMs = 0;
  let totalSizeBytes = 0;
  let favouriteCount = 0;
  for (const track of tracks) {
    totalDurationMs += track.durationMs ?? 0;
    totalSizeBytes += track.sizeBytes ?? 0;
    if (track.favourite) favouriteCount += 1;
    byResidency[track.residency] = (byResidency[track.residency] ?? 0) + 1;
    const format = (track.format ?? 'unknown').toLowerCase();
    byFormat[format] = (byFormat[format] ?? 0) + 1;
    const genre = track.genre?.trim() || 'Unknown genre';
    byGenre[genre] = (byGenre[genre] ?? 0) + 1;
    const decade = track.year ? `${Math.floor(track.year / 10) * 10}s` : 'Unknown decade';
    byDecade[decade] = (byDecade[decade] ?? 0) + 1;
    if ((track.rating ?? 0) > 0) {
      ratedCount += 1;
      ratingTotal += track.rating ?? 0;
    }
  }
  return {
    trackCount: tracks.length,
    albumCount: groupAlbums(tracks).length,
    artistCount: groupArtists(tracks).length,
    favouriteCount,
    totalDurationMs,
    totalSizeBytes,
    byResidency,
    byFormat,
    byGenre,
    byDecade,
    ratedCount,
    averageRating: ratedCount ? ratingTotal / ratedCount : 0,
  };
}
