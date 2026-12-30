/**
 * Migrator connection URL (database.md §13/§21): the drizzle-kit
 * migrator session runs in UTC with a stable `application_name`, the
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
    '-c TimeZone=UTC -c application_name=dockflow-migrator -c search_path=app,auth,system,public,pg_temp';
  url.searchParams.set('options', existing ? `${existing} ${required}` : required);
  return url.toString();
}
