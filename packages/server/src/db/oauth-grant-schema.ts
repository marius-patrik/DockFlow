import { sql } from 'drizzle-orm';
import { check, index, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { authSchema } from './namespaces';
import { user } from './auth-schema';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * OAuth 2.1 authorization-server state for MCP/API access
 * (database.md §22): dynamically registered public clients,
 * user-consented grants bound to one workspace with read/write/delete
 * scopes, single-use authorization codes (PKCE S256 mandatory), and
 * rotating refresh tokens with reuse detection. Access tokens are
 * short-lived `mcp_tokens` rows linked by `oauth_grant_id`, so scope
 * filtering, expiry and revocation share the one token path. Only
 * SHA-256 hashes of codes and refresh tokens are stored.
 */
export const oauthClients = authSchema.table(
  'oauth_clients',
  {
    /** Public client id (`dfclient_…`), issued at registration. */
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    /** Exact redirect URIs; authorize matches one verbatim. */
    redirectUris: text('redirect_uris').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('oauth_clients_name_nonempty', sql`length(trim(${table.name})) > 0`),
    check('oauth_clients_redirects_nonempty', sql`cardinality(${table.redirectUris}) > 0`),
  ],
);

export const oauthGrants = authSchema.table(
  'oauth_grants',
  {
    id: uuidv7PrimaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    scopes: text('scopes').array().notNull(),
    /**
     * Membership role snapshotted at grant creation (database.md
     * §22): access tokens carry it as their mint-time
     * `workspace_role`, and refresh refuses when the live role
     * drops below it — the grant dies with the membership.
     */
    workspaceRole: text('workspace_role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    index('oauth_grants_user_idx').on(table.userId, table.createdAt),
    index('oauth_grants_workspace_idx').on(table.workspaceId),
    // Composite parent key (database.md §19 shard-readiness): child
    // rows (refresh tokens) composite-FK on (workspace_id, grant_id).
    uniqueIndex('oauth_grants_workspace_id_idx').on(table.workspaceId, table.id),
    index('oauth_grants_client_idx').on(table.clientId),
    check('oauth_grants_workspace_role', sql`${table.workspaceRole} in ('owner','admin','member')`),
    check(
      'oauth_grants_scopes_subset',
      sql`cardinality(${table.scopes}) > 0 and ${table.scopes} <@ array['read','write','delete']::text[]`,
    ),
  ],
);

export const oauthAuthorizationCodes = authSchema.table(
  'oauth_authorization_codes',
  {
    id: uuidv7PrimaryKey(),
    /** SHA-256 hex of the code; the code itself is never stored. */
    codeHash: text('code_hash').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClients.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    scopes: text('scopes').array().notNull(),
    redirectUri: text('redirect_uri').notNull(),
    /** PKCE S256 challenge bound at authorize time. */
    codeChallenge: text('code_challenge').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('oauth_codes_hash_idx').on(table.codeHash),
    index('oauth_codes_user_idx').on(table.userId),
    index('oauth_codes_client_idx').on(table.clientId),
    index('oauth_codes_workspace_idx').on(table.workspaceId),
    check('oauth_codes_hash_sha256', sql`${table.codeHash} ~ '^[0-9a-f]{64}$'`),
    check(
      'oauth_codes_scopes_subset',
      sql`cardinality(${table.scopes}) > 0 and ${table.scopes} <@ array['read','write','delete']::text[]`,
    ),
    check('oauth_codes_expiry', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export const oauthRefreshTokens = authSchema.table(
  'oauth_refresh_tokens',
  {
    id: uuidv7PrimaryKey(),
    grantId: uuid('grant_id')
      .notNull()
      .references(() => oauthGrants.id, { onDelete: 'cascade' }),
    /** Denormalised from the grant: the shard/RLS key (database.md §19). */
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** SHA-256 hex of the refresh token; never the token itself. */
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** Set when rotated: presenting a used token is reuse (theft signal). */
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('oauth_refresh_hash_idx').on(table.tokenHash),
    index('oauth_refresh_workspace_idx').on(table.workspaceId),
    index('oauth_refresh_grant_idx').on(table.grantId, table.createdAt),
    check('oauth_refresh_hash_sha256', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check('oauth_refresh_expiry', sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

export type OauthClient = typeof oauthClients.$inferSelect;
export type OauthGrant = typeof oauthGrants.$inferSelect;
export type OauthAuthorizationCode = typeof oauthAuthorizationCodes.$inferSelect;
export type OauthRefreshToken = typeof oauthRefreshTokens.$inferSelect;
