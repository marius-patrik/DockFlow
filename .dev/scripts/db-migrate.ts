import { Client } from 'pg';
import { migratorUrl } from '../../packages/client/src/db/migrator-url';

/**
 * `bun run db:migrate` — reviewed migrations under a session advisory
 * lock (database.md §5) so concurrent deploys cannot race the
 * migrator. The lock connection runs as the migrator role in UTC
 * with `application_name=dockflow-migrator` (`migratorUrl`), the same
 * session contract drizzle-kit gets from `drizzle.config.ts`.
 */
export const MIGRATOR_LOCK_KEY = 'dockflow-migrator';

export function migratorLockSql(): { lock: string; unlock: string } {
  return {
    lock: `select pg_advisory_lock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
    unlock: `select pg_advisory_unlock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
  };
}

if (import.meta.main) {
  const client = new Client({ connectionString: migratorUrl(process.env) });
  await client.connect();
  try {
    await client.query(migratorLockSql().lock);
    const proc = Bun.spawn(['bun', 'x', 'drizzle-kit', 'migrate', ...process.argv.slice(2)], {
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    });
    const code = await proc.exited;
    await client.query(migratorLockSql().unlock).catch(() => undefined);
    process.exit(code);
  } finally {
    await client.end().catch(() => undefined);
  }
}
