/**
 * Migration-chain replay from scratch (PLAN row 20, issue #224): the
 * whole checked-in chain (`packages/server/src/db/migrations/`) must
 * apply cleanly, in journal order, to a brand-new PostgreSQL database
 * through the real packaged migrator
 * (`packages/server/src/db/migrate.ts`) — the same path a self-hosted
 * archive takes on first boot. The static duplicate scan
 * (`db-migration-safety.ts`) catches re-created objects; this suite
 * proves the chain actually executes end to end, records exactly the
 * journal hashes, and is a no-op on the second run.
 *
 * With DATABASE_URL (CI service / operator cluster) the suite runs in
 * its own throwaway database on that server, never the app schema;
 * without one it boots a throwaway embedded cluster in a temp dir.
 *
 * Run: bun run db:replay
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { Pool } from 'pg';
import { migrationHash, parseMigrationJournal } from '../../packages/server/src/db/migrate';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const root = path.resolve(import.meta.dir, '../..');
const migrationsDir = path.join(root, 'packages/server/src/db/migrations');
const entries = parseMigrationJournal(
  readFileSync(path.join(migrationsDir, 'meta/_journal.json'), 'utf8'),
);
const expectedHashes = entries.map((entry) =>
  migrationHash(readFileSync(path.join(migrationsDir, `${entry.tag}.sql`), 'utf8')),
);

const dataDir = mkdtempSync(path.join(tmpdir(), 'dockflow-replay-smoke-'));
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

const externalUrl = process.env.DATABASE_URL;
const scratchDb = `dockflow_replay_smoke_${process.pid}`;
let adminPool: Pool | undefined;
let embeddedStarted = false;
let pool: Pool | undefined;

function runMigrator(connectionString: string): { exitCode: number; output: string } {
  const proc = Bun.spawnSync(['bun', 'packages/server/src/db/migrate.ts'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: connectionString, MIGRATION_DATABASE_URL: '' },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  return {
    exitCode: proc.exitCode ?? 1,
    output: `${proc.stdout.toString()}${proc.stderr.toString()}`,
  };
}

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
    embeddedStarted = true;
    await pg.createDatabase('dockflow');
    connectionString = `postgresql://dockflow:dockflow@127.0.0.1:${port}/dockflow`;
  }

  const first = runMigrator(connectionString);
  check(
    `fresh replay applies the whole chain (${entries[0]?.tag}..${entries.at(-1)?.tag})`,
    first.exitCode === 0 && first.output.includes(`${entries.length} applied, 0 already present`),
    first.exitCode === 0 ? `${entries.length} migrations` : first.output.trim(),
  );

  pool = new Pool({ connectionString });
  // Dropping the scratch database force-terminates idle clients;
  // that teardown noise is not a suite failure.
  pool.on('error', () => undefined);
  adminPool?.on('error', () => undefined);

  const recorded = await pool.query<{ hash: string }>(
    'select hash from drizzle.__drizzle_migrations order by id',
  );
  check(
    'recorded hashes are exactly the journal chain, in order',
    JSON.stringify(recorded.rows.map((row) => row.hash)) === JSON.stringify(expectedHashes),
    `${recorded.rows.length}/${entries.length} recorded`,
  );

  const columns = await pool.query<{ column_name: string }>(
    'select column_name from information_schema.columns ' +
      "where table_schema = 'app' and table_name = 'workspaces' " +
      "and column_name in ('kind', 'storage_bytes') order by column_name",
  );
  check(
    'workspaces.kind + storage_bytes exist exactly once each',
    JSON.stringify(columns.rows.map((row) => row.column_name)) ===
      JSON.stringify(['kind', 'storage_bytes']),
  );

  const constraint = await pool.query<{ conname: string }>(
    "select conname from pg_constraint where conname = 'workspaces_kind'",
  );
  check('workspaces_kind CHECK constraint exists', constraint.rows.length === 1);

  const tables = await pool.query<{ count: string }>(
    'select count(*)::text as count from information_schema.tables ' +
      "where table_schema in ('app','auth','system') and table_type = 'BASE TABLE'",
  );
  check(
    'replayed schema carries the app tables',
    Number(tables.rows[0]?.count ?? 0) > 50,
    `${tables.rows[0]?.count} public tables`,
  );

  const second = runMigrator(connectionString);
  check(
    'second migrator run is a no-op',
    second.exitCode === 0 && second.output.includes(`0 applied, ${entries.length} already present`),
    second.exitCode === 0 ? undefined : second.output.trim(),
  );
} catch (error) {
  console.error('FAIL  db replay smoke crashed', error);
  failures += 1;
} finally {
  await pool?.end().catch(() => undefined);
  if (adminPool) {
    await adminPool
      .query(`drop database if exists ${scratchDb} with (force)`)
      .catch(() => undefined);
    await adminPool.end().catch(() => undefined);
  } else if (embeddedStarted) {
    await pg.stop().catch(() => undefined);
  }
  rmSync(dataDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`db-replay-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('db-replay-smoke: all checks passed');
