import { describe, expect, test } from 'bun:test';
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core';
import { collectDbObservability } from '../../../packages/server/src/database/collect-db-observability';
import {
  type OutboxEvent,
  outboxDeliveries,
  outboxEvents,
} from '../../../packages/client/src/db/audit-schema';
import { claimableTopics } from '../../../packages/server/src/claimable-topics';
import { consumersForTopic } from '../../../packages/server/src/consumers-for-topic';
import { createDrizzleOutboxStore } from '../../../packages/server/src/create-drizzle-outbox-store';
import { collectDbObservability } from '../../../packages/server/src/database/collect-db-observability';
import { listOutboxAfter } from '../../../packages/server/src/list-outbox-after';
import { outboxBackoffMs } from '../../../packages/server/src/outbox-backoff-ms';
import { settingsCacheInvalidationConsumer } from '../../../packages/server/src/outbox-consumers';
import {
  DEFAULT_OUTBOX_RELAY_CONFIG,
  type OutboxConsumer,
  type OutboxRelayConfig,
  type OutboxStore,
} from '../../../packages/server/src/outbox-relay';
import { resolveOutboxRelayConfig } from '../../../packages/server/src/resolve-outbox-relay-config';
import { runOutboxRelayOnce } from '../../../packages/server/src/run-outbox-relay-once';
import { settingsCache, settingsCacheKey } from '../../../packages/server/src/settings-cache';
import { startOutboxRelay } from '../../../packages/server/src/start-outbox-relay';
import { validateOutboxConsumers } from '../../../packages/server/src/validate-outbox-consumers';

const T0 = new Date('2026-12-29T12:00:00Z');
const CONFIG: OutboxRelayConfig = {
  batchSize: 10,
  leaseMs: 30_000,
  maxAttempts: 3,
  baseBackoffMs: 1_000,
  maxBackoffMs: 60_000,
  pollMs: 5_000,
};

function event(partial: Partial<OutboxEvent> = {}): OutboxEvent {
  return {
    id: 1,
    userId: 'u1',
    workspaceId: null,
    topic: 'account.role.changed',
    payload: { userId: 'u1', role: 'admin' },
    attempts: 0,
    status: 'pending',
    claimedBy: null,
    claimedAt: null,
    leaseExpiresAt: null,
    nextAttemptAt: T0,
    lastError: null,
    deadLetteredAt: null,
    requestId: null,
    schemaVersion: 1,
    createdAt: T0,
    deliveredAt: null,
    ...partial,
  };
}

/** In-memory OutboxStore with the production store's semantics. */
function memoryStore(rows: OutboxEvent[]) {
  const ledger = new Set<string>();
  const store: OutboxStore = {
    async claim({ workerId, topics, batchSize, leaseMs, now }) {
      const due = rows
        .filter(
          (row) =>
            (topics === null || topics.includes(row.topic)) &&
            ((row.status === 'pending' && row.nextAttemptAt <= now) ||
              (row.status === 'claimed' &&
                row.leaseExpiresAt !== null &&
                row.leaseExpiresAt <= now)),
        )
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id)
        .slice(0, batchSize);
      for (const row of due) {
        row.status = 'claimed';
        row.claimedBy = workerId;
        row.claimedAt = now;
        row.leaseExpiresAt = new Date(now.getTime() + leaseMs);
        row.attempts += 1;
      }
      return due.map((row) => ({ ...row }));
    },
    async deliver(consumer, claimed) {
      const key = `${claimed.id}:${consumer.name}`;
      if (ledger.has(key)) return 'duplicate';
      await consumer.handle(claimed, undefined as never);
      ledger.add(key);
      return 'delivered';
    },
    async markDelivered(eventId, workerId, now) {
      const row = rows.find((r) => r.id === eventId);
      if (!row || row.status !== 'claimed' || row.claimedBy !== workerId) return false;
      row.status = 'delivered';
      row.deliveredAt = now;
      row.claimedBy = null;
      row.claimedAt = null;
      row.leaseExpiresAt = null;
      row.lastError = null;
      return true;
    },
    async markFailed(eventId, workerId, { now, nextAttemptAt, error }) {
      const row = rows.find((r) => r.id === eventId);
      if (!row || row.status !== 'claimed' || row.claimedBy !== workerId) return false;
      row.status = nextAttemptAt === null ? 'dead_letter' : 'pending';
      row.deadLetteredAt = nextAttemptAt === null ? now : null;
      if (nextAttemptAt) row.nextAttemptAt = nextAttemptAt;
      row.claimedBy = null;
      row.claimedAt = null;
      row.leaseExpiresAt = null;
      row.lastError = error;
      return true;
    },
  };
  return { store, ledger };
}

