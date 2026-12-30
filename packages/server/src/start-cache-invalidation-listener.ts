import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { resolveDirectClientConfig } from '@dockflow/client/db/resolve-direct-client-config';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { settingsCache } from './settings-cache';

/**
 * Cross-instance cache invalidation (database.md §17/§22):
 * `LISTEN dockflow_cache_invalidate` on a dedicated direct
 * connection (transaction-mode pooling drops LISTEN); writers
 * `pg_notify` the invalidated key, every instance drops it from its
 * in-process cache. NOTIFY is a wake-up poke only — the TTL backstop
 * bounds staleness if a poke is missed during a reconnect.
 *
 * The listener reconnects with capped exponential backoff when its
 * connection drops or the first connect fails, re-issuing `LISTEN`
 * on the fresh connection: a database restart must not silently end
 * cross-instance invalidation until the process restarts. Returns a
 * stop function; no-ops when no database is configured.
 */
export interface CacheInvalidationListenerOptions {
  /** First reconnect delay; doubles per failed attempt. */
  reconnectMs?: number;
  /** Reconnect delay cap. */
  maxReconnectMs?: number;
}

const DEFAULT_RECONNECT_MS = 1_000;
const DEFAULT_MAX_RECONNECT_MS = 30_000;

export async function startCacheInvalidationListener(
  options: CacheInvalidationListenerOptions = {},
): Promise<() => Promise<void>> {
  const reconnectMs = options.reconnectMs ?? DEFAULT_RECONNECT_MS;
  const maxReconnectMs = options.maxReconnectMs ?? DEFAULT_MAX_RECONNECT_MS;
  if (!resolveDirectClientConfig(process.env, 'listener')) return async () => {};

  let stopped = false;
  let attempt = 0;
  let client: ReturnType<typeof createDirectClient> = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  function scheduleReconnect(failed: NonNullable<typeof client>, error?: Error): void {
    if (client !== failed) return;
    client = null;
    if (error) {
      console.error('[cache] invalidation listener error; TTL backstop active:', error.message);
    }
    if (stopped) return;
    const delay = Math.min(maxReconnectMs, reconnectMs * 2 ** attempt);
    attempt += 1;
    reconnectTimer = setTimeout(connect, delay);
    reconnectTimer.unref?.();
  }

  function connect(): void {
    if (stopped) return;
    const next = createDirectClient('listener');
    if (!next) return;
    client = next;
    next.on('notification', (message) => {
      if (message.channel === 'dockflow_cache_invalidate' && message.payload) {
        settingsCache.invalidatePrefix(message.payload);
      }
    });
    next.on('error', (error) => scheduleReconnect(next, error));
    next.on('end', () => scheduleReconnect(next));
    void (async () => {
      try {
        await next.connect();
        await next.query('listen dockflow_cache_invalidate');
        attempt = 0;
      } catch (error) {
        scheduleReconnect(next, error instanceof Error ? error : new Error(String(error)));
        await next.end().catch((endError: unknown) => {
          ignoreCaughtError(
            'start cache invalidation listener',
            endError,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      }
    })();
  }

  connect();
  return async () => {
    stopped = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    const current = client;
    client = null;
    await current?.end().catch((error: unknown) => {
      ignoreCaughtError(
        'start cache invalidation listener',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  };
}
