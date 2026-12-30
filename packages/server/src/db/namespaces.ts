import { pgSchema } from 'drizzle-orm/pg-core';

/**
 * Postgres namespaces as privilege boundaries (database.md §1,
 * migration 0064): every table lives in exactly one of `app`
 * (tenant/product data), `auth` (identity + credentials, Better Auth
 * tables and service keys) or `system` (audit/outbox/jobs/search/
 * idempotency/MCP tokens). Nothing app-owned stays in `public`;
 * `dockflow_private` keeps the SECURITY DEFINER RLS helpers.
 *
 * The boundary is enforced by grants (migration 0064 +
 * `packages/server/src/db/namespace-sql.ts`): PUBLIC gets no CREATE
 * anywhere and no USAGE on `auth`/`system`; the panel role gets
 * USAGE on `app` only, so raw panel SQL cannot even name an auth or
 * system table; the app role gets USAGE (never CREATE) on all
 * three; the migrator owns the schemas. Sessions pin
 * `search_path = app, auth, system, public, pg_temp`
 * (`DB_SEARCH_PATH`) so unqualified raw SQL resolves the same way
 * everywhere, while Drizzle always qualifies through these schema
 * objects.
 */
export const appSchema = pgSchema('app');
export const authSchema = pgSchema('auth');
export const systemSchema = pgSchema('system');

/** Session search_path for app/migrator/panel connections. */
export const DB_SEARCH_PATH = 'app, auth, system, public, pg_temp';

/** Identity/credential tables: the `auth` namespace. */
export const AUTH_TABLES = [
  'user',
  'session',
  'account',
  'verification',
  'two_factor',
  'passkey',
  'service_keys',
  'github_connections',
  'oauth_clients',
  'oauth_grants',
  'oauth_authorization_codes',
  'oauth_refresh_tokens',
] as const;

/** Platform/infrastructure tables: the `system` namespace. */
export const SYSTEM_TABLES = [
  'audit_events',
  'outbox_events',
  'outbox_deliveries',
  'jobs',
  'idempotency_keys',
  'mcp_tokens',
  'search_chunks',
] as const;

export type DbNamespace = 'app' | 'auth' | 'system';

/** Namespace a table belongs to; everything unlisted is `app`. */
export function namespaceForTable(table: string): DbNamespace {
  if ((AUTH_TABLES as readonly string[]).includes(table)) return 'auth';
  if ((SYSTEM_TABLES as readonly string[]).includes(table)) return 'system';
  return 'app';
}
