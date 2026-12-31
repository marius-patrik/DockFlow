import { sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { type OutboxEvent, outboxDeliveries } from './db/audit-schema';
import type { Db, OutboxStore } from './outbox-relay';
import { dateOrNull } from './outbox-relay-date-or-null';
import { withSystemActor } from './workspace-rls';

function rowToEvent(row: Record<string, unknown>): OutboxEvent {
  return {
    id: Number(row.id),
    userId: (row.user_id as string | null) ?? null,
    workspaceId: (row.workspace_id as string | null) ?? null,
    topic: String(row.topic),
    payload: (row.payload as Record<string, unknown> | null) ?? {},
    attempts: Number(row.attempts),
    status: String(row.status),
    claimedBy: (row.claimed_by as string | null) ?? null,
    claimedAt: dateOrNull(row.claimed_at),
    leaseExpiresAt: dateOrNull(row.lease_expires_at),
    nextAttemptAt: dateOrNull(row.next_attempt_at) ?? new Date(0),
    lastError: (row.last_error as string | null) ?? null,
    deadLetteredAt: dateOrNull(row.dead_lettered_at),
    requestId: (row.request_id as string | null) ?? null,
    schemaVersion: Number(row.schema_version),
    createdAt: dateOrNull(row.created_at) ?? new Date(0),
    deliveredAt: dateOrNull(row.delivered_at),
  };
}

/** Production store: raw claim SQL (SKIP LOCKED lease) + ledger delivery. */
export function createDrizzleOutboxStore(db: Db): OutboxStore {
  return {
    async claim({ workerId, topics, batchSize, leaseMs, now }) {
      const leaseExpiresAt = new Date(now.getTime() + leaseMs);
      const topicFilter =
        topics === null
          ? sql``
          : sql`and topic in (${sql.join(
              topics.map((topic) => sql`${topic}`),
              sql`, `,
            )})`;
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events e
        set status = 'claimed',
            claimed_by = ${workerId},
            claimed_at = ${now},
            lease_expires_at = ${leaseExpiresAt},
            attempts = e.attempts + 1
        where e.id in (
          select id from outbox_events
          where ((status = 'pending' and next_attempt_at <= ${now})
              or (status = 'claimed' and lease_expires_at <= ${now}))
            ${topicFilter}
          order by created_at, id
          limit ${batchSize}
          for update skip locked
        )
        returning e.*
      `),
      );
      return (result.rows as Array<Record<string, unknown>>).map(rowToEvent);
    },
    async deliver(consumer, event) {
      return withSystemActor(
        db,
        async (tx) => {
          const inserted = await tx
            .insert(outboxDeliveries)
            .values({ eventId: event.id, consumer: consumer.name })
            .onConflictDoNothing()
            .returning({ eventId: outboxDeliveries.eventId });
          if (inserted.length === 0) return 'duplicate' as const;
          await consumer.handle(event, tx as AuditOutboxTx);
          return 'delivered' as const;
        },
        { userId: event.userId, workspaceId: event.workspaceId },
      );
    },
    async markDelivered(eventId, workerId, now) {
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events
        set status = 'delivered', delivered_at = ${now},
            claimed_by = null, claimed_at = null, lease_expires_at = null,
            last_error = null
        where id = ${eventId} and status = 'claimed' and claimed_by = ${workerId}
        returning id
      `),
      );
      return result.rows.length > 0;
    },
    async markFailed(eventId, workerId, { now, nextAttemptAt, error }) {
      const dead = nextAttemptAt === null;
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events
        set status = ${dead ? 'dead_letter' : 'pending'},
            dead_lettered_at = ${dead ? now : null},
            next_attempt_at = coalesce(${nextAttemptAt}, next_attempt_at),
            claimed_by = null, claimed_at = null, lease_expires_at = null,
            last_error = ${error}
        where id = ${eventId} and status = 'claimed' and claimed_by = ${workerId}
        returning id
      `),
      );
      return result.rows.length > 0;
    },
  };
}
