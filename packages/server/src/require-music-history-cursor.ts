import { TRPCError } from '@trpc/server';
import { requireTupleCursor } from './require-keyset-cursor';

/**
 * Decode + validate a music-history keyset cursor (database.md
 * §22): the tuple must name a real `played_at` instant and a
 * positive integer row id, otherwise the call refuses
 * BAD_REQUEST instead of restarting from the first page.
 */
export function requireMusicHistoryCursor(
  cursor: string | null | undefined,
): { playedAt: Date; id: number } | null {
  const tuple = requireTupleCursor(cursor ?? undefined);
  if (!tuple) return null;
  const playedAt = new Date(tuple.key);
  const id = Number(tuple.id);
  if (Number.isNaN(playedAt.getTime()) || !Number.isInteger(id) || id < 1) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
  }
  return { playedAt, id };
}
