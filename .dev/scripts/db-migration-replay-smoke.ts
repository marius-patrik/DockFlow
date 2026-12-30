/**
 * Migration replay suite (database.md §20/§5, PLAN row 15): the
 * checked-in migration chain replays clean from empty PostgreSQL,
 * and the latest migration applies on top of the previous release
 * (all-but-last chain) — each in its own scratch database
 * (schema-per-worker isolation), dropped afterwards. Needs a
 * DATABASE_URL whose role may CREATE DATABASE (CI service user and
 * the embedded cluster both qualify).
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import {
  applyMigration,
  migrationHash,
  parseMigrationJournal,
} from '../../packages/server/src/db/migrate';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const baseUrl = process.env.DATABASE_URL;
if (!baseUrl) {
  console.error('FAIL  DATABASE_URL is required for the migration replay suite');
  process.exit(1);
}

const migrationsDir = path.join(
  import.meta.dir,
  '..',
  '..',
  'packages',
  'server',
  'src',
  'db',
  'migrations',
);
const entries = parseMigrationJournal(
  readFileSync(path.join(migrationsDir, 'meta', '_journal.json'), 'utf8'),
);
const tags = entries.map((entry) => entry.tag);
const files = readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .map((file) => file.replace(/\.sql$/, ''))
  .sort();
check(
  'journal covers every migration file',
  JSON.stringify([...tags].sort()) === JSON.stringify(files),
);

function scratchUrl(name: string): string {
  const url = new URL(baseUrl as string);
  url.pathname = `/${name}`;
  return url.toString();
}

async function applyMigrations(client: Client, subset: string[]): Promise<void> {
  // Through the real migrator path: transactional migrations commit
  // whole, non-transactional concurrent-index migrations (0070)
  // run outside a transaction — a whole-file query would wrap them
  // in an implicit transaction and Postgres would refuse.
  await client.query('create schema if not exists drizzle');
  await client.query(
    'create table if not exists drizzle.__drizzle_migrations ' +
      '(id serial primary key, hash text not null, created_at bigint)',
  );
  for (const tag of subset) {
    const entry = entries.find((candidate) => candidate.tag === tag);
    if (!entry) throw new Error(`unknown migration tag ${tag}`);
    const sql = readFileSync(path.join(migrationsDir, `${tag}.sql`), 'utf8');
    await applyMigration(client, { ...entry, hash: migrationHash(sql), sql });
  }
}

async function replay(name: string, subset: string[]): Promise<Client> {
  const admin = new Client({ connectionString: baseUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.query(`create database "${name}"`);
  await admin.end();
  const client = new Client({ connectionString: scratchUrl(name) });
  await client.connect();
  await applyMigrations(client, subset);
  return client;
}

async function dropScratch(name: string, client?: Client): Promise<void> {
  await client?.end().catch(() => undefined);
  const admin = new Client({ connectionString: baseUrl });
  await admin.connect();
  await admin.query(`drop database if exists "${name}" with (force)`);
  await admin.end();
}

const suffix = `${process.pid}_${Date.now().toString(36)}`;
const emptyName = `dockflow_replay_empty_${suffix}`;
const previousName = `dockflow_replay_prev_${suffix}`;

let emptyClient: Client | undefined;
try {
  emptyClient = await replay(emptyName, tags);
  const tables = await emptyClient.query(
    `select count(*)::int as n from information_schema.tables where table_schema in ('app','auth','system')`,
  );
  check(
    `migration chain replays from empty (${tags.length} migrations)`,
    Number(tables.rows[0]?.n ?? 0) >= 60,
    `${tables.rows[0]?.n} public tables`,
  );
  const sourceCheck = await emptyClient.query(
    `select 1 from pg_constraint where conname = 'music_tracks_source'`,
  );
  check('replayed schema carries the music_tracks_source CHECK', sourceCheck.rowCount === 1);
} catch (error) {
  check(
    'migration chain replays from empty',
    false,
    error instanceof Error ? error.message : String(error),
  );
} finally {
  await dropScratch(emptyName, emptyClient);
}

let previousClient: Client | undefined;
try {
  previousClient = await replay(previousName, tags.slice(0, -1));
  const last = tags[tags.length - 1];
  if (!last) throw new Error('no migrations in journal');
  await applyMigrations(previousClient, [last]);
  check(`latest migration (${last}) applies over the previous release`, true);
} catch (error) {
  check(
    'latest migration applies over the previous release',
    false,
    error instanceof Error ? error.message : String(error),
  );
} finally {
  await dropScratch(previousName, previousClient);
}

if (failures > 0) {
  console.error(`db-migration-replay-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('db-migration-replay-smoke: all checks passed');
