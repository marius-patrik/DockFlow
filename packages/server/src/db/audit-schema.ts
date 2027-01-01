import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { systemSchema } from './namespaces';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * DB slice 3 foundation (PLAN row 116, issue #296): append-only
 * `audit_events` + transactional `outbox_events`, per
 * .agents/requirements/database-design.md. Tenant key is `user_id` plus the expand-phase
 * `workspace_id` (row 27 backfill); both are nullable so system/token actors and
 * account erasure do not lose the audit trail (FK set-null, never cascade).
 * Writers must insert in the same transaction as the business write —
 * see packages/server/src/audit-outbox.ts. The relay
 * (packages/server/src/outbox-relay.ts) claims pending rows under a
 * lease, delivers at-least-once to registered consumers, retries with
 * backoff, and dead-letters after the attempt budget; `status` is the
 * honest delivery state and `outbox_deliveries` is the per-consumer
 * dedupe ledger that makes consumer effects idempotent.
 */

export const auditEvents = systemSchema.table(
  'audit_events',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    workspaceId: workspaceIdColumn('set null'),
    actorType: text('actor_type').notNull(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').notNull().default({}),
    requestId: text('request_id'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // §10 audit reads are newest-first per workspace and per entity.
    index('audit_events_workspace_idx').on(table.workspaceId, table.createdAt.desc()),
    index('audit_events_user_created_idx').on(table.userId, table.createdAt),
    index('audit_events_entity_idx').on(table.entityType, table.entityId, table.createdAt.desc()),
    // §6 BRIN for the append-only time axis: retention/range scans over
    // huge history stay cheap without another full btree.
    index('audit_events_created_brin_idx').using('brin', table.createdAt),
    check('audit_events_actor_type', sql`${table.actorType} in ('user', 'token', 'system')`),
    schemaVersionCheck('audit_events', table.schemaVersion),
    jsonbSizeCheck('audit_events', table.metadata, 'auxiliary'),
  ],
);

export type AuditEvent = typeof auditEvents.$inferSelect;
export type NewAuditEvent = typeof auditEvents.$inferInsert;

export const outboxEvents = systemSchema.table(
  'outbox_events',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    workspaceId: workspaceIdColumn('set null'),
    topic: text('topic').notNull(),
    payload: jsonb('payload').notNull().default({}),
    attempts: integer('attempts').notNull().default(0),
    // Honest delivery state: pending -> claimed (leased) -> delivered,
    // claimed -> pending on retryable failure (next_attempt_at gates
    // the retry), claimed -> dead_letter once the attempt budget is
    // spent. A topic with no registered consumer stays pending —
    // never silently marked delivered.
    status: text('status').notNull().default('pending'),
    claimedBy: text('claimed_by'),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
    lastError: text('last_error'),
    deadLetteredAt: timestamp('dead_lettered_at', { withTimezone: true }),
    requestId: text('request_id'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  },
  (table) => [
    index('outbox_events_workspace_idx').on(table.workspaceId, table.createdAt),
    index('outbox_events_user_idx').on(table.userId),
    index('outbox_events_pending_idx').on(table.createdAt).where(sql`${table.deliveredAt} is null`),
    // Relay claim scan: due pending rows and expired leases, oldest first.
    index('outbox_events_created_brin_idx').using('brin', table.createdAt),
    index('outbox_events_claim_idx')
      .on(table.nextAttemptAt, table.createdAt)
      .where(sql`${table.status} in ('pending', 'claimed')`),
    check('outbox_events_attempts_nonnegative', sql`${table.attempts} >= 0`),
    check(
      'outbox_events_status',
      sql`${table.status} in ('pending', 'claimed', 'delivered', 'dead_letter')`,
    ),
    check(
      'outbox_events_delivered_consistent',
      sql`(${table.status} = 'delivered') = (${table.deliveredAt} is not null)`,
    ),
    check(
      'outbox_events_dead_letter_consistent',
      sql`(${table.status} = 'dead_letter') = (${table.deadLetteredAt} is not null)`,
    ),
    check(
      'outbox_events_claim_consistent',
      sql`(${table.status} = 'claimed') = (${table.claimedBy} is not null and ${table.leaseExpiresAt} is not null)`,
    ),
    schemaVersionCheck('outbox_events', table.schemaVersion),
    jsonbSizeCheck('outbox_events', table.payload, 'auxiliary'),
  ],
);

export type OutboxEvent = typeof outboxEvents.$inferSelect;
export type NewOutboxEvent = typeof outboxEvents.$inferInsert;
export type OutboxStatus = 'pending' | 'claimed' | 'delivered' | 'dead_letter';

/**
 * Per-consumer delivery ledger: one row per (event, consumer) the
 * relay has delivered. The relay inserts the row in the same
 * transaction as the consumer's database effects, so a redelivery
 * after a crash finds the row and skips the consumer — effects are
 * exactly-once in the database, at-least-once for anything outside
 * it. `workspace_id` is parent-derived from the event (ADR-0039):
 * stamped exactly by trigger, null exactly for system events,
 * set-null on workspace erasure with the event; the composite
 * tenant FK at the flip is MATCH SIMPLE plus the retained
 * single-column event FK.
 */
export const outboxDeliveries = systemSchema.table(
  'outbox_deliveries',
  {
    eventId: bigint('event_id', { mode: 'number' })
      .notNull()
      .references(() => outboxEvents.id, { onDelete: 'cascade' }),
    consumer: text('consumer').notNull(),
    workspaceId: workspaceIdColumn('set null'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.eventId, table.consumer] }),
    index('outbox_deliveries_workspace_idx').on(table.workspaceId, table.eventId),
    index('outbox_deliveries_consumer_idx').on(table.consumer, table.deliveredAt),
    check('outbox_deliveries_consumer_nonempty', sql`length(trim(${table.consumer})) > 0`),
  ],
);

export type OutboxDelivery = typeof outboxDeliveries.$inferSelect;
export type NewOutboxDelivery = typeof outboxDeliveries.$inferInsert;
