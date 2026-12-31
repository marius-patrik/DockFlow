/**
 * Cross-tenant workspace_id backfill + stamp suite (DB slice 5,
 * issue #322).
 *
 * Runs the real convergence SQL (`workspace-backfill-sql.ts`), the
 * real stamp trigger (`workspace-stamp-sql.ts`) and the real operator
 * job (`workspace-backfill-job.ts`) against a throwaway embedded
 * PostgreSQL cluster — no production data, nothing outside a temp
 * directory. The 27 registry tables are created in their minimal
 * shape (id + owner + workspace_id) generated from
 * `WORKSPACE_BACKFILL_TABLES`, so a new registry table is covered the
 * day it is added; full-schema shape is proven by db:push/migrations
 * and the stamp-contract unit gate.
 *
 * Proven here, with two tenants seeded side by side:
 * - pre-backfill null rows fill from their own owner's personal
 *   workspace, never the other tenant's (cross-tenant);
 * - explicit (shared) workspace values are preserved;
 * - system audit/outbox rows (null owner) stay null and exempt;
 * - the job reports NOT NULL readiness and is idempotent;
 * - new writes with a null workspace_id stamp at insert, an owner
 *   with no personal workspace yet gets one created by the trigger,
 *   and nulling workspace_id on update re-stamps.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool } from 'pg';
import { runWorkspaceBackfill } from '../../packages/server/src/db/workspace-backfill-job';
import {
  WORKSPACE_BACKFILL_SQL,
  WORKSPACE_BACKFILL_TABLES,
  WORKSPACE_CONTRACT_TABLES,
  WORKSPACE_PARENT_BACKFILL_TABLES,
} from '../../packages/server/src/db/workspace-backfill-sql';
import { WORKSPACE_STAMP_SQL } from '../../packages/server/src/db/workspace-stamp-sql';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const userA = `backfill-a-${suffix}`;
const userB = `backfill-b-${suffix}`;
const userC = `backfill-c-${suffix}`; // created after backfill; stamp must provision
const sharedWs = '00000000-0000-7000-8000-0000000000aa';

const dataDir = mkdtempSync(path.join(tmpdir(), 'dockflow-backfill-smoke-'));
const port = 20000 + (process.pid % 20000);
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
const scratchDb = `dockflow_backfill_smoke_${process.pid}`;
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
    connectionString = `postgresql://dockflow:dockflow@127.0.0.1:${port}/dockflow`;
  }
  pool = new Pool({ connectionString, options: '-c search_path=app,auth,system,public,pg_temp' });
  // Dropping the scratch database force-terminates idle clients;
  // that teardown noise is not a suite failure.
  pool.on('error', () => undefined);
  adminPool?.on('error', () => undefined);
  const query = async (text: string, params?: unknown[]) => {
    const result = await pool!.query(text, params as never[]);
    return { rows: result.rows as Array<Record<string, unknown>>, rowCount: result.rowCount };
  };
  const one = async (text: string, params?: unknown[]) => (await query(text, params)).rows[0] ?? {};

  // Minimal real shape: auth user, workspaces/members, registry tables,
  // and the storage-reconcile inputs the backfill SQL sums over.
  await query(
    'create schema if not exists app; create schema if not exists auth; create schema if not exists system;',
  );
  await query(`create table auth."user" (id text primary key)`);
  await query(
    `create table workspaces (
       id uuid primary key, owner_id text not null references auth."user"(id),
       name text not null, slug text not null, kind text not null default 'shared',
       storage_bytes bigint not null default 0, deleted_at timestamptz)`,
  );
  await query(
    `create unique index workspaces_personal_owner_idx on workspaces (owner_id)
       where kind = 'personal' and deleted_at is null`,
  );
  await query(
    `create table workspace_members (
       workspace_id uuid not null references workspaces(id), user_id text not null,
       role text not null default 'member', primary key (workspace_id, user_id))`,
  );
  for (const { table, ownerColumn } of WORKSPACE_BACKFILL_TABLES) {
    await query(
      `create table ${table} (
         id bigint generated always as identity primary key,
         ${ownerColumn} text ${table === 'audit_events' || table === 'outbox_events' ? '' : 'not null'},
         workspace_id uuid references workspaces(id))`,
    );
  }
  for (const { table, parentColumn, fallbackOwnerColumn } of WORKSPACE_PARENT_BACKFILL_TABLES) {
    await query(
      `create table ${table} (
         id bigint generated always as identity primary key,
         ${parentColumn} bigint,
         ${fallbackOwnerColumn ? `${fallbackOwnerColumn} text,` : ''}
         workspace_id uuid references workspaces(id))`,
    );
  }
  await query(`create table blobs (sha256 text primary key, size_bytes bigint not null)`);
  for (const table of ['file_versions', 'media_derivatives', 'doc_versions']) {
    await query(
      `create table ${table} (id bigint generated always as identity primary key,
         workspace_id uuid not null, blob_sha text not null references blobs(sha256)
         ${table === 'media_derivatives' ? ', metadata jsonb' : ''})`,
    );
  }

  // Seed: two tenants, each with a pre-existing shared workspace (A)
  // and null-workspace rows on every registry table; one explicit
  // shared-workspace row; system audit/outbox rows with no owner.
  await query(`insert into "user" (id) values ($1), ($2)`, [userA, userB]);
  await query(
    `insert into workspaces (id, owner_id, name, slug, kind) values ($1, $2, 'Shared', 'shared', 'shared')`,
    [sharedWs, userA],
  );
  for (const { table, ownerColumn } of WORKSPACE_BACKFILL_TABLES) {
    await query(`insert into ${table} (${ownerColumn}) values ($1), ($2)`, [userA, userB]);
  }
  for (const {
    table,
    parentColumn,
    parentTable,
    fallbackOwnerColumn,
  } of WORKSPACE_PARENT_BACKFILL_TABLES) {
    if (fallbackOwnerColumn) {
      await query(`insert into ${table} (${fallbackOwnerColumn}) values ($1), ($2)`, [
        userA,
        userB,
      ]);
    } else {
      await query(
        `insert into ${table} (${parentColumn}) select id from ${parentTable} order by id limit 2`,
      );
    }
  }
  await query(`insert into diagrams (user_id, workspace_id) values ($1, $2)`, [userA, sharedWs]);
  await query(`insert into audit_events (user_id) values (null)`);
  await query(`insert into outbox_events (user_id) values (null)`);

  const checkOnly = await runWorkspaceBackfill(query, { checkOnly: true });
  check('check-only reports not ready before backfill', checkOnly.ready === false);
  check(
    'check-only counts every seeded null',
    checkOnly.tables.every(({ nullsAfter }) => nullsAfter >= 2),
  );

  await query(WORKSPACE_BACKFILL_SQL);

  const personalA = (
    await one(`select id from workspaces where owner_id = $1 and kind = 'personal'`, [userA])
  ).id as string;
  const personalB = (
    await one(`select id from workspaces where owner_id = $1 and kind = 'personal'`, [userB])
  ).id as string;
  check(
    'each tenant got a distinct personal workspace',
    !!personalA && !!personalB && personalA !== personalB,
  );
  const memberships = await one(
    `select count(*)::int as n from workspace_members where role = 'owner'`,
  );
  check('personal workspaces carry owner membership', memberships.n === 2, `n=${memberships.n}`);

  let crossTenant = 0;
  let unfilled = 0;
  for (const { table, ownerColumn } of WORKSPACE_CONTRACT_TABLES) {
    const row = await one(
      `select
         count(*) filter (where workspace_id is null)::int as nulls,
         count(*) filter (where ${ownerColumn} = $1 and workspace_id = $3)::int as a_in_b,
         count(*) filter (where ${ownerColumn} = $2 and workspace_id = $4)::int as b_in_a
       from ${table}`,
      [userA, userB, personalB, personalA],
    );
    unfilled += Number(row.nulls);
    crossTenant += Number(row.a_in_b) + Number(row.b_in_a);
  }
  check('contract tables fully backfilled', unfilled === 0, `nulls=${unfilled}`);
  check('no row landed in the other tenant workspace', crossTenant === 0, `cross=${crossTenant}`);
  const explicit = await one(`select count(*)::int as n from diagrams where workspace_id = $1`, [
    sharedWs,
  ]);
  check('explicit shared workspace preserved', explicit.n === 1);
  const systemRows = await one(
    `select (select count(*) from audit_events where user_id is null and workspace_id is null)
          + (select count(*) from outbox_events where user_id is null and workspace_id is null) as n`,
  );
  check('system audit/outbox rows stay null', Number(systemRows.n) === 2);

  const ready = await runWorkspaceBackfill(query, { batchSize: 2 });
  check('job reports NOT NULL ready after backfill', ready.ready === true);
  check(
    'job is idempotent (zero updates on rerun)',
    ready.tables.every(({ updated }) => updated === 0),
  );
  const audit = ready.tables.find(({ table }) => table === 'audit_events');
  check(
    'system rows counted exempt, not blocking',
    audit?.exemptNulls === 1 && audit?.contract === false,
  );

  // Stamp trigger: new writes fill at insert, including for an owner
  // whose personal workspace does not exist yet.
  await query(WORKSPACE_STAMP_SQL);
  await query(`insert into "user" (id) values ($1)`, [userC]);
  const stamped = await one(`insert into diagrams (user_id) values ($1) returning workspace_id`, [
    userC,
  ]);
  const personalC = (
    await one(`select id from workspaces where owner_id = $1 and kind = 'personal'`, [userC])
  ).id as string;
  check(
    'stamp creates personal workspace and fills insert',
    !!personalC && stamped.workspace_id === personalC,
  );
  const restamped = await one(
    `update diagrams set workspace_id = null where user_id = $1 returning workspace_id`,
    [userC],
  );
  check('nulling workspace_id on update re-stamps', restamped.workspace_id === personalC);
  const explicitStamp = await one(
    `insert into diagrams (user_id, workspace_id) values ($1, $2) returning workspace_id`,
    [userB, sharedWs],
  );
  check('stamp preserves explicit workspace', explicitStamp.workspace_id === sharedWs);
  const systemStamp = await one(
    `insert into audit_events (user_id) values (null) returning workspace_id`,
  );
  check('stamp leaves system rows null', systemStamp.workspace_id === null);
} catch (error) {
  console.error('FAIL  workspace backfill smoke crashed', error);
  failures += 1;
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

if (failures > 0) {
  console.error(`workspace-backfill-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('workspace-backfill-smoke: all checks passed');
