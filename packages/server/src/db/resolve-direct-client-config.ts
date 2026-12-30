import type { ClientConfig } from 'pg';

/**
 * Dedicated direct connections (database.md §16): the LISTEN
 * listener, migrations and long jobs bypass any transaction-mode
 * pooler, which drops `LISTEN` and session state. They use
 * `DATABASE_DIRECT_URL` when set (the unpooled endpoint) and fall
 * back to `DATABASE_URL` on single-instance installs. Each purpose
 * gets its own `application_name` so `pg_stat_activity` shows who
 * holds the connection (§21). No statement timeout: long jobs and
 * the listener are long-lived by design.
 */
export type DirectClientPurpose = 'listener' | 'migrator' | 'long-job';

export function resolveDirectClientConfig(
  env: Record<string, string | undefined>,
  purpose: DirectClientPurpose,
): ClientConfig | null {
  const connectionString = env.DATABASE_DIRECT_URL?.trim() || env.DATABASE_URL?.trim();
  if (!connectionString) return null;
  return {
    connectionString,
    application_name: `dockflow-${purpose}`,
    options: '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
  };
}
