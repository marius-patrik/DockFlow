import { type OutboxEvent, outboxEvents } from '@dockflow/client/db/audit-schema';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { Db } from './outbox-relay';

/**
 * Reconnect catch-up: events after `afterId` in id order, keyset
 * paginated (never OFFSET, so concurrent inserts cannot shift a
 * page). `nextCursor` is the last returned id when a full page came
 * back, else null (caught up). Optional user scoping keeps a
 * per-user consumer inside its own events.
 */
export async function listOutboxAfter(
  db: Db,
  input: { afterId: number; limit?: number; userId?: string },
): Promise<{ events: OutboxEvent[]; nextCursor: number | null }> {
  if (!Number.isSafeInteger(input.afterId) || input.afterId < 0) {
    throw new Error('outbox-relay: afterId must be a non-negative integer');
  }
  if (input.limit !== undefined && !Number.isFinite(input.limit)) {
    throw new Error('outbox-relay: limit must be a finite number');
  }
  const limit = Math.min(100, Math.max(1, Math.trunc(input.limit ?? 100)));
  const scope = input.userId
    ? and(gt(outboxEvents.id, input.afterId), eq(outboxEvents.userId, input.userId))
    : gt(outboxEvents.id, input.afterId);
  const events = await db
    .select()
    .from(outboxEvents)
    .where(scope)
    .orderBy(asc(outboxEvents.id))
    .limit(limit);
  const last = events[events.length - 1];
  return { events, nextCursor: events.length === limit && last ? last.id : null };
}
