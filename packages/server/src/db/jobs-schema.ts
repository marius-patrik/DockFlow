import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { systemSchema } from './namespaces';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * Background job queue (database.md §1/§19/§21/§23): the last system
 * table. `bigint` identity PK — internal append-only key, never in
 * URLs (§12). Workers claim due rows `FOR UPDATE SKIP LOCKED` under
 * a lease (`packages/server/src/jobs/`), so many workers share one
 * queue with no broker; an expired lease makes a crashed worker's
 * job claimable again. `dedupe_key` is unique among active
 * (pending/running) rows only, so enqueueing the same logical job
 * twice coalesces while a completed job never blocks re-enqueue.
 * `workspace_id`/`user_id` are nullable and set-null on delete:
 * system jobs (GC, reconcile) belong to no tenant, and erasure
 * never has to chase queue rows to delete an account — the job
 * either completes against missing data as a no-op or dead-letters
 * with the reason in `last_error`. Payload carries ids and small
 * parameters, never bytes or secrets.
 */
export const jobs = systemSchema.table(
  'jobs',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    workspaceId: workspaceIdColumn('set null'),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    kind: text('kind').notNull(),
    payload: jsonb('payload').notNull().default({}),
    status: text('status').notNull().default('pending'),
    priority: integer('priority').notNull().default(0),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    dedupeKey: text('dedupe_key'),
    claimedBy: text('claimed_by'),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    lastError: text('last_error'),
    requestId: text('request_id'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    deadLetteredAt: timestamp('dead_lettered_at', { withTimezone: true }),
  },
  (table) => [
    index('jobs_workspace_idx').on(table.workspaceId, table.status, table.runAt),
    index('jobs_user_idx').on(table.userId),
    // Claim scan: due pending rows and expired leases, highest
    // priority then earliest due first.
    index('jobs_claim_idx')
      .on(table.runAt, table.priority)
      .where(sql`${table.status} in ('pending', 'running')`),
    uniqueIndex('jobs_dedupe_active_idx')
      .on(table.dedupeKey)
      .where(sql`${table.dedupeKey} is not null and ${table.status} in ('pending', 'running')`),
    check('jobs_kind_check', sql`length(${table.kind}) between 1 and 128`),
    check(
      'jobs_status_check',
      sql`${table.status} in ('pending', 'running', 'completed', 'dead_letter')`,
    ),
    check('jobs_attempts_check', sql`${table.attempts} >= 0 and ${table.maxAttempts} >= 1`),
    check(
      'jobs_dedupe_key_check',
      sql`${table.dedupeKey} is null or length(${table.dedupeKey}) between 1 and 255`,
    ),
    check(
      'jobs_claim_consistent',
      sql`(${table.status} = 'running') = (${table.claimedBy} is not null and ${table.leaseExpiresAt} is not null)`,
    ),
    check(
      'jobs_completed_consistent',
      sql`(${table.status} = 'completed') = (${table.completedAt} is not null)`,
    ),
    check(
      'jobs_dead_letter_consistent',
      sql`(${table.status} = 'dead_letter') = (${table.deadLetteredAt} is not null)`,
    ),
    schemaVersionCheck('jobs', table.schemaVersion),
    jsonbSizeCheck('jobs', table.payload, 'auxiliary'),
  ],
);

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;
export type JobStatus = 'pending' | 'running' | 'completed' | 'dead_letter';
