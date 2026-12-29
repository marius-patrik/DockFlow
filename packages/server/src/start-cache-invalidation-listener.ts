import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { getDb } from '@dockflow/client/db/index';
import { OUTBOX_RELAY_MAX_BATCH, relayOutboxToSubscribers } from './outbox-relay';
import { settingsCache } from './settings-cache';

/**
 * Cross-instance DB notifications (database.md §17/§22) on one
 * dedicated direct connection (transaction-mode pooling drops
 * LISTEN): `dockflow_cache_invalidate` drops the poked key from the
 * in-process settings cache (TTL bounds staleness on a missed poke),
 * and `dockflow_outbox` wakes the outbox relay, which claims pending
 * rows skip-locked and delivers to subscribers. The poke carries the
 * topic only; the rows are the payload. Relay also runs once at
 * startup, so events committed while this instance was down are
 * caught up without waiting for the next poke or maintenance tick.
 * Returns a stop function; no-ops when no database is configured.
 */
export async function startCacheInvalidationListener(): Promise<() => Promise<void>> {
  const client = createDirectClient('listener');
  if (!client) return async () => {};
  let relaying = false;
  let relayQueued = false;
  const drainOutbox = async (): Promise<void> => {
    const db = getDb();
    if (!db) return;
    if (relaying) {
      relayQueued = true;
      return;
    }
    relaying = true;
    try {
      do {
        relayQueued = false;
        // Drain a backlog batch by batch; stop when a batch makes no
        // progress so failing consumers retry on the next poke/tick,
        // never in a hot loop.
        let batch = await relayOutboxToSubscribers(db);
        while (batch.claimed === OUTBOX_RELAY_MAX_BATCH && batch.delivered > 0) {
          batch = await relayOutboxToSubscribers(db);
        }
      } while (relayQueued);
    } catch (error) {
      console.error('[outbox] relay failed:', error);
    } finally {
      relaying = false;
    }
  };
  client.on('notification', (message) => {
    if (message.channel === 'dockflow_cache_invalidate' && message.payload) {
      settingsCache.invalidatePrefix(message.payload);
    }
    if (message.channel === 'dockflow_outbox') void drainOutbox();
  });
  client.on('error', (error) => {
    console.error('[cache] invalidation listener error:', error.message);
  });
  await client.connect();
  await client.query('listen dockflow_cache_invalidate');
  await client.query('listen dockflow_outbox');
  void drainOutbox();
  return async () => {
    await client.end().catch(() => {});
  };
}
