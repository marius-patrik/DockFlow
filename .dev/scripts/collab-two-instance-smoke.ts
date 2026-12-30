/**
 * Multi-instance document routing verification (database.md §22)
 * against two real server processes sharing one PostgreSQL:
 * - both instances resolve the same sticky owner per document
 *   (weighted rendezvous hashing, no coordination);
 * - the session cookie issued by one instance authenticates on
 *   the other (shared auth cookie domain: same host, any port);
 * - the non-owner refuses the collaboration websocket upgrade
 *   with 409 naming the owner, so presence/ops never split;
 * - the owner accepts the websocket and sends the presence
 *   welcome frame.
 *
 * Run: bun .dev/scripts/collab-two-instance-smoke.ts
 * (embedded throwaway PostgreSQL, or a scratch database on
 * DATABASE_URL when set — CI service; migrations replayed for real)
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const root = path.resolve(import.meta.dir, '../..');
const dataDir = mkdtempSync(path.join(tmpdir(), 'dockflow-collab-two-instance-'));
const pgPort = 20000 + ((process.pid * 11) % 20000);
const portA = pgPort + 1;
const portB = pgPort + 2;
const originA = `http://127.0.0.1:${portA}`;
const originB = `http://127.0.0.1:${portB}`;
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'dockflow',
  password: 'dockflow',
  port: pgPort,
  persistent: false,
  autoRehydrateSymlinks: true,
  createPostgresUser: typeof process.getuid === 'function' && process.getuid() === 0,
});
const children: ChildProcess[] = [];

async function waitForHealth(origin: string, timeoutMs = 90_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/health`);
      if (response.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

const externalUrl = process.env.DATABASE_URL;
const scratchDb = `dockflow_collab_two_instance_${process.pid}`;
let databaseUrl = '';
try {
  if (externalUrl) {
    const { Pool } = await import('pg');
    const admin = new Pool({ connectionString: externalUrl });
    await admin.query(`create database ${scratchDb}`);
    await admin.end();
    const url = new URL(externalUrl);
    url.pathname = `/${scratchDb}`;
    databaseUrl = url.toString();
  } else {
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('dockflow');
    databaseUrl = `postgresql://dockflow:dockflow@127.0.0.1:${pgPort}/dockflow`;
  }

  const migrate = spawn('bun', ['run', 'db:migrate'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let migrateOut = '';
  migrate.stdout.on('data', (chunk) => (migrateOut += chunk));
  migrate.stderr.on('data', (chunk) => (migrateOut += chunk));
  const migrateCode = await new Promise<number | null>((resolve) => migrate.on('close', resolve));
  check('migrations replay on the throwaway cluster', migrateCode === 0, migrateOut.slice(-400));

  const instances = `a=${originA},b=${originB}`;
  for (const [id, port, origin] of [
    ['a', portA, originA],
    ['b', portB, originB],
  ] as const) {
    const child = spawn('bun', ['packages/server/src/index.ts'], {
      cwd: root,
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        PORT: String(port),
        DATABASE_URL: databaseUrl,
        PUBLIC_URL: origin,
        TRUSTED_ORIGINS: `${originA},${originB}`,
        BETTER_AUTH_SECRET: 'collab-two-instance-smoke-secret-0123456789',
        DOCKFLOW_COLLAB_INSTANCES: instances,
        DOCKFLOW_INSTANCE_ID: id,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stderr.on('data', (chunk) => process.stderr.write(`[instance ${id}] ${chunk}`));
    children.push(child);
  }
  check('instance a healthy', await waitForHealth(originA));
  check('instance b healthy', await waitForHealth(originB));

  const email = `collab-${process.pid}@test.invalid`;
  const password = `Smoke-${crypto.randomUUID()}`;
  const signUp = await fetch(`${originA}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: originA },
    body: JSON.stringify({ name: 'Collab Smoke', email, password }),
  });
  const cookie = (signUp.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  check('sign-up on instance a issues a session cookie', signUp.ok && cookie.length > 0);

  // Shared cookie domain: the same cookie authenticates on b.
  const routeOn = async (origin: string, documentId: string) => {
    const response = await fetch(
      `${origin}/api/document/collaboration/route?documentId=${encodeURIComponent(documentId)}`,
      { headers: { cookie } },
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  let agreed = 0;
  let ownedByA = 0;
  let ownedByB = 0;
  let sample: { documentId: string; ownerId: string; ownerUrl: string } | null = null;
  for (let i = 0; i < 40; i += 1) {
    const documentId = `smoke-doc-${i}`;
    const [fromA, fromB] = await Promise.all([
      routeOn(originA, documentId),
      routeOn(originB, documentId),
    ]);
    if (
      fromA.status === 200 &&
      fromB.status === 200 &&
      fromA.body.ownerId === fromB.body.ownerId &&
      fromA.body.ownerUrl === fromB.body.ownerUrl
    ) {
      agreed += 1;
      if (fromA.body.ownerId === 'a') ownedByA += 1;
      if (fromA.body.ownerId === 'b') ownedByB += 1;
      sample ??= {
        documentId,
        ownerId: String(fromA.body.ownerId),
        ownerUrl: String(fromA.body.ownerUrl),
      };
    }
  }
  check('both instances agree on the owner for 40 documents', agreed === 40, `agreed ${agreed}`);
  check(
    'ownership spreads across both instances',
    ownedByA > 0 && ownedByB > 0,
    `a=${ownedByA} b=${ownedByB}`,
  );

  if (sample) {
    const nonOwner = sample.ownerId === 'a' ? originB : originA;
    const refused = await fetch(
      `${nonOwner}/api/document/collaboration/ws?documentId=${encodeURIComponent(sample.documentId)}`,
      { headers: { cookie, upgrade: 'websocket', connection: 'Upgrade' } },
    );
    const refusedBody = (await refused.json().catch(() => ({}))) as Record<string, unknown>;
    check(
      'non-owner refuses the websocket upgrade naming the owner',
      refused.status === 409 && refusedBody.ownerId === sample.ownerId,
      `status ${refused.status}`,
    );

    const welcome = await new Promise<Record<string, unknown> | null>((resolve) => {
      const ws = new WebSocket(
        `${sample.ownerUrl.replace('http', 'ws')}/api/document/collaboration/ws?documentId=${encodeURIComponent(sample.documentId)}`,
        { headers: { cookie } } as never,
      );
      const timer = setTimeout(() => resolve(null), 10_000);
      ws.onmessage = (event) => {
        clearTimeout(timer);
        ws.close();
        try {
          resolve(JSON.parse(String(event.data)) as Record<string, unknown>);
        } catch {
          resolve(null);
        }
      };
      ws.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
    });
    check(
      'owner accepts the websocket and sends the presence welcome',
      welcome?.type === 'welcome' && welcome?.documentId === sample.documentId,
      JSON.stringify(welcome)?.slice(0, 200),
    );
  }
} finally {
  for (const child of children) child.kill('SIGTERM');
  if (externalUrl) {
    const { Pool } = await import('pg');
    const admin = new Pool({ connectionString: externalUrl });
    await admin.query(`drop database if exists ${scratchDb} with (force)`).catch(() => undefined);
    await admin.end().catch(() => undefined);
  } else {
    await pg.stop().catch(() => undefined);
  }
  rmSync(dataDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`${failures} two-instance collab check(s) failed`);
  process.exit(1);
}
console.log('collab two-instance smoke: all checks passed');
