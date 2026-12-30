/**
 * Migrator connection URL (database.md §5/§13/§21): the migrator
 * session runs in UTC with a stable `application_name`, a
 * `lock_timeout` so a queued ACCESS EXCLUSIVE fails fast instead of
 * blocking the app, and `row_security=off` so data migrations error
 * instead of silently updating zero rows — the same session
 * contract the packaged migrator sets.
 * same session contract the app pool sets via startup parameters
 * (`resolve-pool-config.ts`). Timestamptz conversions in migrations
 * therefore interpret legacy zone-less values as UTC — the zone every
 * app session has always written in.
 */
export function migratorUrl(env: Record<string, string | undefined>): string {
  const base =
    env.MIGRATION_DATABASE_URL?.trim() ||
    env.DATABASE_URL?.trim() ||
    'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
  const url = new URL(base);
  const existing = url.searchParams.get('options');
  const required =
    '-c TimeZone=UTC -c application_name=dockflow-migrator ' +
    '-c lock_timeout=5000 -c row_security=off ' +
    '-c search_path=app,auth,system,public,pg_temp';
  url.searchParams.set('options', existing ? `${existing} ${required}` : required);
  return url.toString();
}
