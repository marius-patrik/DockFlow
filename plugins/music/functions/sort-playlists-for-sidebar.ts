import type { PlaylistDetails } from './music-playlist-depth';

/** Pinned first, then name; trashed excluded by callers. */
export function sortPlaylistsForSidebar<T extends { name: string; details: PlaylistDetails }>(
  playlists: T[],
): T[] {
  return [...playlists].sort(
    (a, b) => Number(b.details.pinned) - Number(a.details.pinned) || a.name.localeCompare(b.name),
  );
}
