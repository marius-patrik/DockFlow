import type { KeychainItemCursor } from './encode-keychain-item-cursor';

/**
 * Decode a cursor from `encode-keychain-item-cursor.ts`. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page, which would re-deliver rows as if new.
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
    typeof cursor.id !== 'string' ||
    cursor.id.length === 0
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { title: cursor.title, id: cursor.id };
}
