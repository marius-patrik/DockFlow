import { hostname } from 'node:os';
import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { getDb } from '@dockflow/client/db/index';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { createDrizzleOutboxStore } from './create-drizzle-outbox-store';
import { outboxErrorText } from './outbox-error-text';
import {
  activeRelayState,
  LISTENER_RECONNECT_MS,
  MAX_DRAIN_ROUNDS,
  type OutboxConsumer,
  type OutboxRelayConfig,
  type OutboxRelayHandle,
  type OutboxRelayRunResult,
} from './outbox-relay';
import { resolveOutboxRelayConfig } from './resolve-outbox-relay-config';
import { runOutboxRelayOnce } from './run-outbox-relay-once';
import { validateOutboxConsumers } from './validate-outbox-consumers';

/**
 * Start the relay loop for this process: NOTIFY wake-up plus poll
 * fallback, single-flight draining. Returns null when no database is
 * configured or the relay is disabled by env. A failing drain logs
 * and the next poll retries — the relay never takes the API down,
 * and undelivered rows stay pending/dead-lettered, never lost.
 */
export function startOutboxRelay(
  consumers: readonly OutboxConsumer[],
  options: { env?: Record<string, string | undefined>; workerId?: string } = {},
): OutboxRelayHandle | null {
  validateOutboxConsumers(consumers);
  const resolved = resolveOutboxRelayConfig(options.env ?? process.env);
  if (!resolved) return null;
  const config: OutboxRelayConfig = resolved;
  const db = getDb();
  if (!db) return null;
  const store = createDrizzleOutboxStore(db);
  const workerId =
    options.workerId ?? `${hostname()}:${process.pid}:${crypto.randomUUID().slice(0, 8)}`;
  const totals: OutboxRelayRunResult = {
    claimed: 0,
    delivered: 0,
    duplicatesSkipped: 0,
    retried: 0,
    deadLettered: 0,
    fenced: 0,
  };
  let stopped = false;
  let draining = false;
  let wakePending = false;
  let listenerConnected = false;
  let lastDrainAt: string | null = null;
  let lastError: string | null = null;
  let listener: ReturnType<typeof createDirectClient> = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  async function drain(): Promise<void> {
    if (draining) {
      wakePending = true;
      return;
    }
    draining = true;
    try {
      do {
        wakePending = false;
        for (let round = 0; round < MAX_DRAIN_ROUNDS && !stopped; round += 1) {
          const result = await runOutboxRelayOnce(store, consumers, { workerId, config });
          for (const key of Object.keys(totals) as Array<keyof OutboxRelayRunResult>) {
            totals[key] += result[key];
          }
          lastDrainAt = new Date().toISOString();
          if (result.deadLettered > 0) {
            console.error(
              `[outbox] ${result.deadLettered} event(s) dead-lettered after ` +
                `${config.maxAttempts} attempts; see outbox_events.last_error`,
            );
          }
          if (result.claimed < config.batchSize) break;
        }
      } while (wakePending && !stopped);
      lastError = null;
    } catch (error) {
      lastError = outboxErrorText(error);
      console.error('[outbox] relay drain failed; poll will retry:', error);
    } finally {
      draining = false;
    }
  }

  function connectListener(): void {
    if (stopped) return;
    const client = createDirectClient('listener');
    if (!client) return;
    listener = client;
    client.on('notification', (message) => {
      if (message.channel === 'dockflow_outbox') void drain();
    });
    const scheduleReconnect = (error?: Error) => {
      if (listener !== client) return;
      listener = null;
      listenerConnected = false;
      if (error) console.error('[outbox] listener error; poll fallback active:', error.message);
      if (!stopped) {
        reconnectTimer = setTimeout(connectListener, LISTENER_RECONNECT_MS);
        reconnectTimer.unref?.();
      }
    };
    client.on('error', scheduleReconnect);
    client.on('end', () => scheduleReconnect());
    void (async () => {
      try {
        await client.connect();
        await client.query('listen dockflow_outbox');
        listenerConnected = true;
        // Catch up on anything committed while we were not listening.
        void drain();
      } catch (error) {
        scheduleReconnect(error instanceof Error ? error : new Error(String(error)));
        await client.end().catch((error: unknown) => {
          ignoreCaughtError(
            'schedule reconnect in outbox relay',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      }
    })();
  }

  const pollTimer = setInterval(() => void drain(), config.pollMs);
  pollTimer.unref?.();
  connectListener();
  fireAndForget('drain in outbox relay', drain());

  const handle: OutboxRelayHandle = {
    wake: () => void drain(),
    status: () => ({
      running: !stopped,
      workerId,
      listenerConnected,
      lastDrainAt,
      lastError,
      totals: { ...totals },
    }),
    stop: async () => {
      stopped = true;
      clearInterval(pollTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      const client = listener;
      listener = null;
      listenerConnected = false;
      if (activeRelayState.current === handle) activeRelayState.current = null;
      await client?.end().catch((error: unknown) => {
        ignoreCaughtError(
          'poll timer in outbox relay',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
    },
  };
  activeRelayState.current = handle;
  return handle;
}
