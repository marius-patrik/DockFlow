import type { LibraryExport } from './video-metadata';

export function serializeLibraryExport(
  items: Array<Record<string, unknown>>,
  playlists: Array<Record<string, unknown>>,
  bookmarks: Array<Record<string, unknown>>,
  exportedAt = new Date().toISOString(),
): LibraryExport {
  return { version: 1, exportedAt, items, playlists, bookmarks };
}
