import { hostname } from 'node:os';
import { type OutboxEvent, outboxDeliveries, outboxEvents } from '@dockflow/client/db/audit-schema';
import { createDirectClient } from '@dockflow/client/db/create-direct-client';
import { getDb } from '@dockflow/client/db/index';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { withSystemActor, withWorkspace } from './workspace-rls';

/**
 * Transactional outbox relay (DB slice 3, issue #296;
 * .agents/notes/plans/database-design.md): claims due `outbox_events`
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

const CONFIG_ENV: Record<keyof OutboxRelayConfig, string> = {
  batchSize: 'DOCKFLOW_OUTBOX_BATCH_SIZE',
  leaseMs: 'DOCKFLOW_OUTBOX_LEASE_MS',
  maxAttempts: 'DOCKFLOW_OUTBOX_MAX_ATTEMPTS',
  baseBackoffMs: 'DOCKFLOW_OUTBOX_BASE_BACKOFF_MS',
  maxBackoffMs: 'DOCKFLOW_OUTBOX_MAX_BACKOFF_MS',
  pollMs: 'DOCKFLOW_OUTBOX_POLL_MS',
};

export function validateOutboxRelayConfig(config: OutboxRelayConfig): OutboxRelayConfig {
  for (const key of Object.keys(CONFIG_ENV) as Array<keyof OutboxRelayConfig>) {
    const value = config[key];
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`outbox relay: ${key} must be a non-negative integer, got ${value}`);
    }
  }
  if (config.batchSize < 1) throw new Error('outbox relay: batchSize must be at least 1');
  if (config.leaseMs < 1) throw new Error('outbox relay: leaseMs must be at least 1');
  if (config.maxAttempts < 1) throw new Error('outbox relay: maxAttempts must be at least 1');
  if (config.maxBackoffMs < config.baseBackoffMs) {
    throw new Error('outbox relay: maxBackoffMs must be at least baseBackoffMs');
  }
  return config;
}

/**
 * Env config, or null when the relay is disabled on this instance
 * (`DOCKFLOW_OUTBOX_POLL_MS=0`). Invalid values throw — a relay that
 * cannot run as configured must say so, not guess.
 */
export function resolveOutboxRelayConfig(
  env: Record<string, string | undefined>,
): OutboxRelayConfig | null {
  const config = { ...DEFAULT_OUTBOX_RELAY_CONFIG };
  for (const key of Object.keys(CONFIG_ENV) as Array<keyof OutboxRelayConfig>) {
    const raw = env[CONFIG_ENV[key]]?.trim();
    if (raw === undefined || raw === '') continue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
      throw new Error(`outbox relay: ${CONFIG_ENV[key]} must be an integer, got ${raw}`);
    }
    config[key] = value;
  }
  validateOutboxRelayConfig(config);
  return config.pollMs === 0 ? null : config;
}

/**
 * Retry delay after `attempt` (1-based, the attempt that just
 * failed): exponential from `baseBackoffMs`, capped at
 * `maxBackoffMs`, plus deterministic per-event jitter (up to +25%)
 * so a fleet of relays does not retry a poison batch in lockstep.
 */
export function outboxBackoffMs(
  attempt: number,
  eventId: number,
  config: Pick<OutboxRelayConfig, 'baseBackoffMs' | 'maxBackoffMs'>,
): number {
  const safeAttempt = Number.isFinite(attempt) ? Math.max(1, Math.trunc(attempt)) : 1;
  const safeEventId = Number.isFinite(eventId) ? Math.trunc(eventId) : 0;
  const exponent = Math.min(Math.max(safeAttempt - 1, 0), 30);
  const delay = Math.min(config.maxBackoffMs, config.baseBackoffMs * 2 ** exponent);
  const hash = Math.abs((safeEventId * 2_654_435_761 + safeAttempt * 40_503) % 1000) / 1000;
  return Math.round(delay + delay * 0.25 * hash);
}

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

export function validateOutboxConsumers(
  consumers: readonly OutboxConsumer[],
): readonly OutboxConsumer[] {
  const names = new Set<string>();
  for (const consumer of consumers) {
    const name = consumer.name;
    if (!name.trim()) throw new Error('outbox relay: consumer name must not be empty');
    if (name !== name.trim()) {
      throw new Error(`outbox relay: consumer name ${JSON.stringify(name)} has surrounding space`);
    }
    if (names.has(name)) throw new Error(`outbox relay: duplicate consumer ${name}`);
    names.add(name);
    if (consumer.topics !== '*') {
      if (consumer.topics.length === 0) {
        throw new Error(`outbox relay: consumer ${name} subscribes to no topics`);
      }
      const topics = new Set<string>();
      for (const topic of consumer.topics) {
        if (!topic.trim()) throw new Error(`outbox relay: consumer ${name} has an empty topic`);
        if (topic !== topic.trim()) {
          throw new Error(
            `outbox relay: consumer ${name} topic ${JSON.stringify(topic)} has surrounding space`,
          );
        }
        if (topics.has(topic)) {
          throw new Error(`outbox relay: consumer ${name} subscribes to ${topic} twice`);
        }
        topics.add(topic);
      }
    }
  }
  return consumers;
}

