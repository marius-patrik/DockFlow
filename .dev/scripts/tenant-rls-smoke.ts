/**
 * Cross-tenant tenant-table RLS suite (PLAN rows 9/47, issue #322).
 *
 * Runs the real policy DDL (`db/tenant-rls-sql.ts`, migration 0029)
 * and the real membership helper (`db/rls-helpers.ts`) against a
 * throwaway embedded PostgreSQL cluster. The 24 contract tables are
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
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool, type PoolClient } from 'pg';
import { RLS_HELPERS_SQL } from '../../packages/server/src/db/rls-helpers';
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
  pool = new Pool({ connectionString });
  const db = pool;

  await pool.query(`
    create table "user" (id text primary key);
    create table workspaces (
      id uuid primary key, owner_id text not null, name text not null,
      slug text not null, kind text not null default 'shared',
      storage_bytes bigint not null default 0, deleted_at timestamptz);
    create table workspace_members (
      workspace_id uuid not null, user_id text not null, role text not null,
      primary key (workspace_id, user_id));
    ${WORKSPACE_CONTRACT_TABLES.map(
      ({ table, ownerColumn }) =>
        `create table ${table} (id serial primary key, ${ownerColumn} text not null, workspace_id uuid not null);`,
    ).join('\n')}
  `);
  await pool.query(RLS_HELPERS_SQL);
  await pool.query(TENANT_RLS_SQL);
  // Replay-safe: the same DDL converges a second time (db:push path).
  await pool.query(TENANT_RLS_SQL);

  const catalog = await pool.query<{
    relname: string;
    rls: boolean;
    forced: boolean;
    policies: string;
  }>(
    `select c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as forced,
            (select count(*) from pg_policy p where p.polrelid = c.oid)::text as policies
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = any($1)`,
    [TENANT_RLS_TABLES],
  );
  check(
    'all 24 contract tables ENABLE RLS with one policy, FORCE off (expand)',
    catalog.rows.length === 24 &&
      catalog.rows.every((r) => r.rls && !r.forced && r.policies === '1'),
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
    `grant select, insert, update, delete on ${TENANT_RLS_TABLES.join(', ')} to ${role}`,
  );
  await pool.query(`grant usage, select on all sequences in schema public to ${role}`);

  async function asPrincipal<T>(
    principal: string | null,
    workspace: string | null,
    run: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await db.connect();
    try {
      await client.query('begin');
      await client.query(`set local role ${role}`);
      if (principal) await client.query("select set_config('app.user_id', $1, true)", [principal]);
      if (workspace)
        await client.query("select set_config('app.workspace_id', $1, true)", [workspace]);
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

  const ownerRows = await pool.query('select id from diagrams where workspace_id = $1', [wsB]);
  check('owner connection bypasses in expand phase (no FORCE yet)', ownerRows.rowCount === 1);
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
