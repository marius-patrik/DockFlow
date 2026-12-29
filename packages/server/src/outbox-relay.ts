import { type OutboxEvent, outboxEvents } from '@dockflow/client/db/audit-schema';
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { requireDb } from './procedure';

/**
 * Transactional outbox relay (database.md §22, PLAN row 20): writers
 * insert the outbox row in the business transaction and poke
 * `dockflow_outbox` (audit-outbox.ts); the relay claims pending rows
 * `FOR UPDATE SKIP LOCKED` so concurrent instances never deliver the
 * same row twice in one claim, delivers at-least-once to in-process
 * subscribers, and only then stamps `delivered_at`. A failing
 * subscriber increments `attempts` and leaves the row pending for
 * the next poke/tick — never dropped, never marked delivered.
 * With no subscribers the relay is a no-op: events stay pending
 * until a consumer registers, instead of being delivered to nobody.
 * Consumers dedupe by event id (`createOutboxDedupe`) because
 * at-least-once can redeliver after a crash between deliver and
 * stamp. Reconnect catch-up is keyset by id (`listOutboxAfter`),
 * never OFFSET, so concurrent inserts cannot shift a page.
 */

type Db = ReturnType<typeof requireDb>;

export type OutboxHandler = (event: OutboxEvent) => Promise<void> | void;

export const OUTBOX_RELAY_MAX_BATCH = 100;

const subscribers = new Set<OutboxHandler>();

/** Register an in-process consumer; returns its unsubscribe. */
export function subscribeOutbox(handler: OutboxHandler): () => void {
  subscribers.add(handler);
  return () => {
    subscribers.delete(handler);
  };
}

export function outboxSubscriberCount(): number {
  return subscribers.size;
}

/** Deliver one event to every subscriber; first failure propagates. */
export async function dispatchOutboxEvent(event: OutboxEvent): Promise<void> {
  for (const handler of subscribers) await handler(event);
}

function clampBatch(limit: number | undefined): number {
  const requested = Math.trunc(limit ?? OUTBOX_RELAY_MAX_BATCH);
  return Math.min(OUTBOX_RELAY_MAX_BATCH, Math.max(1, requested));
}

/**
 * Claim and deliver one bounded batch of pending events, oldest
 * first. `deliver` must be fast and idempotent: the claim
 * transaction (and its row locks) stays open while it runs.
 */
export async function relayOutboxOnce(
  db: Db,
  deliver: OutboxHandler,
  input: { limit?: number; now?: Date } = {},
): Promise<{ claimed: number; delivered: number; failed: number }> {
  const limit = clampBatch(input.limit);
  return db.transaction(async (tx) => {
    const claimed = await tx
      .select()
      .from(outboxEvents)
      .where(isNull(outboxEvents.deliveredAt))
      .orderBy(asc(outboxEvents.id))
      .limit(limit)
      .for('update', { skipLocked: true });
    let delivered = 0;
    let failed = 0;
    for (const event of claimed) {
      try {
        await deliver(event);
        await tx
          .update(outboxEvents)
          .set({ deliveredAt: input.now ?? new Date() })
          .where(eq(outboxEvents.id, event.id));
        delivered += 1;
      } catch {
        await tx
          .update(outboxEvents)
          .set({ attempts: sql`${outboxEvents.attempts} + 1` })
          .where(eq(outboxEvents.id, event.id));
        failed += 1;
      }
    }
    return { claimed: claimed.length, delivered, failed };
  });
}

/**
 * Relay to registered subscribers; no subscribers = no claim, so
 * pending rows survive until a consumer exists. This is what the
 * NOTIFY listener and db-maintenance backstop call.
 */
export async function relayOutboxToSubscribers(
  db: Db,
  input: { limit?: number; now?: Date } = {},
): Promise<{ claimed: number; delivered: number; failed: number }> {
  if (subscribers.size === 0) return { claimed: 0, delivered: 0, failed: 0 };
  return relayOutboxOnce(db, dispatchOutboxEvent, input);
}

/**
 * Reconnect catch-up: events after `afterId` in id order, keyset
 * paginated. `nextCursor` is the last returned id when a full page
 * came back, else null (caught up). Optional user scoping keeps a
 * per-user consumer inside its own events.
 */
export async function listOutboxAfter(
  db: Db,
  input: { afterId: number; limit?: number; userId?: string },
): Promise<{ events: OutboxEvent[]; nextCursor: number | null }> {
  if (!Number.isSafeInteger(input.afterId) || input.afterId < 0) {
    throw new Error('outbox-relay: afterId must be a non-negative integer');
  }
  const limit = clampBatch(input.limit);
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

/**
 * Bounded consumer-side dedupe for at-least-once delivery:
 * `claim(id)` is true the first time an id is seen, false on
 * redelivery; oldest ids evict past `capacity`.
 */
export function createOutboxDedupe(capacity = 1024): { claim: (id: number) => boolean } {
  if (!Number.isSafeInteger(capacity) || capacity <= 0) {
    throw new Error('outbox-relay: dedupe capacity must be a positive integer');
  }
  const seen = new Set<number>();
  return {
    claim(id: number): boolean {
      if (seen.has(id)) return false;
      seen.add(id);
      if (seen.size > capacity) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
      return true;
    },
  };
}