function recordingConsumer(name: string, topics: OutboxConsumer['topics'], seen: number[]) {
  return {
    name,
    topics,
    handle: async (claimed: OutboxEvent) => {
      seen.push(claimed.id);
    },
  } satisfies OutboxConsumer;
}

describe('outbox relay schema', () => {
  test('status, lease, backoff and dead-letter columns with claim index and checks', () => {
    const outbox = getTableConfig(outboxEvents);
    const columns = new Map(outbox.columns.map((c) => [c.name, c]));
    expect(columns.get('status')?.default).toBe('pending');
    expect(columns.get('status')?.notNull).toBe(true);
    for (const name of [
      'claimed_by',
      'claimed_at',
      'lease_expires_at',
      'next_attempt_at',
      'last_error',
      'dead_lettered_at',
    ]) {
      expect(columns.has(name), name).toBe(true);
    }
    expect(outbox.indexes.map((i) => i.config.name)).toContain('outbox_events_claim_idx');
    expect(outbox.checks.map((c) => c.name)).toEqual(
      expect.arrayContaining([
        'outbox_events_status',
        'outbox_events_delivered_consistent',
        'outbox_events_dead_letter_consistent',
        'outbox_events_claim_consistent',
      ]),
    );
    const deliveries = getTableConfig(outboxDeliveries);
    expect(deliveries.name).toBe('outbox_deliveries');
    expect(deliveries.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['event_id', 'consumer']);
  });
});

describe('outbox relay config and backoff', () => {
  test('env overrides apply, poll 0 disables, invalid values throw', () => {
    expect(resolveOutboxRelayConfig({})).toEqual(DEFAULT_OUTBOX_RELAY_CONFIG);
    expect(
      resolveOutboxRelayConfig({ DOCKFLOW_OUTBOX_BATCH_SIZE: '5', DOCKFLOW_OUTBOX_POLL_MS: '250' }),
    ).toMatchObject({ batchSize: 5, pollMs: 250 });
    expect(resolveOutboxRelayConfig({ DOCKFLOW_OUTBOX_POLL_MS: '0' })).toBeNull();
    expect(() => resolveOutboxRelayConfig({ DOCKFLOW_OUTBOX_BATCH_SIZE: 'many' })).toThrow(
      'DOCKFLOW_OUTBOX_BATCH_SIZE',
    );
    expect(() => resolveOutboxRelayConfig({ DOCKFLOW_OUTBOX_MAX_ATTEMPTS: '0' })).toThrow(
      'maxAttempts',
    );
  });

  test('backoff grows exponentially, jitters within +25%, and caps', () => {
    const first = outboxBackoffMs(1, 7, CONFIG);
    expect(first).toBeGreaterThanOrEqual(1_000);
    expect(first).toBeLessThanOrEqual(1_250);
    expect(outboxBackoffMs(2, 7, CONFIG)).toBeGreaterThanOrEqual(2_000);
    expect(outboxBackoffMs(3, 7, CONFIG)).toBeGreaterThanOrEqual(4_000);
    const capped = outboxBackoffMs(20, 7, CONFIG);
    expect(capped).toBeGreaterThanOrEqual(60_000);
    expect(capped).toBeLessThanOrEqual(75_000);
    // Deterministic per event+attempt: relays agree on the schedule.
    expect(outboxBackoffMs(2, 7, CONFIG)).toBe(outboxBackoffMs(2, 7, CONFIG));
  });

  test('consumer registry validation and topic matching', () => {
    const seen: number[] = [];
    const a = recordingConsumer('a', ['x.y'], seen);
    const star = recordingConsumer('star', '*', seen);
    expect(consumersForTopic([a, star], 'x.y').map((c) => c.name)).toEqual(['a', 'star']);
    expect(consumersForTopic([a, star], 'other').map((c) => c.name)).toEqual(['star']);
    expect(claimableTopics([a])).toEqual(['x.y']);
    expect(claimableTopics([a, star])).toBeNull();
  });
});

