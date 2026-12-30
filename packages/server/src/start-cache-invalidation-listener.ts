import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { settingsCache } from './settings-cache';

/**
 * Cross-instance cache invalidation (database.md §17/§22):
 * `LISTEN dockflow_cache_invalidate` on a dedicated direct
 * connection (transaction-mode pooling drops LISTEN); writers
 * `pg_notify` the invalidated key, every instance drops it from its
 * in-process cache. NOTIFY is a wake-up poke only — the TTL backstop
 * bounds staleness if a poke is missed during a reconnect.
 * Returns a stop function; no-ops when no database is configured.
 */
export async function startCacheInvalidationListener(): Promise<() => Promise<void>> {
  const client = createDirectClient('listener');
  if (!client) return async () => {};
  client.on('notification', (message) => {
    if (message.channel === 'dockflow_cache_invalidate' && message.payload) {
      settingsCache.invalidatePrefix(message.payload);
    }
  });
  client.on('error', (error) => {
    console.error('[cache] invalidation listener error:', error.message);
  });
  await client.connect();
  await client.query('listen dockflow_cache_invalidate');
  return async () => {
    await client.end().catch((error: unknown) => {
      ignoreCaughtError(
        'start cache invalidation listener',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  };
}
