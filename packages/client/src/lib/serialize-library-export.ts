import { stripCredentials } from './strip-credentials';
import type { LibraryExport } from './video-metadata';

/** Library export; stream credentials never leave in a shared file. */
export function serializeLibraryExport(
  items: Array<Record<string, unknown>>,
  playlists: Array<Record<string, unknown>>,
  bookmarks: Array<Record<string, unknown>>,
  exportedAt = new Date().toISOString(),
): LibraryExport {
  const stripPath = (row: Record<string, unknown>): Record<string, unknown> =>
    typeof row.path === 'string' ? { ...row, path: stripCredentials(row.path) } : row;
  return {
    version: 1,
    exportedAt,
    items: items.map(stripPath),
    playlists: playlists.map((playlist) =>
      Array.isArray(playlist.paths)
        ? {
            ...playlist,
            paths: playlist.paths.map((path) =>
              typeof path === 'string' ? stripCredentials(path) : path,
            ),
          }
        : playlist,
    ),
    bookmarks: bookmarks.map(stripPath),
  };
}
