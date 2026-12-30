import type { VideoBookmarkCursor } from './encode-video-bookmark-cursor';

/**
 * Decode a video-bookmarks keyset cursor (database.md §22).
 * Malformed cursors fail closed with a named error — never a
 * silent restart from the first page. Absent cursor is page one.
 */
export function decodeVideoBookmarkCursor(value: string | undefined): VideoBookmarkCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<VideoBookmarkCursor> | null;
  if (
    !cursor ||
    typeof cursor.positionSec !== 'number' ||
    !Number.isInteger(cursor.positionSec) ||
    cursor.positionSec < 0 ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { positionSec: cursor.positionSec, id: cursor.id };
}
