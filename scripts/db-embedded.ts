import { existsSync } from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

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
  autoRehydrateSymlinks: true,
  // PostgreSQL refuses to run as root; in root containers (like Muse's VM)
  // let embedded-postgres create and drop to a dedicated postgres user.
  createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
});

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
