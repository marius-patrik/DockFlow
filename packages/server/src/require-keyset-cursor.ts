import { TRPCError } from '@trpc/server';
import { decodeKeysetCursor } from './decode-keyset-cursor';
import { decodeTupleCursor } from './decode-tuple-cursor';
import type { KeysetCursor } from './encode-keyset-cursor';
import type { TupleCursor } from './encode-tuple-cursor';

/**
 * Decode an optional keyset cursor input (database.md §22):
 * malformed cursors refuse BAD_REQUEST by name instead of
 * restarting from the first page or surfacing as a 500.
 */
export function requireKeysetCursor(cursor: string | undefined): KeysetCursor | null {
  if (!cursor) return null;
  try {
    return decodeKeysetCursor(cursor);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
  }
}

/** Tuple-cursor twin of `requireKeysetCursor` for non-timestamp keys. */
export function requireTupleCursor(cursor: string | undefined): TupleCursor | null {
  if (!cursor) return null;
  try {
    return decodeTupleCursor(cursor);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
  }
}
