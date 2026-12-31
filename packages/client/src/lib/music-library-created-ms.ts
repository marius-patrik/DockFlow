import type { LibraryTrackLike } from './music-library';

export function createdMs(track: LibraryTrackLike): number {
  const value =
    track.createdAt instanceof Date ? track.createdAt.getTime() : Date.parse(track.createdAt);
  return Number.isFinite(value) ? value : 0;
}