export function consumersForTopic(
  consumers: readonly OutboxConsumer[],
  topic: string,
): OutboxConsumer[] {
  return consumers.filter((consumer) => consumer.topics === '*' || consumer.topics.includes(topic));
}

/** Topics the relay may claim; null means every topic (a `*` consumer). */
export function claimableTopics(consumers: readonly OutboxConsumer[]): string[] | null {
  if (consumers.some((consumer) => consumer.topics === '*')) return null;
  return [...new Set(consumers.flatMap((consumer) => [...(consumer.topics as string[])]))];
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

const LAST_ERROR_MAX_CHARS = 1000;

export function outboxErrorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, LAST_ERROR_MAX_CHARS);
}

export async function runOutboxRelayOnce(
  store: OutboxStore,
  consumers: readonly OutboxConsumer[],
  options: { workerId: string; config?: OutboxRelayConfig; now?: Date },
): Promise<OutboxRelayRunResult> {
  const config = validateOutboxRelayConfig(options.config ?? DEFAULT_OUTBOX_RELAY_CONFIG);
  validateOutboxConsumers(consumers);
  if (!options.workerId.trim() || options.workerId !== options.workerId.trim()) {
    throw new Error('outbox relay: workerId must be a non-empty exact identity');
  }
  const result: OutboxRelayRunResult = {
    claimed: 0,
    delivered: 0,
    duplicatesSkipped: 0,
    retried: 0,
    deadLettered: 0,
    fenced: 0,
  };
  if (consumers.length === 0) return result;
  const now = options.now ?? new Date();
  const claimed = await store.claim({
    workerId: options.workerId,
    topics: claimableTopics(consumers),
    batchSize: config.batchSize,
    leaseMs: config.leaseMs,
    now,
  });
  result.claimed = claimed.length;
  for (const event of claimed) {
    try {
      for (const consumer of consumersForTopic(consumers, event.topic)) {
        const outcome = await store.deliver(consumer, event);
        if (outcome === 'duplicate') result.duplicatesSkipped += 1;
      }
    } catch (error) {
      const dead = event.attempts >= config.maxAttempts;
      const applied = await store.markFailed(event.id, options.workerId, {
        now,
        nextAttemptAt: dead
          ? null
          : new Date(now.getTime() + outboxBackoffMs(event.attempts, event.id, config)),
        error: outboxErrorText(error),
      });
      if (!applied) result.fenced += 1;
      else if (dead) result.deadLettered += 1;
      else result.retried += 1;
      continue;
    }
    const applied = await store.markDelivered(event.id, options.workerId, now);
    if (applied) result.delivered += 1;
    else result.fenced += 1;
  }
  return result;
}

type Db = NonNullable<ReturnType<typeof getDb>>;

function dateOrNull(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value : new Date(String(value));
}

function rowToEvent(row: Record<string, unknown>): OutboxEvent {
  return {
    id: Number(row.id),
    userId: (row.user_id as string | null) ?? null,
    workspaceId: (row.workspace_id as string | null) ?? null,
    topic: String(row.topic),
    payload: (row.payload as Record<string, unknown> | null) ?? {},
    attempts: Number(row.attempts),
    status: String(row.status),
    claimedBy: (row.claimed_by as string | null) ?? null,
    claimedAt: dateOrNull(row.claimed_at),
    leaseExpiresAt: dateOrNull(row.lease_expires_at),
    nextAttemptAt: dateOrNull(row.next_attempt_at) ?? new Date(0),
    lastError: (row.last_error as string | null) ?? null,
    deadLetteredAt: dateOrNull(row.dead_lettered_at),
    requestId: (row.request_id as string | null) ?? null,
    schemaVersion: Number(row.schema_version),
    createdAt: dateOrNull(row.created_at) ?? new Date(0),
    deliveredAt: dateOrNull(row.delivered_at),
  };
}

