import type { ProfileCursor } from './encode-profile-cursor';

/**
 * Decode a profiles-list keyset cursor (database.md §22).
 * Malformed cursors fail closed with a named error — never a
 * silent restart from the first page. Absent cursor is page one.
 */
export function decodeProfileCursor(value: string | undefined): ProfileCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<ProfileCursor> | null;
  if (
    !cursor ||
    typeof cursor.entry !== 'string' ||
    cursor.entry.length === 0 ||
    cursor.entry.includes('/') ||
    cursor.entry.includes('\\') ||
    cursor.entry === '.' ||
    cursor.entry === '..'
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { entry: cursor.entry };
}
