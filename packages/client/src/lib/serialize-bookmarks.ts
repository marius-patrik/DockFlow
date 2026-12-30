import { stripCredentials } from './strip-credentials';
import type { BookmarkLike } from './video-playlist';

/** Bookmarks export/import as portable JSON (per account sync is the
 * Postgres table; this is the file interchange). Stream credentials
 * never leave in a shared bookmarks file. */
export function serializeBookmarks(bookmarks: BookmarkLike[]): string {
  const stripped = bookmarks.map((bookmark) => ({
    ...bookmark,
    path: stripCredentials(bookmark.path),
  }));
  return `${JSON.stringify({ format: 'dockflow-video-bookmarks', version: 1, bookmarks: stripped }, null, 2)}\n`;
}