/** Production store: raw claim SQL (SKIP LOCKED lease) + ledger delivery. */
export function createDrizzleOutboxStore(db: Db): OutboxStore {
  return {
    async claim({ workerId, topics, batchSize, leaseMs, now }) {
      const leaseExpiresAt = new Date(now.getTime() + leaseMs);
      const topicFilter =
        topics === null
          ? sql``
          : sql`and topic in (${sql.join(
              topics.map((topic) => sql`${topic}`),
              sql`, `,
            )})`;
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events e
        set status = 'claimed',
            claimed_by = ${workerId},
            claimed_at = ${now},
            lease_expires_at = ${leaseExpiresAt},
            attempts = e.attempts + 1
        where e.id in (
          select id from outbox_events
          where ((status = 'pending' and next_attempt_at <= ${now})
              or (status = 'claimed' and lease_expires_at <= ${now}))
            ${topicFilter}
          order by created_at, id
          limit ${batchSize}
          for update skip locked
        )
        returning e.*
      `),
      );
      return (result.rows as Array<Record<string, unknown>>).map(rowToEvent);
    },
    async deliver(consumer, event) {
      return withSystemActor(
        db,
        async (tx) => {
          const inserted = await tx
            .insert(outboxDeliveries)
            .values({ eventId: event.id, consumer: consumer.name })
            .onConflictDoNothing()
            .returning({ eventId: outboxDeliveries.eventId });
          if (inserted.length === 0) return 'duplicate' as const;
          await consumer.handle(event, tx as AuditOutboxTx);
          return 'delivered' as const;
        },
        { userId: event.userId, workspaceId: event.workspaceId },
      );
    },
    async markDelivered(eventId, workerId, now) {
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events
        set status = 'delivered', delivered_at = ${now},
            claimed_by = null, claimed_at = null, lease_expires_at = null,
            last_error = null
        where id = ${eventId} and status = 'claimed' and claimed_by = ${workerId}
        returning id
      `),
      );
      return result.rows.length > 0;
    },
    async markFailed(eventId, workerId, { now, nextAttemptAt, error }) {
      const dead = nextAttemptAt === null;
      const result = await withSystemActor(db, (tx) =>
        tx.execute(sql`
        update outbox_events
        set status = ${dead ? 'dead_letter' : 'pending'},
            dead_lettered_at = ${dead ? now : null},
            next_attempt_at = coalesce(${nextAttemptAt}, next_attempt_at),
            claimed_by = null, claimed_at = null, lease_expires_at = null,
            last_error = ${error}
        where id = ${eventId} and status = 'claimed' and claimed_by = ${workerId}
        returning id
      `),
      );
      return result.rows.length > 0;
    },
  };
}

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

const MAX_DRAIN_ROUNDS = 100;
const LISTENER_RECONNECT_MS = 5_000;

let activeRelay: OutboxRelayHandle | null = null;

/** Status of the relay running in this process, or null when none is. */
export function outboxRelayStatus(): OutboxRelayStatus | null {
  return activeRelay?.status() ?? null;
}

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
      if (activeRelay === handle) activeRelay = null;
      await client?.end().catch((error: unknown) => {
        ignoreCaughtError(
          'poll timer in outbox relay',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
    },
  };
  activeRelay = handle;
  return handle;
}

/**
 * Reconnect catch-up: events after `afterId` in id order, keyset
 * paginated (never OFFSET, so concurrent inserts cannot shift a
 * page). `nextCursor` is the last returned id when a full page came
 * back, else null (caught up). Optional user scoping keeps a
 * per-user consumer inside its own events.
 */
export async function listOutboxAfter(
  db: Db,
  input: { afterId: number; limit?: number; userId?: string },
): Promise<{ events: OutboxEvent[]; nextCursor: number | null }> {
  if (!Number.isSafeInteger(input.afterId) || input.afterId < 0) {
    throw new Error('outbox-relay: afterId must be a non-negative integer');
  }
  if (input.limit !== undefined && !Number.isFinite(input.limit)) {
    throw new Error('outbox-relay: limit must be a finite number');
  }
  const limit = Math.min(100, Math.max(1, Math.trunc(input.limit ?? 100)));
  const scope = input.userId
    ? and(gt(outboxEvents.id, input.afterId), eq(outboxEvents.userId, input.userId))
    : gt(outboxEvents.id, input.afterId);
  const read = (tx: Pick<Db, 'select'>) =>
    tx.select().from(outboxEvents).where(scope).orderBy(asc(outboxEvents.id)).limit(limit);
  const events = input.userId
    ? await withWorkspace(db, { userId: input.userId }, read)
    : await withSystemActor(db, read);
  const last = events[events.length - 1];
  return { events, nextCursor: events.length === limit && last ? last.id : null };
}
