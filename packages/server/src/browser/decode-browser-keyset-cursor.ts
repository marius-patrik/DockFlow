import { decodeKeysetCursor } from '../decode-keyset-cursor';

/**
 * Decode a browser-list keyset cursor (database.md §22): the
 * shared cursor carries the sort-key timestamp plus the serial
 * id as a string; a non-integer id fails closed like any other
 * malformed cursor instead of silently restarting at page one.
 */
export function decodeBrowserKeysetCursor(
  value: string | undefined,
): { sortKey: Date; id: number } | null {
  if (!value) return null;
  const cursor = decodeKeysetCursor(value);
  const id = Number(cursor.id);
  if (!Number.isInteger(id) || id < 1) throw new Error('Invalid pagination cursor');
  return { sortKey: new Date(cursor.createdAt), id };
}
