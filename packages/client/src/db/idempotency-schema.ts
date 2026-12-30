import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { jsonbSizeCheck } from './jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * Idempotency keys for API/MCP mutations + upload completion
 * (database contracts §8, TODO row 136 / issue #323).
 *
 * `(workspace_id, actor_id, key)` is the primary key: claims are
 * scoped to one workspace, so the same actor reusing a key in a
 * different workspace is an independent claim, while a replay in the
 * same workspace with the same `request_hash` returns the stored
 * `response` and a different hash is a typed conflict (see
 * packages/server/src/idempotency.ts). The claim writer always
 * supplies `workspace_id` explicitly (the surfaces resolve the
 * actor's personal workspace until an active-workspace context
 * exists); the column is literal NOT NULL with `DEFAULT NULL`, so a
 * writer that omits it fails closed instead of storing an unscoped
 * row. Workspace deletion cascades: a replay cache never outlives
 * its tenant. `actor_id` is text, not an FK — actors are users today
 * and API tokens later (contracts §8), and rows expire on their own
 * schedule. `status` distinguishes an in-flight claim from a
 * completed one so a concurrent duplicate never replays a
 * half-written response.
 */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    workspaceId: workspaceIdColumn().notNull(),
    actorId: text('actor_id').notNull(),
    key: text('key').notNull(),
    requestHash: text('request_hash').notNull(),
    status: text('status').notNull().default('in_progress'),
    response: jsonb('response'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.actorId, table.key] }),
    index('idempotency_keys_workspace_idx').on(table.workspaceId, table.actorId),
    index('idempotency_keys_expires_idx').on(table.expiresAt),
    check('idempotency_keys_status_check', sql`${table.status} IN ('in_progress', 'completed')`),
    check('idempotency_keys_actor_check', sql`length(${table.actorId}) > 0`),
    check('idempotency_keys_key_check', sql`length(${table.key}) BETWEEN 1 AND 255`),
    check('idempotency_keys_hash_check', sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`),
    check(
      'idempotency_keys_response_check',
      sql`(${table.status} = 'completed') = (${table.response} IS NOT NULL)`,
    ),
    check('idempotency_keys_expiry_check', sql`${table.expiresAt} > ${table.createdAt}`),
    schemaVersionCheck('idempotency_keys', table.schemaVersion),
    jsonbSizeCheck('idempotency_keys', table.response, 'metadata'),
  ],
);
