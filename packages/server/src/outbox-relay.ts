import type { OutboxEvent } from '@dockflow/client/db/audit-schema';
import type { getDb } from '@dockflow/client/db/index';
import type { AuditOutboxTx } from './audit-outbox';
import { type OutboxEvent, outboxDeliveries, outboxEvents } from './db/audit-schema';
import { createDirectClient } from './db/create-direct-client';
import { getDb } from './db/index';
import { withSystemActor, withWorkspace } from './workspace-rls';

export interface OutboxRelayConfig {
  batchSize: number;
  leaseMs: number;
  maxAttempts: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  pollMs: number;
}

export const DEFAULT_OUTBOX_RELAY_CONFIG: OutboxRelayConfig = {
  batchSize: 50,
  leaseMs: 30_000,
  maxAttempts: 8,
  baseBackoffMs: 1_000,
  maxBackoffMs: 5 * 60_000,
  pollMs: 5_000,
};

export const CONFIG_ENV: Record<keyof OutboxRelayConfig, string> = {
  batchSize: 'DOCKFLOW_OUTBOX_BATCH_SIZE',
  leaseMs: 'DOCKFLOW_OUTBOX_LEASE_MS',
  maxAttempts: 'DOCKFLOW_OUTBOX_MAX_ATTEMPTS',
  baseBackoffMs: 'DOCKFLOW_OUTBOX_BASE_BACKOFF_MS',
  maxBackoffMs: 'DOCKFLOW_OUTBOX_MAX_BACKOFF_MS',
  pollMs: 'DOCKFLOW_OUTBOX_POLL_MS',
};

export interface OutboxConsumer {
  /** Stable ledger identity; renaming replays history to the new name. */
  name: string;
  topics: readonly string[] | '*';
  /**
   * Apply the event. `tx` is the transaction that also records the
   * delivery ledger row: database effects through `tx` commit or
   * roll back with the ledger, so they apply exactly once. Effects
   * outside the database must tolerate at-least-once invocation.
   */
  handle: (event: OutboxEvent, tx: AuditOutboxTx) => Promise<void>;
}

export interface OutboxStore {
  /**
   * Atomically claim up to `batchSize` due rows for `workerId`:
   * pending rows whose backoff expired plus claimed rows whose lease
   * expired (crashed/slow worker recovery). Increments `attempts`.
   */
  claim: (input: {
    workerId: string;
    topics: string[] | null;
    batchSize: number;
    leaseMs: number;
    now: Date;
  }) => Promise<OutboxEvent[]>;
  /** Run one consumer under the delivery ledger; 'duplicate' skips it. */
  deliver: (consumer: OutboxConsumer, event: OutboxEvent) => Promise<'delivered' | 'duplicate'>;
  /** Fenced completion: false when the lease was lost to another worker. */
  markDelivered: (eventId: number, workerId: string, now: Date) => Promise<boolean>;
  /** Fenced failure: retry at `nextAttemptAt`, or dead-letter when null. */
  markFailed: (
    eventId: number,
    workerId: string,
    input: { now: Date; nextAttemptAt: Date | null; error: string },
  ) => Promise<boolean>;
}

export interface OutboxRelayRunResult {
  claimed: number;
  delivered: number;
  duplicatesSkipped: number;
  retried: number;
  deadLettered: number;
  /** Completions refused because another worker took the lease over. */
  fenced: number;
}

export const LAST_ERROR_MAX_CHARS = 1000;

export type Db = NonNullable<ReturnType<typeof getDb>>;

export interface OutboxRelayStatus {
  running: boolean;
  workerId: string;
  listenerConnected: boolean;
  lastDrainAt: string | null;
  lastError: string | null;
  totals: OutboxRelayRunResult;
}

export interface OutboxRelayHandle {
  stop: () => Promise<void>;
  status: () => OutboxRelayStatus;
  /** Wake the relay now (the NOTIFY path; also the test seam). */
  wake: () => void;
}

export const MAX_DRAIN_ROUNDS = 100;

export const LISTENER_RECONNECT_MS = 5_000;

export const activeRelayState: { current: OutboxRelayHandle | null } = { current: null };
