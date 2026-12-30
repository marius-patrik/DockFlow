import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { observabilityPostgresFlags } from '../../packages/server/src/db/observability-postgres-flags';

/**
 * Runs a real PostgreSQL cluster from node_modules — no Docker required.
 * Data persists in ./.postgres-data (gitignored). Stop with Ctrl+C.
 * Alternative: `docker compose up -d` (see docker-compose.yml).
 */
const databaseDir = path.resolve(process.cwd(), '.postgres-data');
const port = Number(process.env.PGPORT ?? 5432);

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'dockflow',
  password: 'dockflow',
  port,
  persistent: true,
  // §21 observability preload, same flags as docker-compose.yml:
  // pg_stat_statements + sampled auto_explain + slow-query log on
  // the DATABASE_SLOW_QUERY_LOG_MS threshold (default 1000ms).
  postgresFlags: observabilityPostgresFlags(
    Number.isNaN(Number.parseInt(process.env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10))
      ? 1000
      : Number.parseInt(process.env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10),
  ),
  autoRehydrateSymlinks: true,
  // PostgreSQL refuses to run as root; in root containers (like Muse's VM)
  // let embedded-postgres create and drop to a dedicated postgres user.
  createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
});

// When running as root (e.g. in a container), PostgreSQL must drop to a
// dedicated postgres user. embedded-postgres creates it during initialise(),
// but not when starting an existing cluster, so ensure it exists here too.
if (typeof process.getuid === 'function' && process.getuid() === 0) {
  try {
    execFileSync('id', ['-u', 'postgres'], { stdio: 'ignore' });
  } catch {
    try {
      execFileSync('useradd', ['--create-home', '--shell', '/bin/bash', 'postgres']);
    } catch {
      // initialise() below will surface a clearer error if this failed.
    }
  }
}

if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) {
  console.log('Initialising PostgreSQL cluster in .postgres-data …');
  await pg.initialise();
}

await pg.start();

try {
  await pg.createDatabase('dockflow');
  console.log('Created database "dockflow"');
} catch {
  console.log('Database "dockflow" already exists');
}

console.log(`PostgreSQL ready on 127.0.0.1:${port}`);
console.log('DATABASE_URL=postgres://dockflow:dockflow@127.0.0.1:5432/dockflow');

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('Stopping PostgreSQL …');
  await pg.stop();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
