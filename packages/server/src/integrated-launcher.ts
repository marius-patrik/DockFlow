// biome-ignore-all lint/style/useNamingConvention: environment variable names
/**
 * Integrated desktop launcher (issue #1900): the native shell spawns
 * this with the bundled Bun binary; it starts the embedded Postgres
 * in the app data dir, applies migrations, then runs the bundled
 * server on loopback. The client pairs with it locally and
 * automatically — no server entry, no web UI. Secrets are generated
 * once into the data dir (0600) and never leave the machine.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const bundleDir = import.meta.dirname;
const dataDir = process.env.DOCKFLOW_DATA_DIR ?? path.join(bundleDir, '.data');
mkdirSync(dataDir, { recursive: true });

function persistedSecret(name: string): string {
  const file = path.join(dataDir, name);
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const value = randomBytes(32).toString('hex');
  writeFileSync(file, value, { mode: 0o600 });
  return value;
}

const pgPort = Number(process.env.DOCKFLOW_PG_PORT ?? 55432);
const apiPort = Number(process.env.PORT ?? 3001);
const pgPassword = persistedSecret('pg-password');
const databaseDir = path.join(dataDir, 'postgres');

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'dockflow',
  password: pgPassword,
  port: pgPort,
  persistent: true,
  autoRehydrateSymlinks: true,
});
if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase('dockflow');
} catch {
  // Already exists on every launch after the first.
}

const databaseUrl = `postgres://dockflow:${pgPassword}@127.0.0.1:${pgPort}/dockflow`;
const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  MIGRATION_DATABASE_URL: databaseUrl,
  BETTER_AUTH_SECRET: persistedSecret('auth-secret'),
  HOST: '127.0.0.1',
  PORT: String(apiPort),
  NODE_ENV: 'production',
};

const bun = process.execPath;
const migrate = spawn(bun, [path.join(bundleDir, 'db/migrate.ts')], {
  cwd: bundleDir,
  env,
  stdio: 'inherit',
});
const migrateCode = await new Promise<number | null>((resolve) =>
  migrate.on('exit', (code) => resolve(code)),
);
if (migrateCode !== 0) {
  console.error(`integrated: migrations failed (${migrateCode})`);
  await pg.stop();
  process.exit(migrateCode ?? 1);
}

const server: ChildProcess = spawn(bun, [path.join(bundleDir, 'server.js')], {
  cwd: bundleDir,
  env,
  stdio: 'inherit',
});
console.log(`integrated: server on http://127.0.0.1:${apiPort}`);

let stopping = false;
async function shutdown(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  server.kill('SIGTERM');
  try {
    await pg.stop();
  } catch (error) {
    // Shutdown proceeds either way, but a Postgres that failed to stop
    // can hold the data dir/port against the next launch — surface it
    // in the launcher log instead of swallowing it. (No lib import:
    // this file ships raw beside server.js, outside the bundle.)
    console.error('integrated: stopping embedded Postgres failed', error);
  }
  process.exit(code);
}
process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));
server.on('exit', (code) => void shutdown(code ?? 1));
