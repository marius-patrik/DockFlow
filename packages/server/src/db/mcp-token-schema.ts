import { sql } from 'drizzle-orm';
import { check, index, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { systemSchema } from './namespaces';
import { oauthGrants } from './oauth-grant-schema';
import { workspaces } from './workspace-schema';

/**
 * Per-user MCP bearer tokens (anyone programme, TODO 102). Each token
 * acts as its owning account only — never the machine owner — so a
 * second account's agent gets exactly that account's API surface.
 * Only the SHA-256 hash is stored; the secret is shown once at
 * creation. Revocation and expiry are checked on every request
 * (fail-closed). The legacy `DOCKFLOW_MCP_TOKEN` env token remains
 * the operator/owner path.
 */
export const mcpTokens = systemSchema.table(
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
    /**
     * Optional workspace binding (database.md §22): null = account-wide
     * token; set = the token may only call tools naming exactly this
     * workspace, and dies the moment the owner's membership (or the
     * role held at mint time, snapshotted in `workspaceRole`) is lost.
     * Deleting the workspace deletes its bound tokens — never unbinds
     * them into wider access.
     */
    workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Membership role at mint time; bound tokens require it or higher live. */
    workspaceRole: text('workspace_role'),
    /**
     * OAuth grant that issued this access token (database.md §22),
     * null for directly minted tokens. Revoking the grant revokes
     * every token carrying it; deleting the grant deletes them.
     */
    oauthGrantId: uuid('oauth_grant_id').references(() => oauthGrants.id, {
      onDelete: 'cascade',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('mcp_tokens_user_idx').on(table.userId),
    index('mcp_tokens_workspace_idx').on(table.workspaceId),
    index('mcp_tokens_oauth_grant_idx').on(table.oauthGrantId),
    uniqueIndex('mcp_tokens_hash_idx').on(table.tokenHash),
    check('mcp_tokens_name_nonempty', sql`length(trim(${table.name})) > 0`),
    check('mcp_tokens_hash_sha256', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      'mcp_tokens_scopes_subset',
      sql`cardinality(${table.scopes}) > 0 and ${table.scopes} <@ array['read','write','delete']::text[]`,
    ),
    // `is not null` is load-bearing: a bare `in (...)` on a null role
    // evaluates to null and a CHECK passes on null (found live 2026-12-30).
    check(
      'mcp_tokens_workspace_binding_pair',
      sql`(${table.workspaceId} is null and ${table.workspaceRole} is null) or (${table.workspaceId} is not null and ${table.workspaceRole} is not null and ${table.workspaceRole} in ('owner','admin','member'))`,
    ),
  ],
);

export type McpToken = typeof mcpTokens.$inferSelect;
