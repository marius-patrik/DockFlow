import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';

/**
 * Per-user MCP bearer tokens (anyone programme, TODO 102). Each token
 * acts as its owning account only — never the machine owner — so a
 * second account's agent gets exactly that account's API surface.
 * Only the SHA-256 hash is stored; the secret is shown once at
 * creation. Revocation and expiry are checked on every request
 * (fail-closed). The legacy `DOCKFLOW_MCP_TOKEN` env token remains
 * the operator/owner path.
 */
export const mcpTokens = pgTable(
  'mcp_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** SHA-256 hex of the secret; the secret itself is never stored. */
    tokenHash: text('token_hash').notNull(),
    /** Non-secret identifier prefix (`dfmcp_ab12…`) for listings. */
    prefix: text('prefix').notNull(),
    /**
     * Tool-class scopes (database.md §22): non-empty subset of
     * read/write/delete narrowing what this token may call; never
     * widens beyond the owner. Pre-scope tokens default to all
     * three (their historical capability); new tokens default to
     * read-only at mint time.
     */
    scopes: text('scopes').array().notNull().default(sql`'{"read","write","delete"}'::text[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('mcp_tokens_user_idx').on(table.userId),
    uniqueIndex('mcp_tokens_hash_idx').on(table.tokenHash),
    check('mcp_tokens_name_nonempty', sql`length(trim(${table.name})) > 0`),
    check('mcp_tokens_hash_sha256', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      'mcp_tokens_scopes_subset',
      sql`cardinality(${table.scopes}) > 0 and ${table.scopes} <@ array['read','write','delete']::text[]`,
    ),
  ],
);

export type McpToken = typeof mcpTokens.$inferSelect;