describe('outbox relay identity and paging guards', () => {
  test('backoff stays finite and deterministic for junk attempt or event id', () => {
    expect(outboxBackoffMs(Number.NaN, Number.NaN, CONFIG)).toBe(outboxBackoffMs(1, 0, CONFIG));
    expect(Number.isFinite(outboxBackoffMs(Number.POSITIVE_INFINITY, 7, CONFIG))).toBe(true);
  });

  test('consumer names and topics are exact ledger identities', () => {
    const exact = [recordingConsumer('roles', ['account.role.changed'], [])];
    expect(validateOutboxConsumers(exact)).toBe(exact);
    expect(() => validateOutboxConsumers([recordingConsumer(' roles', ['x.y'], [])])).toThrow(
      'surrounding space',
    );
    expect(() => validateOutboxConsumers([recordingConsumer('roles', [' x.y'], [])])).toThrow(
      'surrounding space',
    );
    expect(() => validateOutboxConsumers([recordingConsumer('roles', ['x.y', 'x.y'], [])])).toThrow(
      'twice',
    );
  });

  test('a padded or empty workerId is refused before anything is claimed', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    for (const workerId of ['', ' w1', 'w1 ']) {
      await expect(
        runOutboxRelayOnce(store, [recordingConsumer('roles', ['account.role.changed'], [])], {
          workerId,
          config: CONFIG,
          now: T0,
        }),
      ).rejects.toThrow('workerId');
    }
    expect(rows[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  test('catch-up paging refuses a non-finite limit before touching the database', async () => {
    for (const limit of [Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(listOutboxAfter({} as never, { afterId: 0, limit })).rejects.toThrow('limit');
    }
  });
});

describe('runOutboxRelayOnce', () => {
  test('delivers subscribed topics oldest-first and marks them delivered', async () => {
    const rows = [
      event({ id: 2, createdAt: new Date(T0.getTime() + 1000) }),
      event({ id: 1 }),
      event({ id: 3, topic: 'blob.uploaded', payload: { sha256: 'abc' } }),
    ];
    const { store } = memoryStore(rows);
    const seen: number[] = [];
    const result = await runOutboxRelayOnce(
      store,
      [recordingConsumer('roles', ['account.role.changed'], seen)],
      { workerId: 'w1', config: CONFIG, now: T0 },
    );
    expect(seen).toEqual([1, 2]);
    expect(result).toMatchObject({ claimed: 2, delivered: 2, retried: 0, deadLettered: 0 });
    expect(rows.find((r) => r.id === 1)).toMatchObject({
      status: 'delivered',
      attempts: 1,
      deliveredAt: T0,
    });
    // No consumer for blob.uploaded: honestly pending, not delivered.
    expect(rows.find((r) => r.id === 3)).toMatchObject({ status: 'pending', attempts: 0 });
  });

  test('no consumers claims nothing', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    const result = await runOutboxRelayOnce(store, [], {
      workerId: 'w1',
      config: CONFIG,
      now: T0,
    });
    expect(result.claimed).toBe(0);
    expect(rows[0]).toMatchObject({ status: 'pending', attempts: 0 });
  });

  test('failure retries after backoff, then delivers on the next attempt', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    let calls = 0;
    const flaky: OutboxConsumer = {
      name: 'flaky',
      topics: ['account.role.changed'],
      handle: async () => {
        calls += 1;
        if (calls === 1) throw new Error('downstream unavailable');
      },
    };
    const first = await runOutboxRelayOnce(store, [flaky], {
      workerId: 'w1',
      config: CONFIG,
      now: T0,
    });
    expect(first).toMatchObject({ claimed: 1, delivered: 0, retried: 1 });
    expect(rows[0]?.status).toBe('pending');
    expect(rows[0]?.lastError).toBe('downstream unavailable');
    expect(rows[0]?.nextAttemptAt.getTime()).toBeGreaterThan(T0.getTime() + 999);

    // Not due yet: a poll inside the backoff window claims nothing.
    const early = await runOutboxRelayOnce(store, [flaky], {
      workerId: 'w1',
      config: CONFIG,
      now: new Date(T0.getTime() + 500),
    });
    expect(early.claimed).toBe(0);

    const second = await runOutboxRelayOnce(store, [flaky], {
      workerId: 'w1',
      config: CONFIG,
      now: new Date(T0.getTime() + 2_000),
    });
    expect(second).toMatchObject({ claimed: 1, delivered: 1 });
    expect(rows[0]).toMatchObject({ status: 'delivered', attempts: 2, lastError: null });
  });

  test('attempt budget spent dead-letters with the error kept', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    const poison: OutboxConsumer = {
      name: 'poison',
      topics: '*',
      handle: async () => {
        throw new Error('always fails');
      },
    };
    let now = T0;
    for (let attempt = 1; attempt <= CONFIG.maxAttempts; attempt += 1) {
      const result = await runOutboxRelayOnce(store, [poison], {
        workerId: 'w1',
        config: CONFIG,
        now,
      });
      expect(result.claimed).toBe(1);
      now = new Date(now.getTime() + 120_000);
    }
    expect(rows[0]).toMatchObject({
      status: 'dead_letter',
      attempts: CONFIG.maxAttempts,
      lastError: 'always fails',
      deliveredAt: null,
    });
    expect(rows[0]?.deadLetteredAt).not.toBeNull();
    const after = await runOutboxRelayOnce(store, [poison], {
      workerId: 'w1',
      config: CONFIG,
      now,
    });
    expect(after.claimed).toBe(0);
  });

  test('expired lease is reclaimed; the stale worker is fenced out', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    const [claimedByA] = await store.claim({
      workerId: 'worker-a',
      topics: null,
      batchSize: 10,
      leaseMs: CONFIG.leaseMs,
      now: T0,
    });
    expect(claimedByA).toMatchObject({ status: 'claimed', claimedBy: 'worker-a', attempts: 1 });

    // Inside the lease another relay sees nothing to claim.
    const seen: number[] = [];
    const inside = await runOutboxRelayOnce(
      store,
      [recordingConsumer('roles', ['account.role.changed'], seen)],
      { workerId: 'worker-b', config: CONFIG, now: new Date(T0.getTime() + 1_000) },
    );
    expect(inside.claimed).toBe(0);

    // Worker A crashed; after lease expiry worker B recovers the row.
    const recovered = await runOutboxRelayOnce(
      store,
      [recordingConsumer('roles', ['account.role.changed'], seen)],
      { workerId: 'worker-b', config: CONFIG, now: new Date(T0.getTime() + CONFIG.leaseMs + 1) },
    );
    expect(recovered).toMatchObject({ claimed: 1, delivered: 1 });
    expect(seen).toEqual([1]);
    expect(rows[0]).toMatchObject({ status: 'delivered', attempts: 2 });

    // A late completion from the stale worker cannot overwrite state.
    expect(await store.markDelivered(1, 'worker-a', new Date())).toBe(false);
  });

  test('ledger dedupe: redelivery skips consumers that already applied', async () => {
    const rows = [event()];
    const { store, ledger } = memoryStore(rows);
    ledger.add('1:roles');
    const seen: number[] = [];
    const result = await runOutboxRelayOnce(
      store,
      [recordingConsumer('roles', ['account.role.changed'], seen)],
      { workerId: 'w1', config: CONFIG, now: T0 },
    );
    expect(seen).toEqual([]);
    expect(result).toMatchObject({ delivered: 1, duplicatesSkipped: 1 });
  });

  test('partial consumer failure retries only the failed consumer', async () => {
    const rows = [event()];
    const { store } = memoryStore(rows);
    const seen: string[] = [];
    let failSecond = true;
    const consumers: OutboxConsumer[] = [
      {
        name: 'first',
        topics: ['account.role.changed'],
        handle: async () => {
          seen.push('first');
        },
      },
      {
        name: 'second',
        topics: ['account.role.changed'],
        handle: async () => {
          seen.push('second');
          if (failSecond) throw new Error('second down');
        },
      },
    ];
    const first = await runOutboxRelayOnce(store, consumers, {
      workerId: 'w1',
      config: CONFIG,
      now: T0,
    });
    expect(first).toMatchObject({ retried: 1, delivered: 0 });
    failSecond = false;
    const second = await runOutboxRelayOnce(store, consumers, {
      workerId: 'w1',
      config: CONFIG,
      now: new Date(T0.getTime() + 2_000),
    });
    expect(second).toMatchObject({ delivered: 1, duplicatesSkipped: 1 });
    // 'first' applied exactly once across both attempts.
    expect(seen).toEqual(['first', 'second', 'second']);
  });
});

