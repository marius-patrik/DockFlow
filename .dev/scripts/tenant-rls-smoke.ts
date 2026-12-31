/**
 * Cross-tenant tenant-table RLS suite (PLAN rows 9/47, issue #322).
 *
 * Runs the real policy DDL (`db/tenant-rls-sql.ts`, migration 0039)
 * and the real membership helper (`db/rls-helpers.ts`) against a
 * throwaway embedded PostgreSQL cluster. The 25 contract tables are
 * created in minimal shape (id + owner + workspace_id NOT NULL)
 * generated from `WORKSPACE_CONTRACT_TABLES`, so a new contract
 * table is covered the day it joins the registry; full-schema shape
 * is proven by db:push/migrations and the db-tenant-rls unit gate.
 *
 * Proven here, two tenants plus a shared membership, every attempt
 * as a fresh non-owner NOBYPASSRLS role (the production app-role
 * shape): own + shared rows readable, other-tenant rows invisible
 * to read/update/delete, cross-tenant insert refused by WITH CHECK,
 * unset principal fail-closed, `app.workspace_id` pinning to one
 * workspace (shard key), and the owner connection still bypassing
 * (expand phase: ENABLE without FORCE until the host role flip).
 *
 * Audit/outbox (migration 0040) ride the same suite: member rows,
 * self rows and system rows (null user/workspace) each admit only
 * their path — system rows and the relay claim/complete updates
 * only under `app.system_actor = 'on'`, the delivery ledger scopes
 * through its parent event, unset principal fail-closed.
 *
 * Share path (migration 0041) rides it too: a CAD design in B's
 * workspace shared edit/comment/view to non-members, plus live/
 * revoked/expired guest links — sharees read and write exactly
 * their role, guests read design+collab only, ownership transfer
 * refuses, unshared principals and wrong tokens see nothing, and
 * the workspace pin binds the share path too.
 *
 * GUC wiring rides it too: the real pool wrapper
 * (`apply-rls-context-to-pool.ts`) + ambient context
 * (`runWithRlsContext`, what `protectedProcedure` establishes)
 * against a login non-owner role — single-statement and
 * transaction writers succeed as their tenant, cross-tenant
 * writes refuse, no-context statements see nothing, and a pooled
 * connection leaks no principal into the next statement.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool, type PoolClient } from 'pg';
import { applyRlsContextToPool } from '../../packages/server/src/db/apply-rls-context-to-pool';
import {
  AUDIT_OUTBOX_RLS_SQL,
  AUDIT_OUTBOX_RLS_TABLES,
} from '../../packages/server/src/db/audit-outbox-rls-sql';
import { RLS_HELPERS_SQL } from '../../packages/server/src/db/rls-helpers';
import { runWithRlsContext } from '../../packages/server/src/db/run-with-rls-context';
import { SHARE_RLS_SQL } from '../../packages/server/src/db/share-rls-sql';
import { TENANT_RLS_SQL, TENANT_RLS_TABLES } from '../../packages/server/src/db/tenant-rls-sql';
import { WORKSPACE_CONTRACT_TABLES } from '../../packages/server/src/db/workspace-backfill-sql';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const userA = `tenant-rls-a-${suffix}`;
const userB = `tenant-rls-b-${suffix}`;
const wsA = '00000000-0000-7000-8000-0000000000a1';
const wsShared = '00000000-0000-7000-8000-0000000000a2';
const wsB = '00000000-0000-7000-8000-0000000000b1';
const role = `dockflow_tenant_rls_${process.pid}`;

const dataDir = mkdtempSync(path.join(tmpdir(), 'dockflow-tenant-rls-smoke-'));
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

const externalUrl = process.env.DATABASE_URL;
const scratchDb = `dockflow_tenant_rls_smoke_${process.pid}`;
let adminPool: Pool | undefined;
let pool: Pool | undefined;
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
    connectionString = `postgres://dockflow:dockflow@127.0.0.1:${port}/dockflow`;
  }
  pool = new Pool({ connectionString, options: '-c search_path=app,auth,system,public,pg_temp' });
  const db = pool;
  await pool.query(
    'create schema if not exists app; create schema if not exists auth; create schema if not exists system;',
  );

  await pool.query(`
    create table auth."user" (id text primary key, email text not null default '');
    create table workspaces (
      id uuid primary key, owner_id text not null, name text not null,
      slug text not null, kind text not null default 'shared',
      storage_bytes bigint not null default 0, deleted_at timestamptz);
    create table workspace_members (
      workspace_id uuid not null, user_id text not null, role text not null,
      primary key (workspace_id, user_id));
    ${WORKSPACE_CONTRACT_TABLES.map(({ table, ownerColumn }) =>
      table === 'cad_designs'
        ? `create table cad_designs (id serial primary key, user_id text not null, workspace_id uuid not null, name text not null, document jsonb not null default '{}');`
        : `create table ${table} (id serial primary key, ${ownerColumn} text not null, workspace_id uuid not null);`,
    ).join('\n')}
    create table system.audit_events (
      id bigint generated always as identity primary key,
      user_id text, workspace_id uuid, actor_type text not null, action text not null);
    create table system.outbox_events (
      id bigint generated always as identity primary key,
      user_id text, workspace_id uuid, topic text not null,
      status text not null default 'pending', claimed_by text);
    create table system.outbox_deliveries (
      event_id bigint not null references outbox_events(id) on delete cascade,
      consumer text not null, workspace_id uuid,
      primary key (event_id, consumer));
  `);
  await pool.query(RLS_HELPERS_SQL);
  await pool.query(TENANT_RLS_SQL);
  await pool.query(AUDIT_OUTBOX_RLS_SQL);
  await pool.query(SHARE_RLS_SQL);
  // Replay-safe: the same DDL converges a second time (db:push path).
  await pool.query(TENANT_RLS_SQL);
  await pool.query(AUDIT_OUTBOX_RLS_SQL);
  await pool.query(SHARE_RLS_SQL);

  const catalog = await pool.query<{
    relname: string;
    rls: boolean;
    forced: boolean;
    policies: string;
  }>(
    `select c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
            (select count(*) from pg_policy p where p.polrelid = c.oid)::text as policies
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'app' and c.relname = any($1)`,
    [TENANT_RLS_TABLES],
  );
  check(
    'all contract tables ENABLE RLS, FORCE off; cad_designs carries tenant + 3 share policies',
    catalog.rows.length === TENANT_RLS_TABLES.length &&
      catalog.rows.every(
        (r) => r.rls && !r.forced && r.policies === (r.relname === 'cad_designs' ? '4' : '1'),
      ),
    `${catalog.rows.length} tables`,
  );

  await pool.query(`insert into "user" values ($1), ($2)`, [userA, userB]);
  await pool.query(
    `insert into workspaces (id, owner_id, name, slug) values
       ($1, $2, 'A', 'a'), ($3, $4, 'Shared', 'shared'), ($5, $4, 'B', 'b')`,
    [wsA, userA, wsShared, userB, wsB],
  );
  await pool.query(
    `insert into workspace_members values
       ($1, $2, 'owner'), ($3, $4, 'owner'), ($3, $2, 'member'), ($5, $4, 'owner')`,
    [wsA, userA, wsShared, userB, wsB],
  );
  for (const table of ['diagrams', 'nodes', 'layouts']) {
    const owner = table === 'nodes' ? 'owner_id' : 'user_id';
    await pool.query(
      `insert into ${table} (${owner}, workspace_id) values ($1, $2), ($3, $4), ($3, $5)`,
      [userA, wsA, userB, wsShared, wsB],
    );
  }
  await pool.query(`create role ${role} nologin nosuperuser nobypassrls`);
  await pool.query(
    `grant select, insert, update, delete on ${[...TENANT_RLS_TABLES, ...AUDIT_OUTBOX_RLS_TABLES].join(', ')} to ${role}`,
  );
  await pool.query(`grant usage on schema app, auth, system to ${role}`);
  await pool.query(`grant usage, select on all sequences in schema app, auth, system to ${role}`);

  async function asPrincipal<T>(
    principal: string | null,
    workspace: string | null,
    run: (client: PoolClient) => Promise<T>,
    systemActor = false,
    shareTokenHash: string | null = null,
  ): Promise<T> {
    const client = await db.connect();
    try {
      await client.query('begin');
      await client.query(`set local role ${role}`);
      if (principal) await client.query("select set_config('app.user_id', $1, true)", [principal]);
      if (workspace)
        await client.query("select set_config('app.workspace_id', $1, true)", [workspace]);
      if (systemActor) await client.query("select set_config('app.system_actor', 'on', true)");
      if (shareTokenHash)
        await client.query("select set_config('app.share_token_hash', $1, true)", [shareTokenHash]);
      const result = await run(client);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  const aRows = await asPrincipal(userA, null, async (client) => {
    const counts: number[] = [];
    for (const table of ['diagrams', 'nodes', 'layouts']) {
      const rows = await client.query(`select workspace_id from ${table} order by workspace_id`);
      counts.push(rows.rowCount ?? 0);
      check(
        `A sees own + shared rows in ${table}, never B-only`,
        rows.rows.every((r) => r.workspace_id === wsA || r.workspace_id === wsShared) &&
          rows.rowCount === 2,
      );
    }
    return counts;
  });
  check(
    'A row counts across sampled contract tables',
    aRows.every((n) => n === 2),
  );

  const unset = await asPrincipal(null, null, async (client) => {
    const rows = await client.query('select id from diagrams');
    return rows.rowCount;
  });
  check('unset principal sees zero tenant rows (fail closed)', unset === 0);

  const pinned = await asPrincipal(userA, wsShared, async (client) => {
    const rows = await client.query('select workspace_id from diagrams');
    return rows.rows.map((r) => r.workspace_id);
  });
  check(
    'app.workspace_id pins A to the shared workspace only',
    pinned.length === 1 && pinned[0] === wsShared,
  );

  let insertRefused = false;
  try {
    await asPrincipal(userA, null, async (client) => {
      await client.query('insert into diagrams (user_id, workspace_id) values ($1, $2)', [
        userA,
        wsB,
      ]);
    });
  } catch (error) {
    insertRefused = error instanceof Error && error.message.includes('row-level security');
  }
  check('cross-tenant insert refused by WITH CHECK', insertRefused);

  const crossWrite = await asPrincipal(userA, null, async (client) => {
    const updated = await client.query('update diagrams set user_id = $1 where workspace_id = $2', [
      userA,
      wsB,
    ]);
    const deleted = await client.query('delete from diagrams where workspace_id = $1', [wsB]);
    return [updated.rowCount, deleted.rowCount];
  });
  check(
    'cross-tenant update/delete touch zero rows',
    crossWrite.every((n) => n === 0),
  );

  const ownInsert = await asPrincipal(userA, wsA, async (client) => {
    const rows = await client.query(
      'insert into diagrams (user_id, workspace_id) values ($1, $2) returning workspace_id',
      [userA, wsA],
    );
    return rows.rows[0]?.workspace_id;
  });
  check('member insert into own workspace succeeds', ownInsert === wsA);

  // --- audit/outbox member-or-system policies (migration 0040) ---
  const auditCatalog = await pool.query<{
    relname: string;
    rls: boolean;
    forced: boolean;
    policies: string;
  }>(
    `select c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
            (select count(*) from pg_policy p where p.polrelid = c.oid)::text as policies
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'system' and c.relname = any($1)`,
    [AUDIT_OUTBOX_RLS_TABLES],
  );
  check(
    'audit/outbox/deliveries ENABLE RLS with one policy, FORCE off (expand)',
    auditCatalog.rows.length === 3 &&
      auditCatalog.rows.every((r) => r.rls && !r.forced && r.policies === '1'),
    `${auditCatalog.rows.length} tables`,
  );
  await pool.query(
    `insert into audit_events (user_id, workspace_id, actor_type, action) values
       ($1, $2, 'user', 'a.ws'), ($3, $4, 'user', 'b.ws'),
       ($1, null, 'user', 'a.self'), (null, null, 'system', 'sys.boot')`,
    [userA, wsA, userB, wsB],
  );
  const seeded = await pool.query<{ id: string; topic: string }>(
    `insert into outbox_events (user_id, workspace_id, topic) values
       ($1, $2, 'a.ws'), ($3, $4, 'b.ws'), (null, null, 'sys.ping')
     returning id::text as id, topic`,
    [userA, wsA, userB, wsB],
  );
  const eventA = seeded.rows.find((r) => r.topic === 'a.ws')?.id;
  const eventB = seeded.rows.find((r) => r.topic === 'b.ws')?.id;
  const eventSys = seeded.rows.find((r) => r.topic === 'sys.ping')?.id;
  await pool.query('insert into outbox_deliveries values ($1, $2), ($3, $2)', [
    eventA,
    'smoke-consumer',
    eventB,
  ]);

  const aAudit = await asPrincipal(userA, null, async (client) => {
    const rows = await client.query('select action from audit_events order by action');
    return rows.rows.map((r) => r.action);
  });
  check(
    'A sees own workspace + self audit rows, never B or system rows',
    JSON.stringify(aAudit) === JSON.stringify(['a.self', 'a.ws']),
    aAudit.join(','),
  );
  const unsetAudit = await asPrincipal(null, null, async (client) => {
    const audit = await client.query('select id from audit_events');
    const outbox = await client.query('select id from outbox_events');
    return [audit.rowCount, outbox.rowCount];
  });
  check(
    'unset principal sees zero audit/outbox rows (fail closed)',
    unsetAudit.every((n) => n === 0),
  );
  const systemView = await asPrincipal(
    null,
    null,
    async (client) => {
      const audit = await client.query('select action from audit_events');
      const claimed = await client.query(
        "update outbox_events set status = 'claimed', claimed_by = 'smoke' where id = $1 returning id",
        [eventSys],
      );
      const ledger = await client.query('select event_id from outbox_deliveries');
      return [audit.rowCount, claimed.rowCount, ledger.rowCount];
    },
    true,
  );
  check(
    'system path sees all audit rows, claims system event, reads ledger',
    JSON.stringify(systemView) === JSON.stringify([4, 1, 2]),
    systemView.join(','),
  );
  let systemInsertRefused = false;
  try {
    await asPrincipal(userA, null, async (client) => {
      await client.query(
        "insert into audit_events (user_id, workspace_id, actor_type, action) values (null, null, 'system', 'forged')",
      );
    });
  } catch (error) {
    systemInsertRefused = error instanceof Error && error.message.includes('row-level security');
  }
  check('user principal cannot forge a system audit row', systemInsertRefused);
  const selfInsert = await asPrincipal(userA, wsA, async (client) => {
    const rows = await client.query(
      "insert into audit_events (user_id, workspace_id, actor_type, action) values ($1, $2, 'user', 'a.more') returning action",
      [userA, wsA],
    );
    const ledger = await client.query('select event_id::text as event_id from outbox_deliveries');
    return [rows.rows[0]?.action, ledger.rows.map((r) => r.event_id)];
  });
  check(
    'member audit insert succeeds; ledger shows only own event delivery',
    selfInsert[0] === 'a.more' && JSON.stringify(selfInsert[1]) === JSON.stringify([eventA]),
    JSON.stringify(selfInsert),
  );
  const crossClaim = await asPrincipal(userA, null, async (client) => {
    const claimed = await client.query(
      "update outbox_events set status = 'claimed', claimed_by = 'a' where id = $1",
      [eventB],
    );
    return claimed.rowCount;
  });
  check('user principal cannot claim another tenant outbox row', crossClaim === 0);

  // --- share path: CAD collaboration guest/member (migration 0041) ---
  const userComment = `tenant-rls-comment-${suffix}`;
  const userView = `tenant-rls-view-${suffix}`;
  const userOut = `tenant-rls-out-${suffix}`;
  const liveHash = 'a'.repeat(64);
  const revokedHash = 'b'.repeat(64);
  const expiredHash = 'c'.repeat(64);
  await pool.query(`insert into "user" (id, email) values ($1, $2), ($3, $4), ($5, $6)`, [
    userComment,
    `${userComment}@example.com`,
    userView,
    `${userView}@example.com`,
    userOut,
    `${userOut}@example.com`,
  ]);
  const design = await pool.query<{ id: number }>(
    `insert into cad_designs (user_id, workspace_id, name, document)
     values ($1, $2, 'Shared design', '{"features":[]}') returning id`,
    [userB, wsB],
  );
  const designId = design.rows[0]?.id ?? 0;
  if (!designId) throw new Error('share design seed failed');
  const collabDoc = {
    designId,
    ownerId: userB,
    shares: [
      { email: 'a@example.com', userId: userA, role: 'edit' },
      { email: `${userComment}@example.com`, userId: null, role: 'comment' },
      { email: `${userView}@example.com`, userId: null, role: 'view' },
    ],
    links: [
      { id: 'l1', tokenHash: liveHash, role: 'view', revokedAt: null, expiresAt: null },
      {
        id: 'l2',
        tokenHash: revokedHash,
        role: 'view',
        revokedAt: '2026-01-01T00:00:00Z',
        expiresAt: null,
      },
      {
        id: 'l3',
        tokenHash: expiredHash,
        role: 'view',
        revokedAt: null,
        expiresAt: '2020-01-01T00:00:00Z',
      },
    ],
    comments: [],
    activity: [],
    lock: null,
  };
  await pool.query(
    `insert into cad_designs (user_id, workspace_id, name, document) values ($1, $2, $3, $4)`,
    [userB, wsB, `__collab__:${designId}`, JSON.stringify(collabDoc)],
  );
  const cadNames = async (client: PoolClient) => {
    const rows = await client.query<{ name: string }>(
      'select name from cad_designs where workspace_id = $1 order by name collate "C"',
      [wsB],
    );
    return rows.rows.map((r) => r.name);
  };
  const editView = await asPrincipal(userA, null, async (client) => {
    const names = await cadNames(client);
    const updated = await client.query(
      "update cad_designs set name = 'Shared design v2' where id = $1",
      [designId],
    );
    const version = await client.query(
      `insert into cad_designs (user_id, workspace_id, name, document)
       values ($1, $2, $3, '{}') returning id`,
      [userB, wsB, `__version__:${designId}:1`],
    );
    const deleted = await client.query('delete from cad_designs where id = $1', [designId]);
    return [names, updated.rowCount, version.rowCount, deleted.rowCount];
  });
  check(
    'edit sharee (non-member) reads design+collab, saves, snapshots version, cannot delete',
    JSON.stringify(editView[0]) === JSON.stringify(['Shared design', `__collab__:${designId}`]) &&
      editView[1] === 1 &&
      editView[2] === 1 &&
      editView[3] === 0,
    JSON.stringify(editView),
  );
  let stealRefused = false;
  try {
    await asPrincipal(userA, null, async (client) => {
      await client.query('update cad_designs set user_id = $1 where id = $2', [userA, designId]);
    });
  } catch (error) {
    stealRefused = error instanceof Error && error.message.includes('row-level security');
  }
  check('edit sharee cannot transfer ownership to themselves', stealRefused);
  const commentView = await asPrincipal(userComment, null, async (client) => {
    const names = await cadNames(client);
    const collab = await client.query(
      'update cad_designs set document = document where name = $1',
      [`__collab__:${designId}`],
    );
    const designWrite = await client.query('update cad_designs set name = $1 where id = $2', [
      'hijack',
      designId,
    ]);
    return [names.length, collab.rowCount, designWrite.rowCount];
  });
  check(
    'comment sharee (email-matched) reads all rows incl. version, writes collab only',
    JSON.stringify(commentView) === JSON.stringify([3, 1, 0]),
    JSON.stringify(commentView),
  );
  const viewOnly = await asPrincipal(userView, null, async (client) => {
    const names = await cadNames(client);
    const collab = await client.query(
      'update cad_designs set document = document where name = $1',
      [`__collab__:${designId}`],
    );
    return [names.length, collab.rowCount];
  });
  check(
    'view sharee reads, writes nothing',
    JSON.stringify(viewOnly) === JSON.stringify([3, 0]),
    JSON.stringify(viewOnly),
  );
  const outsider = await asPrincipal(userOut, null, cadNames);
  check('unshared non-member sees zero CAD rows', outsider.length === 0);
  const pinnedShare = await asPrincipal(userA, wsA, cadNames);
  check('workspace pin binds the share path too', pinnedShare.length === 0);
  const guest = await asPrincipal(
    null,
    null,
    async (client) => {
      const names = await cadNames(client);
      const updated = await client.query('update cad_designs set name = $1 where id = $2', [
        'guest hijack',
        designId,
      ]);
      return [names, updated.rowCount];
    },
    false,
    liveHash,
  );
  check(
    'guest live link reads design+collab (never version), writes nothing',
    JSON.stringify(guest[0]) === JSON.stringify(['Shared design v2', `__collab__:${designId}`]) &&
      guest[1] === 0,
    JSON.stringify(guest),
  );
  for (const [label, hash] of [
    ['revoked', revokedHash],
    ['expired', expiredHash],
    ['wrong', 'd'.repeat(64)],
  ] as const) {
    const rows = await asPrincipal(null, null, cadNames, false, hash);
    check(`guest ${label} link sees zero CAD rows`, rows.length === 0);
  }
  let guestInsertRefused = false;
  try {
    await asPrincipal(
      null,
      null,
      async (client) => {
        await client.query(
          `insert into cad_designs (user_id, workspace_id, name, document)
           values ($1, $2, $3, '{}')`,
          [userB, wsB, `__version__:${designId}:2`],
        );
      },
      false,
      liveHash,
    );
  } catch (error) {
    guestInsertRefused = error instanceof Error && error.message.includes('row-level security');
  }
  check('guest link cannot insert version rows', guestInsertRefused);

  const ownerRows = await pool.query('select id from diagrams where workspace_id = $1', [wsB]);
  check('owner connection bypasses in expand phase (no FORCE yet)', ownerRows.rowCount === 1);

  // --- GUC wiring: ambient context + pool stamping, non-owner login ---
  const appRole = `dockflow_tenant_rls_app_${process.pid}`;
  await pool.query(`create role ${appRole} login password 'smoke' nosuperuser nobypassrls`);
  await pool.query(
    `grant select, insert, update, delete on ${[...TENANT_RLS_TABLES, ...AUDIT_OUTBOX_RLS_TABLES].join(', ')} to ${appRole}`,
  );
  await pool.query(`grant usage on schema app, auth, system to ${appRole}`);
  await pool.query(
    `grant usage, select on all sequences in schema app, auth, system to ${appRole}`,
  );
  const appUrl = new URL(connectionString);
  appUrl.username = appRole;
  appUrl.password = 'smoke';
  // max 1: every statement reuses the same pooled connection, so a
  // leaked principal would be visible to the next statement.
  const appPool = applyRlsContextToPool(
    new Pool({
      connectionString: appUrl.toString(),
      max: 1,
      options: '-c search_path=app,auth,system,public,pg_temp',
    }),
  );
  try {
    const ownWrite = await runWithRlsContext({ userId: userA }, async () => {
      const inserted = await appPool.query(
        'insert into diagrams (user_id, workspace_id) values ($1, $2) returning workspace_id',
        [userA, wsA],
      );
      const seen = await appPool.query('select workspace_id from diagrams');
      return [inserted.rows[0]?.workspace_id, seen.rowCount];
    });
    check(
      'wired single-statement writer inserts own row and sees own + shared only',
      ownWrite[0] === wsA && ownWrite[1] === 4,
      ownWrite.join(','),
    );
    let wiredCrossRefused = false;
    try {
      await runWithRlsContext({ userId: userA }, () =>
        appPool.query('insert into diagrams (user_id, workspace_id) values ($1, $2)', [userA, wsB]),
      );
    } catch (error) {
      wiredCrossRefused = error instanceof Error && error.message.includes('row-level security');
    }
    check('wired cross-tenant insert refused by WITH CHECK', wiredCrossRefused);
    const txWrite = await runWithRlsContext({ userId: userB, workspaceId: wsB }, async () => {
      const client = await appPool.connect();
      try {
        await client.query('begin');
        const inserted = await client.query(
          'insert into nodes (owner_id, workspace_id) values ($1, $2) returning workspace_id',
          [userB, wsB],
        );
        const seen = await client.query('select workspace_id from nodes');
        await client.query('commit');
        return [inserted.rows[0]?.workspace_id, seen.rowCount];
      } catch (error) {
        await client.query('rollback').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    });
    check(
      'wired transaction writer inserts and reads pinned to its workspace',
      txWrite[0] === wsB && txWrite[1] === 2,
      txWrite.join(','),
    );
    const leaked = await appPool.query(
      "select current_setting('app.user_id', true) as principal, (select count(*)::int from diagrams) as rows",
    );
    check(
      'pooled connection leaks no principal; no-context statement sees zero rows',
      (leaked.rows[0]?.principal === '' || leaked.rows[0]?.principal === null) &&
        leaked.rows[0]?.rows === 0,
      JSON.stringify(leaked.rows[0]),
    );
    const systemWrite = await runWithRlsContext({ systemActor: true }, () =>
      appPool.query(
        "insert into audit_events (user_id, workspace_id, actor_type, action) values (null, null, 'system', 'sys.wired') returning action",
      ),
    );
    check(
      'wired system path writes system audit rows',
      systemWrite.rows[0]?.action === 'sys.wired',
    );
    const guestWired = await runWithRlsContext({ shareTokenHash: liveHash }, () =>
      appPool.query(
        'select name from cad_designs where workspace_id = $1 order by name collate "C"',
        [wsB],
      ),
    );
    check(
      'wired guest context reads exactly the shared design + collab rows',
      guestWired.rowCount === 2,
      `${guestWired.rowCount}`,
    );
  } finally {
    await appPool.end().catch(() => undefined);
  }
} finally {
  await pool?.end().catch(() => undefined);
  if (adminPool) {
    await adminPool
      .query(`drop database if exists ${scratchDb} with (force)`)
      .catch(() => undefined);
    await adminPool.end().catch(() => undefined);
  } else {
    await pg.stop().catch(() => undefined);
  }
  rmSync(dataDir, { recursive: true, force: true });
}

console.log(
  failures === 0 ? 'tenant-rls-smoke: all checks passed' : `tenant-rls-smoke: ${failures} FAILURES`,
);
process.exit(failures === 0 ? 0 : 1);
