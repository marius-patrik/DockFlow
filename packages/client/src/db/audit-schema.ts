import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * DB slice 3 foundation (PLAN row 116, issue #296): append-only
 * `audit_events` + transactional `outbox_events`, per
 * .agents/notes/plans/database-design.md. Tenant key is `user_id` plus the expand-phase
 * `workspace_id` (row 27 backfill); both are nullable so system/token actors and
 * account erasure do not lose the audit trail (FK set-null, never cascade).
 * Writers must insert in the same transaction as the business write —
 * see packages/server/src/audit-outbox.ts. Relay/consumer wiring is a later slice.
 */

export const auditEvents = pgTable(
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
    index('audit_events_workspace_idx').on(table.workspaceId, table.createdAt),
    index('audit_events_user_created_idx').on(table.userId, table.createdAt),
    index('audit_events_entity_idx').on(table.entityType, table.entityId),
    check('audit_events_actor_type', sql`${table.actorType} in ('user', 'token', 'system')`),
    schemaVersionCheck('audit_events', table.schemaVersion),
    jsonbSizeCheck('audit_events', table.metadata, 'auxiliary'),
  ],
);

export type AuditEvent = typeof auditEvents.$inferSelect;
export type NewAuditEvent = typeof auditEvents.$inferInsert;

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    workspaceId: workspaceIdColumn('set null'),
    topic: text('topic').notNull(),
    payload: jsonb('payload').notNull().default({}),
    attempts: integer('attempts').notNull().default(0),
    requestId: text('request_id'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  },
  (table) => [
    index('outbox_events_workspace_idx').on(table.workspaceId, table.createdAt),
    index('outbox_events_user_idx').on(table.userId),
    index('outbox_events_pending_idx').on(table.createdAt).where(sql`${table.deliveredAt} is null`),
    check('outbox_events_attempts_nonnegative', sql`${table.attempts} >= 0`),
    schemaVersionCheck('outbox_events', table.schemaVersion),
    jsonbSizeCheck('outbox_events', table.payload, 'auxiliary'),
  ],
);

export type OutboxEvent = typeof outboxEvents.$inferSelect;
export type NewOutboxEvent = typeof outboxEvents.$inferInsert;
