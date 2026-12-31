export const MIGRATOR_LOCK_KEY = 'dockflow-migrator';

export function migratorLockSql(): { lock: string; unlock: string } {
  return {
    lock: `select pg_advisory_lock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
    unlock: `select pg_advisory_unlock(hashtext('${MIGRATOR_LOCK_KEY}'))`,
  };
}