describe('drizzle outbox store SQL', () => {
  const dialect = new PgDialect();

  function fakeDb(claimRows: Array<Record<string, unknown>> = []) {
    const executed: Array<{ sql: string; params: unknown[] }> = [];
    const execute = async (query: unknown) => {
      const rendered = dialect.sqlToQuery(query as never);
      executed.push({ sql: rendered.sql, params: rendered.params });
      return { rows: claimRows };
    };
    const db = {
      execute,
      transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(fakeTx),
    };
    let ledgerRows: Array<{ eventId: number }> = [{ eventId: 1 }];
    const fakeTx = {
      execute,
      insert: () => ({
        values: () => ({
          onConflictDoNothing: () => ({
            returning: async () => ledgerRows,
          }),
        }),
      }),
    };
    return {
      db: db as never,
      executed,
      setLedgerRows: (rows: Array<{ eventId: number }>) => {
        ledgerRows = rows;
      },
    };
  }

  test('claim leases due rows FOR UPDATE SKIP LOCKED, topic-filtered, attempts incremented', async () => {
    const { db, executed } = fakeDb([
      {
        id: '9',
        user_id: 'u1',
        workspace_id: null,
        topic: 'account.role.changed',
        payload: { userId: 'u1' },
        attempts: 1,
        status: 'claimed',
        claimed_by: 'w1',
        claimed_at: T0,
        lease_expires_at: new Date(T0.getTime() + 30_000),
        next_attempt_at: T0,
        last_error: null,
        dead_lettered_at: null,
        request_id: null,
        schema_version: 1,
        created_at: T0,
        delivered_at: null,
      },
    ]);
    const store = createDrizzleOutboxStore(db);
    const claimed = await store.claim({
      workerId: 'w1',
      topics: ['account.role.changed'],
      batchSize: 10,
      leaseMs: 30_000,
      now: T0,
    });
    expect(claimed).toHaveLength(1);
    expect(claimed[0]).toMatchObject({ id: 9, topic: 'account.role.changed', attempts: 1 });
    // System-path context stamp precedes the claim statement.
    expect(executed[0]?.params).toContain('app.system_actor');
    const query = executed[1]?.sql.replace(/\s+/g, ' ') ?? '';
    expect(query).toContain('for update skip locked');
    expect(query).toContain("status = 'pending' and next_attempt_at <=");
    expect(query).toContain("status = 'claimed' and lease_expires_at <=");
    expect(query).toContain('attempts = e.attempts + 1');
    expect(query).toContain('order by created_at, id');
    expect(executed[1]?.params).toContain('account.role.changed');
    expect(executed[1]?.params).toContain('w1');
  });

  test('completion and failure updates are fenced by claimed_by', async () => {
    const { db, executed } = fakeDb([{ id: 1 }]);
    const store = createDrizzleOutboxStore(db);
    expect(await store.markDelivered(1, 'w1', T0)).toBe(true);
    expect(await store.markFailed(1, 'w1', { now: T0, nextAttemptAt: null, error: 'boom' })).toBe(
      true,
    );
    const updates = executed.filter((entry) => entry.sql.includes('update outbox_events'));
    expect(updates).toHaveLength(2);
    for (const entry of updates) {
      const query = entry.sql.replace(/\s+/g, ' ');
      expect(query).toContain("status = 'claimed' and claimed_by =");
      expect(entry.params).toContain('w1');
    }
    expect(updates[1]?.params).toContain('dead_letter');
    expect(updates[1]?.params).toContain('boom');
  });

  test('ledger insert gates the consumer: duplicate skips, new row runs it', async () => {
    const { db, setLedgerRows } = fakeDb();
    const store = createDrizzleOutboxStore(db);
    const seen: number[] = [];
    const consumer = recordingConsumer('roles', ['account.role.changed'], seen);
    expect(await store.deliver(consumer, event())).toBe('delivered');
    expect(seen).toEqual([1]);
    setLedgerRows([]);
    expect(await store.deliver(consumer, event())).toBe('duplicate');
    expect(seen).toEqual([1]);
  });
});

