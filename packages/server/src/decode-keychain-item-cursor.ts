import type { KeychainItemCursor } from './encode-keychain-item-cursor';

/**
 * Decode a keychain-items keyset cursor (database.md §22).
 * Malformed cursors fail closed with a named error — never a
 * silent restart from the first page. Absent cursor is page one.
 */
export function decodeKeychainItemCursor(value: string | undefined): KeychainItemCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<KeychainItemCursor> | null;
  if (
    !cursor ||
    typeof cursor.title !== 'string' ||
    cursor.title.length > 500 ||
    typeof cursor.id !== 'string' ||
    !cursor.id ||
    cursor.id.length > 128
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { title: cursor.title, id: cursor.id };
}
