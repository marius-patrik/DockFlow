/**
 * LISTEN/NOTIFY realtime verification (database.md §22) against a
 * real PostgreSQL: a throwaway embedded cluster, or a scratch
 * database on the configured server when DATABASE_URL is set (CI
 * service) — never the app schema, nothing outside a temp directory.
 *
 * Proven here through the production code paths, with the relay poll
 * stretched to 60 s so delivery can only come from the NOTIFY path:
 * - transactional outbox write (`writeAuditAndOutbox`) wakes the
 *   relay listener, the consumer receives the event, the row lands
 *   `delivered` with its `outbox_deliveries` ledger entry;
 * - a rolled-back transaction leaves no outbox row and no delivery;
 * - an oversized NOTIFY topic fails at the writer and rolls back;
 * - cursor catch-up (`listOutboxAfter`) pages by id keyset exactly,
 *   with `nextCursor` only on full pages and exact user scoping;
 * - cache-invalidation NOTIFY drops the primed settings-cache entry;
 * - terminating both listener backends (database restart shape):
 *   an event committed while the relay listener is down is delivered
 *   by the reconnect catch-up drain, and the cache listener
 *   reconnects and honours the next invalidation poke.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool } from 'pg';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

async function waitFor(name: string, probe: () => Promise<boolean>, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await probe()) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  console.log(`FAIL  timed out waiting for ${name}`);
  failures += 1;
  return false;
}

const dataDir = mkdtempSync(path.join(tmpdir(), 'dockflow-listen-notify-smoke-'));
const port = 20000 + ((process.pid * 7) % 20000);
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'dockflow',
  password: 'dockflow',
  port,
  persistent: false,
  autoRehydrateSymlinks: true,
  createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
});

// With DATABASE_URL (CI service / operator cluster) the suite runs in
// its own throwaway database on that server, never the app schema;
// without one it boots the embedded cluster above.
const externalUrl = process.env.DATABASE_URL;
const scratchDb = `dockflow_listen_notify_smoke_${process.pid}`;
let adminPool: Pool | undefined;
let pool: Pool | undefined;
let stopRelay: (() => Promise<void>) | undefined;
let stopCacheListener: (() => Promise<void>) | undefined;
try {
  let connectionString: string;
  if (externalUrl) {
    adminPool = new Pool({ connectionString: externalUrl });
    await adminPool.query(`create database ${scratchDb}`);
    const url = new URL(externalUrl);
    url.pathname = `/${scratchDb}`;
    connectionString = url.toString();
  } else {
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('dockflow');
    connectionString = `postgresql://dockflow:dockflow@127.0.0.1:${port}/dockflow`;
  }
  // Production code resolves its database from the environment; point
  // it at the throwaway cluster before importing it.
  process.env.DATABASE_URL = connectionString;
  delete process.env.DATABASE_DIRECT_URL;

  pool = new Pool({
    connectionString,
    options: '-c search_path=app,auth,system,public,pg_temp',
  });
  pool.on('error', () => undefined);
  adminPool?.on('error', () => undefined);
  const query = async (text: string, params?: unknown[]) => {
    const result = await pool!.query(text, params as never[]);
    return { rows: result.rows as Array<Record<string, unknown>>, rowCount: result.rowCount };
  };
  const one = async (text: string, params?: unknown[]) => (await query(text, params)).rows[0] ?? {};

  // Minimal real shape of the three realtime tables (columns exactly
  // as audit-schema.ts; FKs to user/workspaces are not under test).
  await query(
    'create schema if not exists app; create schema if not exists auth; create schema if not exists system;',
  );
  await query(`create table system.audit_events (
    id bigint generated always as identity primary key,
    user_id text, workspace_id uuid, actor_type text not null,
    actor_id text, action text not null, entity_type text, entity_id text,
    metadata jsonb not null default '{}', request_id text,
    schema_version integer not null default 1,
    created_at timestamptz not null default now())`);
  await query(`create table system.outbox_events (
    id bigint generated always as identity primary key,
    user_id text, workspace_id uuid, topic text not null,
    payload jsonb not null default '{}',
    attempts integer not null default 0,
    status text not null default 'pending',
    claimed_by text, claimed_at timestamptz, lease_expires_at timestamptz,
    next_attempt_at timestamptz not null default now(),
    last_error text, dead_lettered_at timestamptz, request_id text,
    schema_version integer not null default 1,
    created_at timestamptz not null default now(), delivered_at timestamptz)`);
  await query(`create table system.outbox_deliveries (
    event_id bigint not null references system.outbox_events(id) on delete cascade,
    consumer text not null, workspace_id uuid,
    delivered_at timestamptz not null default now(),
    primary key (event_id, consumer))`);

  const { getDb, getPool } = await import('../../packages/server/src/db/index');
  const { writeAuditAndOutbox } = await import('../../packages/server/src/write-audit-and-outbox');
  const { listOutboxAfter } = await import('../../packages/server/src/list-outbox-after');
  const { startOutboxRelay } = await import('../../packages/server/src/start-outbox-relay');
  const { startCacheInvalidationListener } = await import(
    '../../packages/server/src/start-cache-invalidation-listener'
  );
  const { settingsCache, settingsCacheKey } = await import(
    '../../packages/server/src/settings-cache'
  );
  const db = getDb();
  if (!db) throw new Error('getDb returned null against the throwaway cluster');

  const received: number[] = [];
  const relay = startOutboxRelay(
    [
      {
        name: 'listen-notify-smoke',
        topics: ['smoke.realtime'],
        handle: async (event) => {
          received.push(event.id);
        },
      },
    ],
    // Poll stretched far past every wait below: only NOTIFY (and the
    // reconnect catch-up drain) can deliver inside this suite.
    { env: { DOCKFLOW_OUTBOX_POLL_MS: '60000' }, workerId: 'listen-notify-smoke' },
  );
  if (!relay) throw new Error('startOutboxRelay returned null');
  stopRelay = relay.stop;
  stopCacheListener = await startCacheInvalidationListener({ reconnectMs: 200 });

  await waitFor('relay listener connected', async () => relay.status().listenerConnected, 10_000);
  const listenerBackends = async () =>
    Number(
      (
        await one(
          `select count(*)::int as n from pg_stat_activity
           where application_name = 'dockflow-listener' and datname = current_database()`,
        )
      ).n,
    );
  await waitFor(
    'both listener backends present',
    async () => (await listenerBackends()) >= 2,
    10_000,
  );

  // 1. Transactional write -> NOTIFY -> consumer, delivered + ledger.
  const startedAt = Date.now();
  await db.transaction(async (tx) => {
    await writeAuditAndOutbox(tx as never, {
      userId: 'u1',
      actorType: 'system',
      action: 'smoke.write',
      topic: 'smoke.realtime',
      payload: { n: 1 },
    });
  });
  await waitFor('consumer receives NOTIFY-woken event', async () => received.length === 1, 10_000);
  check('delivery beat the 60s poll (NOTIFY path)', Date.now() - startedAt < 10_000);
  const first = await one(`select id, status from outbox_events where topic = 'smoke.realtime'`);
  check('outbox row delivered', first.status === 'delivered', `status=${String(first.status)}`);
  check('consumer got the written event id', received[0] === Number(first.id));
  const ledger = await one(
    `select count(*)::int as n from outbox_deliveries where event_id = $1 and consumer = 'listen-notify-smoke'`,
    [first.id],
  );
  check('delivery ledger row written', Number(ledger.n) === 1);

  // 2. Rollback leaves no row and no delivery.
  await db
    .transaction(async (tx) => {
      await writeAuditAndOutbox(tx as never, {
        userId: 'u1',
        actorType: 'system',
        action: 'smoke.rollback',
        topic: 'smoke.realtime',
      });
      throw new Error('smoke rollback');
    })
    .catch(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const afterRollback = await one(
    `select count(*)::int as n from outbox_events where topic = 'smoke.realtime'`,
  );
  check('rolled-back write left no outbox row', Number(afterRollback.n) === 1);
  check('rolled-back write delivered nothing', received.length === 1);

  // 3. Oversized NOTIFY topic fails at the writer, transaction rolls back.
  let oversizedError = '';
  await db
    .transaction(async (tx) => {
      await writeAuditAndOutbox(tx as never, {
        actorType: 'system',
        action: 'smoke.oversized',
        topic: 'x'.repeat(8000),
      });
    })
    .catch((error: unknown) => {
      oversizedError = error instanceof Error ? error.message : String(error);
    });
  check('oversized topic rejected at writer', oversizedError.includes('NOTIFY payload'));
  const oversizedRows = await one(
    `select count(*)::int as n from outbox_events where length(topic) >= 8000`,
  );
  check('oversized write left no outbox row', Number(oversizedRows.n) === 0);

  // 4. Cursor catch-up: exact keyset pages, nextCursor, user scoping.
  const cursorIds: number[] = [];
  for (const userId of ['u1', 'u2', 'u1', 'u2', 'u1']) {
    const row = await one(
      `insert into outbox_events (user_id, topic) values ($1, 'smoke.cursor') returning id`,
      [userId],
    );
    cursorIds.push(Number(row.id));
  }
  const page1 = await listOutboxAfter(db as never, { afterId: cursorIds[0]! - 1, limit: 2 });
  check(
    'cursor page 1 exact',
    JSON.stringify(page1.events.map((e) => e.id)) === JSON.stringify(cursorIds.slice(0, 2)),
  );
  check('full page carries nextCursor', page1.nextCursor === cursorIds[1]);
  const page2 = await listOutboxAfter(db as never, { afterId: page1.nextCursor!, limit: 2 });
  check(
    'cursor page 2 exact',
    JSON.stringify(page2.events.map((e) => e.id)) === JSON.stringify(cursorIds.slice(2, 4)),
  );
  const page3 = await listOutboxAfter(db as never, { afterId: page2.nextCursor!, limit: 2 });
  check(
    'cursor final page exact',
    JSON.stringify(page3.events.map((e) => e.id)) === JSON.stringify(cursorIds.slice(4)),
  );
  check('short page caught up (nextCursor null)', page3.nextCursor === null);
  const scoped = await listOutboxAfter(db as never, {
    afterId: cursorIds[0]! - 1,
    limit: 100,
    userId: 'u2',
  });
  check(
    'user-scoped cursor exact',
    JSON.stringify(scoped.events.map((e) => e.id)) === JSON.stringify([cursorIds[1], cursorIds[3]]),
  );

  // 5. Cache-invalidation NOTIFY drops the primed entry.
  let loads = 0;
  const load = async () => {
    loads += 1;
    return { data: { loads }, updatedAt: null, version: null };
  };
  const key = settingsCacheKey('smoke-user');
  await settingsCache.get(key, load);
  await settingsCache.get(key, load);
  check('settings cache primed (one load)', loads === 1);
  await query(`select pg_notify('dockflow_cache_invalidate', $1)`, [key]);
  await waitFor(
    'cache entry invalidated by NOTIFY',
    async () => {
      await settingsCache.get(key, load);
      return loads === 2;
    },
    10_000,
  );

  // 6. Listener backends terminated: reconnect + catch-up.
  await query(
    `select pg_terminate_backend(pid) from pg_stat_activity
     where application_name = 'dockflow-listener' and datname = current_database()`,
  );
  // Commit while the relay listener is down: its poke is missed, so
  // only the reconnect catch-up drain can deliver before the poll.
  await db.transaction(async (tx) => {
    await writeAuditAndOutbox(tx as never, {
      userId: 'u1',
      actorType: 'system',
      action: 'smoke.reconnect',
      topic: 'smoke.realtime',
      payload: { n: 2 },
    });
  });
  await waitFor(
    'event committed during listener outage delivered after reconnect',
    async () => received.length === 2,
    20_000,
  );
  check('relay listener reconnected', relay.status().listenerConnected);
  await waitFor('cache listener reconnected', async () => (await listenerBackends()) >= 2, 20_000);
  await query(`select pg_notify('dockflow_cache_invalidate', $1)`, [key]);
  await waitFor(
    'cache invalidation honoured after reconnect',
    async () => {
      await settingsCache.get(key, load);
      return loads === 3;
    },
    10_000,
  );

  await stopRelay?.();
  stopRelay = undefined;
  await stopCacheListener?.();
  stopCacheListener = undefined;
  await getPool()?.end();
} catch (error) {
  console.error('FAIL  suite error:', error);
  failures += 1;
} finally {
  await stopRelay?.().catch(() => undefined);
  await stopCacheListener?.().catch(() => undefined);
  await pool?.end().catch(() => undefined);
  if (externalUrl && adminPool) {
    await adminPool
      .query(`drop database if exists ${scratchDb} with (force)`)
      .catch(() => undefined);
    await adminPool.end().catch(() => undefined);
  } else {
    await pg.stop().catch(() => undefined);
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.log(failures === 0 ? 'listen-notify smoke: all checks passed' : `${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