describe('built-in consumers and relay start', () => {
  test('settings cache consumer drops the affected entries, replay is a no-op', async () => {
    const key = settingsCacheKey('outbox-test-user');
    await settingsCache.get(key, async () => ({
      data: { theme: 'dark' },
      updatedAt: null,
      version: null,
    }));
    expect(settingsCache.stats().entries).toBeGreaterThan(0);
    await settingsCacheInvalidationConsumer.handle(
      event({ userId: 'outbox-test-user', payload: { userId: 'outbox-test-user' } }),
      undefined as never,
    );
    let loaderCalls = 0;
    await settingsCache.get(key, async () => {
      loaderCalls += 1;
      return { data: null, updatedAt: null, version: null };
    });
    expect(loaderCalls).toBe(1);
    // Replay: still succeeds, still just a cache drop.
    await settingsCacheInvalidationConsumer.handle(
      event({ userId: 'outbox-test-user', payload: { userId: 'outbox-test-user' } }),
      undefined as never,
    );
  });

  test('relay disabled by env starts nothing', () => {
    expect(
      startOutboxRelay([settingsCacheInvalidationConsumer], {
        env: { DOCKFLOW_OUTBOX_POLL_MS: '0' },
      }),
    ).toBeNull();
  });
});

describe('outbox observability', () => {
  test('pending, claimed and dead-lettered counts surface with a dead-letter alert', async () => {
    const snapshot = await collectDbObservability({
      pool: { total: 4, idle: 4, waiting: 0 },
      query: async (text) => {
        if (text.includes('outbox_events')) {
          return {
            rows: [{ oldest_seconds: 30, pending: 5, claimed: 2, dead_lettered: 1 }],
          };
        }
        if (text.includes('pg_stat_activity')) {
          return {
            rows: [{ connections: 2, max_connections: 100, long_transactions: 0, lock_waits: 0 }],
          };
        }
        if (text.includes('pg_stat_user_tables')) return { rows: [{ live: 100, dead: 0 }] };
        if (text.includes('pg_stat_database')) return { rows: [{ hit: 99, read: 1 }] };
        return { rows: [] };
      },
    });
    expect(snapshot.outboxPending).toBe(5);
    expect(snapshot.outboxClaimed).toBe(2);
    expect(snapshot.outboxDeadLettered).toBe(1);
    expect(snapshot.alerts).toContain('outbox events dead-lettered (see outbox_events.last_error)');
  });
});
