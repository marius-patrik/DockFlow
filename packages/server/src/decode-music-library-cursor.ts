import type { MusicLibraryCursor, MusicLibrarySort } from './encode-music-library-cursor';

const SORTS: readonly MusicLibrarySort[] = ['title', 'artist', 'album', 'dateAdded'];

/**
 * Decode a cursor from `encode-music-library-cursor.ts`. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page, which would re-deliver rows as if new.
 */
export function decodeMusicLibraryCursor(value: string): MusicLibraryCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<MusicLibraryCursor> | null;
  if (
    !cursor ||
    typeof cursor.sort !== 'string' ||
    !SORTS.includes(cursor.sort as MusicLibrarySort) ||
    typeof cursor.key !== 'string' ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id < 1 ||
    (cursor.sort === 'dateAdded' && Number.isNaN(Date.parse(cursor.key)))
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { sort: cursor.sort as MusicLibrarySort, key: cursor.key, id: cursor.id };
}
