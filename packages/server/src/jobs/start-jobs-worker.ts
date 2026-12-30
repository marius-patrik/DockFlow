import { hostname } from 'node:os';
import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { getDb } from '@dockflow/client/db/index';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { resolveBlobStore } from '../s3-blob-store';
import { createJobsStore } from './create-jobs-store';
import type {
  JobHandler,
  JobHandlerContext,
  JobsDb,
  JobWorkerConfig,
  JobWorkerRunResult,
} from './job-types';
import { resolveJobWorkerConfig } from './resolve-job-worker-config';
import { runJobsOnce } from './run-jobs-once';
import { validateJobHandlers } from './validate-job-handlers';

/**
 * Jobs worker loop (database.md §15/§19), mirroring the outbox
 * relay: `LISTEN dockflow_jobs` wake-up on a dedicated direct
 * connection (enqueue pokes in its transaction) with a poll
 * fallback that also covers missed pokes, reconnects, backoff
 * expiry and expired-lease reclaim. Single-flight draining in
 * this process; concurrent instances partition the queue via
 * SKIP LOCKED. A failing drain logs and the next poll retries —
 * the worker never takes the API down, and unrun jobs stay
 * pending/dead-lettered, never lost. Tunables are env
 * (`DOCKFLOW_JOBS_*`); `DOCKFLOW_JOBS_POLL_MS=0` disables the
 * worker on this instance.
 */

export interface JobsWorkerStatus {
  running: boolean;
  workerId: string;
  kinds: string[];
  listenerConnected: boolean;
  lastDrainAt: string | null;
  lastError: string | null;
  totals: JobWorkerRunResult;
}

export interface JobsWorkerHandle {
  stop: () => Promise<void>;
  status: () => JobsWorkerStatus;
  /** Wake the worker now (the NOTIFY path; also the test seam). */
  wake: () => void;
}

const MAX_DRAIN_ROUNDS = 100;
const LISTENER_RECONNECT_MS = 5_000;

let activeWorker: JobsWorkerHandle | null = null;

/** Status of the worker running in this process, or null when none is. */
export function jobsWorkerStatus(): JobsWorkerStatus | null {
  return activeWorker?.status() ?? null;
}

export function startJobsWorker(
  handlers: readonly JobHandler[],
  options: {
    env?: Record<string, string | undefined>;
    workerId?: string;
    db?: JobsDb;
    context?: JobHandlerContext;
  } = {},
): JobsWorkerHandle | null {
  validateJobHandlers(handlers);
  const resolved = resolveJobWorkerConfig(options.env ?? process.env);
  if (!resolved) return null;
  const config: JobWorkerConfig = resolved;
  const db = options.db ?? getDb();
  if (!db) return null;
  const store = createJobsStore(db);
  const context: JobHandlerContext = options.context ?? { db, blobStore: resolveBlobStore() };
  const workerId =
    options.workerId ?? `${hostname()}:${process.pid}:${crypto.randomUUID().slice(0, 8)}`;
  const totals: JobWorkerRunResult = {
    claimed: 0,
    completed: 0,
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
          const result = await runJobsOnce(store, handlers, { workerId, context, config });
          for (const key of Object.keys(totals) as Array<keyof JobWorkerRunResult>) {
            totals[key] += result[key];
          }
          lastDrainAt = new Date().toISOString();
          if (result.deadLettered > 0) {
            console.error(
              `[jobs] ${result.deadLettered} job(s) dead-lettered; see jobs.last_error`,
            );
          }
          if (result.claimed < config.batchSize) break;
        }
      } while (wakePending && !stopped);
      lastError = null;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.error('[jobs] worker drain failed; poll will retry:', error);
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
      if (message.channel === 'dockflow_jobs') fireAndForget('jobs drain on notify', drain());
    });
    const scheduleReconnect = (error?: Error) => {
      if (listener !== client) return;
      listener = null;
      listenerConnected = false;
      if (error) console.error('[jobs] listener error; poll fallback active:', error.message);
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
        await client.query('listen dockflow_jobs');
        listenerConnected = true;
        // Catch up on anything committed while we were not listening.
        fireAndForget('jobs drain after listen', drain());
      } catch (error) {
        scheduleReconnect(error instanceof Error ? error : new Error(String(error)));
        await client.end().catch((error: unknown) => {
          reportCaughtError('jobs listener close after connect failure', error);
        });
      }
    })();
  }

  const pollTimer = setInterval(() => fireAndForget('jobs drain on poll', drain()), config.pollMs);
  pollTimer.unref?.();
  connectListener();
  fireAndForget('jobs initial drain', drain());

  const handle: JobsWorkerHandle = {
    wake: () => fireAndForget('jobs drain on wake', drain()),
    status: () => ({
      running: !stopped,
      workerId,
      kinds: handlers.map((handler) => handler.kind),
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
      if (activeWorker === handle) activeWorker = null;
      await client?.end().catch((error: unknown) => {
        reportCaughtError('jobs listener close on stop', error);
      });
    },
  };
  activeWorker = handle;
  return handle;
}
