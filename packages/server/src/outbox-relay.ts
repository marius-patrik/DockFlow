import type { OutboxEvent } from '@dockflow/client/db/audit-schema';
import type { getDb } from '@dockflow/client/db/index';
import type { AuditOutboxTx } from './audit-outbox';
import { type OutboxEvent, outboxDeliveries, outboxEvents } from './db/audit-schema';
import { createDirectClient } from './db/create-direct-client';
import { getDb } from './db/index';
import { withSystemActor, withWorkspace } from './workspace-rls';

/**
 * Transactional outbox relay (DB slice 3, issue #296;
 * .agents/plans/database-design.md): claims due `outbox_events`
 * rows under a lease (`FOR UPDATE SKIP LOCKED`, so concurrent relays
 * partition the queue), delivers each event to every registered
 * consumer for its topic, and only then marks it delivered —
 * at-least-once end to end. A crash or lease expiry makes the row
 * claimable again; the per-consumer `outbox_deliveries` ledger,
 * written in the same transaction as the consumer's database
 * effects, makes redelivery skip consumers that already applied the
 * event. Failures retry with exponential backoff and dead-letter
 * (status `dead_letter`, `last_error` kept) once the attempt budget
 * is spent — never silently dropped, never marked delivered.
 *
 * Wake-up is `LISTEN dockflow_outbox` on a dedicated direct
 * connection (writers `pg_notify` in the business transaction) with
 * a poll fallback that also covers missed pokes, reconnects, and
 * rows whose backoff expires. Topics with no registered consumer are
 * not claimed: they stay honestly `pending` (visible in
 * `db.observability`) until a consumer registers, then deliver.
 * Claim order is oldest-first; there is no per-topic ordering
 * guarantee across retries, so consumers must be idempotent and
 * order-tolerant. RLS: claim/complete run on the audited system
 * path (`withSystemActor`, database.md §15 — the relay serves every
 * tenant), delivery additionally narrows to the event's user/
 * workspace so consumer effects stay inside that tenant, and
 * catch-up reads run as the scoped user or the system path.
 * All processing is server-side; tunables are env
 * (`DOCKFLOW_OUTBOX_*`), `DOCKFLOW_OUTBOX_POLL_MS=0` disables the
 * relay on an instance (e.g. a dedicated relay host runs it instead).
 */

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
