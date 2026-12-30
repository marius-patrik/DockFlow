import type { BookmarkLike } from './video-playlist';

/** Bookmarks export/import as portable JSON (per account sync is the
 * Postgres table; this is the file interchange). */
export function serializeBookmarks(bookmarks: BookmarkLike[]): string {
  return `${JSON.stringify({ format: 'dockflow-video-bookmarks', version: 1, bookmarks }, null, 2)}\n`;
}
