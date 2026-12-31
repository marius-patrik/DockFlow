/**
 * Real two-server host-shell verification: two distinct DockFlow
 * server processes (separate databases, ports and PUBLIC_URL
 * audiences) behind two distinct sshd instances (separate system
 * users, homes, authorized_keys and ed25519 client keys), driven
 * the way the host-shell client drives them:
 *
 * - ssh probe (`id -un`) proves the system username per server;
 * - `ssh -N -L` tunnel per server, `/api/health` handshake through
 *   the tunnel before the server is trusted;
 * - login challenge POST, signed locally with
 *   `ssh-keygen -Y sign -n dockflow-login`, verify POST carrying
 *   only `{ challengeId, signature }` — the private key never
 *   leaves this client process;
 * - cross-server rejection: a challenge issued by A is unknown to
 *   B, a signature over A's audience fails on B, the other
 *   server's key fails, and a consumed challenge cannot replay;
 * - switch A -> B -> A (candidate verified before the active
 *   endpoint moves, previous tunnel torn down) and a failed
 *   candidate tunnel/handshake leaving the old server live;
 * - state isolation: distinct origins, users, host keys, keys and
 *   databases (an account/session on A means nothing on B).
 *
 * Everything is loopback and ephemeral: no configured or hardcoded
 * server is contacted. Run:
 *   TMPDIR=~/workspace/.tmp-hostshell \
 *     bun .dev/scripts/remote-two-server-smoke.ts
 * (embedded throwaway PostgreSQL with two databases, or two scratch
 * databases on DATABASE_URL when set — CI service; migrations
 * replayed for real into both.)
 *
 * Creating system users and running sshd need root on Linux with
 * OpenSSH server + useradd present; anywhere else the smoke skips
 * honestly (exit 0, reason printed) instead of faking the SSH half.
 * The two throwaway users/homes, sshd instances, servers, tunnels
 * and databases are removed on exit. The standard `sshd` privilege
 * separation user and /run/sshd are created if absent and left in
 * place — they are ordinary system state any sshd install needs.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  chmodSync,
  chownSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

// Loopback fetches must never wander through a proxy from the
// surrounding environment; the smoke only talks to 127.0.0.1.
for (const key of ['NO_PROXY', 'no_proxy']) {
  const current = process.env[key] ?? '';
  process.env[key] = [current, '127.0.0.1', 'localhost'].filter(Boolean).join(',');
}

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

const sshdPath = '/usr/sbin/sshd';
const useraddPath = '/usr/sbin/useradd';
const missing = [sshdPath, useraddPath, '/usr/bin/ssh', '/usr/bin/ssh-keygen'].filter(
  (candidate) => !existsSync(candidate),
);
const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
if (process.platform !== 'linux' || uid !== 0 || missing.length > 0) {
  console.log(
    'SKIP  remote-two-server-smoke: needs root on Linux with OpenSSH server ' +
      `and useradd (platform=${process.platform}, uid=${uid}` +
      `${missing.length ? `, missing=${missing.join(',')}` : ''}); ` +
      'the two-sshd half cannot be exercised here and is not faked',
  );
  process.exit(0);
}

const startedAt = Date.now();
const root = path.resolve(import.meta.dir, '../..');
const workDir = mkdtempSync(path.join(tmpdir(), 'dockflow-remote-two-server-'));
// Traverse-only for others: embedded PostgreSQL runs initdb/postgres
// as the postgres system user and must reach its (library-chowned)
// data directory inside here. Listing stays denied and every
// sensitive file inside is 0600 root-owned.
chmodSync(workDir, 0o711);

/**
 * Bound an embedded-postgres call. Its spawn failures (e.g. the
 * postgres user cannot traverse to the bundled initdb) surface as
 * an unhandled spawn error and a promise that never settles, which
 * would hang the smoke instead of failing it.
 */
function withTimeout<T>(label: string, promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs),
    ),
  ]);
}

interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function run(argv: string[], timeoutMs = 30_000): Promise<RunResult> {
  return new Promise((resolve) => {
    const [command, ...args] = argv;
    const child = spawn(command ?? '', args, {
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/sbin:/sbin', LC_ALL: 'C' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 64 * 1024) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 64 * 1024) stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: `${stderr}${String(error)}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

const usedPorts = new Set<number>();
async function freePort(): Promise<number> {
  for (;;) {
    const port = await new Promise<number>((resolve, reject) => {
      const probe = createServer();
      probe.once('error', reject);
      probe.listen(0, '127.0.0.1', () => {
        const address = probe.address();
        const assigned = typeof address === 'object' && address ? address.port : 0;
        probe.close(() => resolve(assigned));
      });
    });
    if (port > 0 && !usedPorts.has(port)) {
      usedPorts.add(port);
      return port;
    }
  }
}

function waitForExit(child: ChildProcess, timeoutMs: number): Promise<number | null> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(child.exitCode);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

async function stopChild(child: ChildProcess | undefined): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  if ((await waitForExit(child, 5_000)) === null && child.exitCode === null) {
    child.kill('SIGKILL');
    await waitForExit(child, 5_000);
  }
}

interface SmokeServer {
  id: 'a' | 'b';
  username: string;
  home: string;
  uid: number;
  gid: number;
  clientKey: string;
  clientPublicKey: string;
  clientFingerprint: string;
  hostFingerprint: string;
  knownHosts: string;
  sshdPort: number;
  serverPort: number;
  tunnelPort: number;
  /** PUBLIC_URL origin; the challenge audience binds to this. */
  publicOrigin: string;
  /** Client-visible origin through the ssh -L tunnel. */
  tunnelOrigin: string;
  databaseName: string;
  databaseUrl: string;
  sshd?: ChildProcess;
  server?: ChildProcess;
  tunnel?: ChildProcess | undefined;
  serverLog: string;
  sshdLogFile: string;
}

const children: ChildProcess[] = [];
const createdUsers: string[] = [];
let active: SmokeServer | null = null;
let signCounter = 0;

function sshArgs(server: SmokeServer, keyPath: string): string[] {
  return [
    '/usr/bin/ssh',
    '-o',
    'BatchMode=yes',
    '-o',
    'IdentitiesOnly=yes',
    '-i',
    keyPath,
    '-o',
    'StrictHostKeyChecking=accept-new',
    '-o',
    `UserKnownHostsFile=${server.knownHosts}`,
    '-o',
    'GlobalKnownHostsFile=/dev/null',
    '-o',
    'ConnectTimeout=10',
    '-p',
    String(server.sshdPort),
    `${server.username}@127.0.0.1`,
  ];
}

async function probe(server: SmokeServer, keyPath: string): Promise<RunResult> {
  return run([...sshArgs(server, keyPath), 'id', '-un'], 20_000);
}

interface HttpResult {
  status: number;
  body: Record<string, unknown>;
  setCookie: string | null;
}

async function postJson(
  origin: string,
  route: string,
  payload: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  try {
    const response = await fetch(`${origin}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, ...headers },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: response.status, body, setCookie: response.headers.get('set-cookie') };
  } catch (error) {
    // A dead/unreachable server is a failed check with evidence,
    // not an abort that hides every later check.
    return { status: 0, body: { error: String(error) }, setCookie: null };
  }
}

async function health(
  origin: string,
): Promise<{ status: number; body: Record<string, unknown> } | null> {
  try {
    const response = await fetch(`${origin}/api/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: response.status, body };
  } catch {
    return null;
  }
}

async function waitForHealth(origin: string, timeoutMs = 90_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await health(origin);
    if (result?.status === 200 && result.body.ok === true) return true;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

interface IssuedChallenge {
  challengeId: string;
  challenge: string;
}

async function issueChallenge(server: SmokeServer): Promise<IssuedChallenge | null> {
  const result = await postJson(server.tunnelOrigin, '/api/remote-login/challenge', {
    username: server.username,
  });
  if (
    result.status !== 200 ||
    typeof result.body.challengeId !== 'string' ||
    typeof result.body.challenge !== 'string'
  ) {
    console.log(
      `challenge issue on ${server.id} answered ${result.status}: ${JSON.stringify(result.body)}`,
    );
    return null;
  }
  return { challengeId: result.body.challengeId, challenge: result.body.challenge };
}

/** Sign locally exactly like the client: ssh-keygen -Y sign, key stays here. */
async function signChallenge(keyPath: string, challenge: string): Promise<string> {
  signCounter += 1;
  const file = path.join(workDir, `challenge-${signCounter}.txt`);
  // Exact challenge bytes, no trailing newline: the server verifies
  // the signature over the canonical payload verbatim.
  writeFileSync(file, challenge, { mode: 0o600 });
  const signed = await run([
    '/usr/bin/ssh-keygen',
    '-Y',
    'sign',
    '-n',
    'dockflow-login',
    '-f',
    keyPath,
    file,
  ]);
  if (signed.code !== 0) {
    throw new Error(`ssh-keygen -Y sign failed: ${signed.stderr.slice(-300)}`);
  }
  return readFileSync(`${file}.sig`, 'utf8');
}

async function verifyChallenge(
  server: SmokeServer,
  challengeId: string,
  signature: string,
  extra: Record<string, unknown> = {},
): Promise<HttpResult> {
  // Only the challenge id and the signature travel; `extra` exists
  // solely to prove the server refuses client-asserted key material.
  return postJson(server.tunnelOrigin, '/api/remote-login/verify', {
    challengeId,
    signature,
    ...extra,
  });
}

interface LoginResult {
  ok: boolean;
  username: string | null;
  challengeId: string;
  challenge: string;
  signature: string;
  setCookie: string | null;
}

/** Full client login: challenge POST -> local sign -> verify POST. */
async function loginViaChallenge(server: SmokeServer): Promise<LoginResult | null> {
  const issued = await issueChallenge(server);
  if (!issued) return null;
  const signature = await signChallenge(server.clientKey, issued.challenge);
  const verified = await verifyChallenge(server, issued.challengeId, signature);
  return {
    ok: verified.status === 200 && verified.body.username === server.username,
    username: typeof verified.body.username === 'string' ? verified.body.username : null,
    challengeId: issued.challengeId,
    challenge: issued.challenge,
    signature,
    setCookie: verified.setCookie,
  };
}

async function startTunnel(
  server: SmokeServer,
  options: { keyPath?: string; localPort?: number; targetPort?: number } = {},
): Promise<ChildProcess> {
  const localPort = options.localPort ?? server.tunnelPort;
  const targetPort = options.targetPort ?? server.serverPort;
  const child = spawn(
    '/usr/bin/ssh',
    [
      '-o',
      'BatchMode=yes',
      '-o',
      'IdentitiesOnly=yes',
      '-i',
      options.keyPath ?? server.clientKey,
      '-o',
      'StrictHostKeyChecking=accept-new',
      '-o',
      `UserKnownHostsFile=${server.knownHosts}`,
      '-o',
      'GlobalKnownHostsFile=/dev/null',
      '-o',
      'ConnectTimeout=10',
      '-o',
      'ExitOnForwardFailure=yes',
      '-o',
      'ServerAliveInterval=5',
      '-p',
      String(server.sshdPort),
      '-N',
      '-L',
      `127.0.0.1:${localPort}:127.0.0.1:${targetPort}`,
      `${server.username}@127.0.0.1`,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => {
    if (stderr.length < 16 * 1024) stderr += chunk.toString('utf8');
  });
  (child as ChildProcess & { smokeStderr?: () => string }).smokeStderr = () => stderr;
  children.push(child);
  return child;
}

function tunnelStderr(child: ChildProcess): string {
  return ((child as ChildProcess & { smokeStderr?: () => string }).smokeStderr?.() ?? '').slice(
    -400,
  );
}

/**
 * Switch the active endpoint the way connect-remote-server.ts does:
 * probe, tunnel and handshake + challenge login must all prove the
 * candidate before `active` moves; only then is the previous
 * server's tunnel torn down. Any failure leaves the old server live.
 */
async function switchTo(server: SmokeServer): Promise<boolean> {
  const probed = await probe(server, server.clientKey);
  if (probed.code !== 0 || probed.stdout.trim() !== server.username) {
    console.log(`switch to ${server.id}: probe failed (${probed.stderr.slice(-200)})`);
    return false;
  }
  if (!server.tunnel || server.tunnel.exitCode !== null) {
    server.tunnel = await startTunnel(server);
  }
  if (!(await waitForHealth(server.tunnelOrigin, 30_000))) {
    console.log(
      `switch to ${server.id}: handshake via tunnel failed (${tunnelStderr(server.tunnel)})`,
    );
    if (active !== server) {
      await stopChild(server.tunnel);
      server.tunnel = undefined;
    }
    return false;
  }
  const login = await loginViaChallenge(server);
  if (!login?.ok) {
    console.log(`switch to ${server.id}: challenge login failed`);
    if (active !== server) {
      await stopChild(server.tunnel);
      server.tunnel = undefined;
    }
    return false;
  }
  const previous = active;
  active = server;
  if (previous && previous !== server && previous.tunnel) {
    await stopChild(previous.tunnel);
    previous.tunnel = undefined;
  }
  return true;
}

const externalUrl = process.env.DATABASE_URL;
const suffix = randomBytes(4).toString('hex');
const pgPort = await freePort();
const pg = new EmbeddedPostgres({
  databaseDir: path.join(workDir, 'pgdata'),
  user: 'dockflow',
  password: 'dockflow',
  port: pgPort,
  persistent: false,
  autoRehydrateSymlinks: true,
  createPostgresUser: true,
});
const scratchDbs: string[] = [];

async function databaseUrlFor(name: string): Promise<string> {
  if (externalUrl) {
    const { Pool } = await import('pg');
    const admin = new Pool({ connectionString: externalUrl });
    await admin.query(`create database ${name}`);
    await admin.end();
    scratchDbs.push(name);
    const url = new URL(externalUrl);
    url.pathname = `/${name}`;
    return url.toString();
  }
  await withTimeout('embedded postgres createDatabase', pg.createDatabase(name), 60_000);
  return `postgresql://dockflow:dockflow@127.0.0.1:${pgPort}/${name}`;
}

async function fingerprint(publicKeyFile: string): Promise<string> {
  const result = await run(['/usr/bin/ssh-keygen', '-lf', publicKeyFile]);
  return result.stdout.trim().split(/\s+/)[1] ?? '';
}

async function provisionServer(id: 'a' | 'b'): Promise<SmokeServer> {
  const username = `dfsmoke${id}${suffix}`;
  const existing = await run(['/usr/bin/getent', 'passwd', username]);
  if (existing.code === 0) throw new Error(`throwaway user ${username} already exists`);
  const added = await run([useraddPath, '--create-home', '--shell', '/bin/sh', username]);
  if (added.code !== 0) {
    throw new Error(`useradd ${username} failed: ${added.stderr.slice(-300)}`);
  }
  createdUsers.push(username);
  // `*` = no password can ever match (password auth is also off in
  // sshd), without the `!` locked-account refusal for publickey.
  const unlocked = await run(['/usr/sbin/usermod', '-p', '*', username]);
  if (unlocked.code !== 0) {
    throw new Error(`usermod ${username} failed: ${unlocked.stderr.slice(-300)}`);
  }
  const passwd = await run(['/usr/bin/getent', 'passwd', username]);
  const fields = passwd.stdout.trim().split(':');
  const home = fields[5] ?? '';
  const userUid = Number(fields[2]);
  const userGid = Number(fields[3]);
  if (!home || !existsSync(home)) throw new Error(`home for ${username} missing: ${home}`);

  const clientKey = path.join(workDir, `client-${id}`);
  const keygen = await run([
    '/usr/bin/ssh-keygen',
    '-q',
    '-t',
    'ed25519',
    '-N',
    '',
    '-C',
    `dockflow-two-server-smoke-${id}`,
    '-f',
    clientKey,
  ]);
  if (keygen.code !== 0) throw new Error(`client keygen ${id} failed: ${keygen.stderr}`);
  const clientPublicKey = readFileSync(`${clientKey}.pub`, 'utf8').trim();

  const sshDir = path.join(home, '.ssh');
  mkdirSync(sshDir, { mode: 0o700 });
  const authorizedKeys = path.join(sshDir, 'authorized_keys');
  writeFileSync(authorizedKeys, `${clientPublicKey}\n`, { mode: 0o600 });
  chownSync(sshDir, userUid, userGid);
  chownSync(authorizedKeys, userUid, userGid);
  chmodSync(home, 0o750);
  chmodSync(sshDir, 0o700);
  chmodSync(authorizedKeys, 0o600);

  const hostKey = path.join(workDir, `hostkey-${id}`);
  const hostKeygen = await run([
    '/usr/bin/ssh-keygen',
    '-q',
    '-t',
    'ed25519',
    '-N',
    '',
    '-C',
    `dockflow-two-server-smoke-host-${id}`,
    '-f',
    hostKey,
  ]);
  if (hostKeygen.code !== 0) throw new Error(`host keygen ${id} failed: ${hostKeygen.stderr}`);

  const sshdPort = await freePort();
  const serverPort = await freePort();
  const tunnelPort = await freePort();
  const sshdLogFile = path.join(workDir, `sshd-${id}.log`);
  const configFile = path.join(workDir, `sshd-${id}.conf`);
  writeFileSync(
    configFile,
    [
      `Port ${sshdPort}`,
      'ListenAddress 127.0.0.1',
      'AddressFamily inet',
      `HostKey ${hostKey}`,
      `PidFile ${path.join(workDir, `sshd-${id}.pid`)}`,
      'AuthorizedKeysFile .ssh/authorized_keys',
      'AuthenticationMethods publickey',
      'PubkeyAuthentication yes',
      'PasswordAuthentication no',
      'KbdInteractiveAuthentication no',
      'PermitRootLogin no',
      `AllowUsers ${username}`,
      'StrictModes yes',
      'UsePAM no',
      'PrintMotd no',
      'AllowTcpForwarding yes',
      'AllowAgentForwarding no',
      'GatewayPorts no',
      'PermitTunnel no',
      'X11Forwarding no',
      'MaxAuthTries 3',
      'LoginGraceTime 30',
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
  const configTest = await run([sshdPath, '-t', '-f', configFile]);
  check(`sshd ${id} config valid`, configTest.code === 0, configTest.stderr.slice(-300));

  const databaseName = externalUrl
    ? `dockflow_two_server_${id}_${process.pid}_${suffix}`
    : `dockflow_${id}`;
  return {
    id,
    username,
    home,
    uid: userUid,
    gid: userGid,
    clientKey,
    clientPublicKey,
    clientFingerprint: await fingerprint(`${clientKey}.pub`),
    hostFingerprint: await fingerprint(`${hostKey}.pub`),
    knownHosts: path.join(workDir, `known-hosts-${id}`),
    sshdPort,
    serverPort,
    tunnelPort,
    publicOrigin: `http://127.0.0.1:${serverPort}`,
    tunnelOrigin: `http://127.0.0.1:${tunnelPort}`,
    databaseName,
    databaseUrl: '',
    serverLog: '',
    sshdLogFile,
  };
}

try {
  // sshd privilege separation needs its system user and directory.
  const privsep = await run(['/usr/bin/getent', 'passwd', 'sshd']);
  if (privsep.code !== 0) {
    const shell = existsSync('/usr/sbin/nologin') ? '/usr/sbin/nologin' : '/bin/false';
    const added = await run([
      useraddPath,
      '--system',
      '--no-create-home',
      '--home-dir',
      '/run/sshd',
      '--shell',
      shell,
      'sshd',
    ]);
    if (added.code !== 0) {
      throw new Error(`creating sshd privsep user failed: ${added.stderr.slice(-300)}`);
    }
    console.log('note  created standard sshd privilege-separation user (left in place)');
  }
  if (!existsSync('/run/sshd')) {
    mkdirSync('/run/sshd', { mode: 0o755 });
    console.log('note  created /run/sshd privilege-separation directory (left in place)');
  }

  if (!externalUrl) {
    await withTimeout('embedded postgres initialise', pg.initialise(), 120_000);
    await withTimeout('embedded postgres start', pg.start(), 120_000);
  }

  const a = await provisionServer('a');
  const b = await provisionServer('b');
  const servers = [a, b];
  for (const server of servers) {
    server.databaseUrl = await databaseUrlFor(server.databaseName);
  }
  console.log(
    `servers: a user=${a.username} sshd=127.0.0.1:${a.sshdPort} ` +
      `public=${a.publicOrigin} tunnel=${a.tunnelOrigin} db=${a.databaseName}; ` +
      `b user=${b.username} sshd=127.0.0.1:${b.sshdPort} ` +
      `public=${b.publicOrigin} tunnel=${b.tunnelOrigin} db=${b.databaseName}`,
  );
  check(
    'distinct users, homes, origins, ports and databases',
    a.username !== b.username &&
      a.home !== b.home &&
      a.publicOrigin !== b.publicOrigin &&
      a.tunnelOrigin !== b.tunnelOrigin &&
      a.sshdPort !== b.sshdPort &&
      a.databaseName !== b.databaseName,
  );
  check(
    'distinct client and host keys',
    a.clientFingerprint !== '' &&
      a.clientFingerprint !== b.clientFingerprint &&
      a.hostFingerprint !== '' &&
      a.hostFingerprint !== b.hostFingerprint,
    `client a=${a.clientFingerprint} b=${b.clientFingerprint}; ` +
      `host a=${a.hostFingerprint} b=${b.hostFingerprint}`,
  );
  const authorizedA = readFileSync(path.join(a.home, '.ssh', 'authorized_keys'), 'utf8');
  const authorizedB = readFileSync(path.join(b.home, '.ssh', 'authorized_keys'), 'utf8');
  check(
    'each authorized_keys holds only its own client key',
    authorizedA.includes(a.clientPublicKey) &&
      !authorizedA.includes(b.clientPublicKey) &&
      authorizedB.includes(b.clientPublicKey) &&
      !authorizedB.includes(a.clientPublicKey),
  );

  // Migrations replayed for real into each separate database,
  // sequentially: parallel migrators contend (lock timeouts /
  // shared drizzle-kit working files) and can leave a database
  // half-migrated, which then fails sign-up far from the cause.
  for (const server of servers) {
    const migrate = spawn('bun', ['run', 'db:migrate'], {
      cwd: root,
      env: {
        PATH: process.env.PATH ?? '/usr/bin:/bin',
        HOME: process.env.HOME ?? '/root',
        TMPDIR: workDir,
        NO_PROXY: process.env.NO_PROXY,
        no_proxy: process.env.no_proxy,
        DATABASE_URL: server.databaseUrl,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(migrate);
    let migrateOut = '';
    migrate.stdout.on('data', (chunk: Buffer) => (migrateOut += chunk.toString('utf8')));
    migrate.stderr.on('data', (chunk: Buffer) => (migrateOut += chunk.toString('utf8')));
    const migrateCode = await waitForExit(migrate, 240_000);
    check(
      `migrations replay into database ${server.id} (${server.databaseName})`,
      migrateCode === 0,
      migrateCode === 0
        ? ''
        : migrateOut
            .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g'), '')
            .slice(-600),
    );
  }

  // Two sshd instances and two DockFlow server processes.
  for (const server of servers) {
    const configFile = path.join(workDir, `sshd-${server.id}.conf`);
    server.sshd = spawn(sshdPath, ['-D', '-f', configFile, '-E', server.sshdLogFile], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(server.sshd);

    const serverTmp = path.join(workDir, `server-tmp-${server.id}`);
    mkdirSync(serverTmp, { mode: 0o700 });
    server.server = spawn('bun', ['packages/server/src/index.ts'], {
      cwd: root,
      env: {
        PATH: process.env.PATH ?? '/usr/bin:/bin',
        HOME: process.env.HOME ?? '/root',
        TMPDIR: serverTmp,
        NO_PROXY: process.env.NO_PROXY,
        no_proxy: process.env.no_proxy,
        HOST: '127.0.0.1',
        PORT: String(server.serverPort),
        DATABASE_URL: server.databaseUrl,
        PUBLIC_URL: server.publicOrigin,
        TRUSTED_ORIGINS: server.tunnelOrigin,
        BETTER_AUTH_SECRET: `remote-two-server-smoke-${server.id}-${randomUUID()}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const { stderr: serverStderr, stdout: serverStdout } = server.server;
    if (!serverStderr || !serverStdout) {
      throw new Error(`server ${server.id} spawned without piped stdio`);
    }
    serverStderr.on('data', (chunk: Buffer) => {
      server.serverLog = `${server.serverLog}${chunk.toString('utf8')}`.slice(-8192);
    });
    serverStdout.on('data', (chunk: Buffer) => {
      server.serverLog = `${server.serverLog}${chunk.toString('utf8')}`.slice(-8192);
    });
    children.push(server.server);
  }
  check(
    'distinct sshd and server processes',
    a.sshd?.pid !== undefined &&
      b.sshd?.pid !== undefined &&
      a.sshd.pid !== b.sshd.pid &&
      a.server?.pid !== undefined &&
      b.server?.pid !== undefined &&
      a.server.pid !== b.server.pid,
    `sshd a=${a.sshd?.pid} b=${b.sshd?.pid}; server a=${a.server?.pid} b=${b.server?.pid}`,
  );
  // Wait for both concurrently: sequential waits would charge the
  // first server's whole startup against only its own budget while
  // the second boots in parallel anyway.
  const healthResults = await Promise.all(
    servers.map(async (server) => ({
      server,
      healthy: await waitForHealth(server.publicOrigin, 180_000),
    })),
  );
  for (const { server, healthy } of healthResults) {
    check(
      `server ${server.id} healthy on its own origin/database`,
      healthy,
      healthy ? server.publicOrigin : server.serverLog.slice(-400) || 'no server output',
    );
  }

  // SSH probe proves the system username on each sshd; the other
  // server's key and the other server's user are both refused.
  for (const server of servers) {
    const probed = await probe(server, server.clientKey);
    check(
      `ssh probe id -un on ${server.id} proves ${server.username}`,
      probed.code === 0 && probed.stdout.trim() === server.username,
      probed.code === 0 ? probed.stdout.trim() : probed.stderr.slice(-200),
    );
  }
  const wrongKeyProbe = await probe(b, a.clientKey);
  check(
    "server a's key cannot log in to server b's sshd",
    wrongKeyProbe.code !== 0,
    `exit=${wrongKeyProbe.code}`,
  );
  const wrongUserProbe = await run([
    ...sshArgs(b, a.clientKey).slice(0, -1),
    `${a.username}@127.0.0.1`,
    'id',
    '-un',
  ]);
  check(
    "server a's user is not allowed on server b's sshd",
    wrongUserProbe.code !== 0,
    `exit=${wrongUserProbe.code}`,
  );

  // Tunnels up for both (isolation phase), handshake through each.
  for (const server of servers) {
    server.tunnel = await startTunnel(server);
    const handshake = (await waitForHealth(server.tunnelOrigin, 30_000))
      ? await health(server.tunnelOrigin)
      : null;
    check(
      `handshake /api/health via tunnel ${server.id}`,
      handshake?.status === 200 &&
        handshake.body.ok === true &&
        handshake.body.database === 'connected' &&
        server.tunnel.exitCode === null,
      handshake
        ? `${server.tunnelOrigin} -> ${JSON.stringify(handshake.body)}`
        : tunnelStderr(server.tunnel),
    );
  }

  // Challenge login per server through its tunnel, signed locally.
  const loginA = await loginViaChallenge(a);
  const loginB = await loginViaChallenge(b);
  check(
    'challenge login on a verifies only the signature, returns its username, sets no cookie',
    loginA?.ok === true && loginA.username === a.username && loginA.setCookie === null,
  );
  check(
    'challenge login on b verifies only the signature, returns its username, sets no cookie',
    loginB?.ok === true && loginB.username === b.username && loginB.setCookie === null,
  );
  check(
    'challenges bind audience and username per server',
    loginA !== null &&
      loginB !== null &&
      loginA.challenge.includes(`audience=${a.publicOrigin}`) &&
      loginA.challenge.includes(`username=${a.username}`) &&
      loginB.challenge.includes(`audience=${b.publicOrigin}`) &&
      loginB.challenge.includes(`username=${b.username}`),
    `a audience=${a.publicOrigin}; b audience=${b.publicOrigin}`,
  );

  if (loginA && loginB) {
    // A challenge issued by A (and its valid signature) is unknown
    // to B: challenge state does not cross servers.
    const crossChallenge = await verifyChallenge(b, loginA.challengeId, loginA.signature);
    check(
      'challenge issued by a is invalid on b',
      crossChallenge.status === 401,
      `status=${crossChallenge.status}`,
    );

    // Audience binding: B's own challenge id, but a signature over
    // the same payload naming A's audience, must fail on B.
    const issuedB = await issueChallenge(b);
    if (issuedB) {
      const foreignAudience = issuedB.challenge.replace(
        `audience=${b.publicOrigin}`,
        `audience=${a.publicOrigin}`,
      );
      const foreignSignature = await signChallenge(b.clientKey, foreignAudience);
      const audienceResult = await verifyChallenge(b, issuedB.challengeId, foreignSignature);
      check(
        "signature over a's audience is rejected by b",
        foreignAudience !== issuedB.challenge && audienceResult.status === 401,
        `status=${audienceResult.status}`,
      );
    } else {
      check("signature over a's audience is rejected by b", false, 'no challenge issued');
    }

    // Cross-server signature: B's challenge signed with A's key
    // (not in B's authorized_keys) must fail.
    const issuedB2 = await issueChallenge(b);
    if (issuedB2) {
      const wrongKeySignature = await signChallenge(a.clientKey, issuedB2.challenge);
      const wrongKeyResult = await verifyChallenge(b, issuedB2.challengeId, wrongKeySignature);
      check(
        "b's challenge signed with a's key is rejected",
        wrongKeyResult.status === 401,
        `status=${wrongKeyResult.status}`,
      );
    } else {
      check("b's challenge signed with a's key is rejected", false, 'no challenge issued');
    }

    // Single use: replaying A's successful verify fails.
    const replay = await verifyChallenge(a, loginA.challengeId, loginA.signature);
    check(
      'consumed challenge cannot replay on a',
      replay.status === 401,
      `status=${replay.status}`,
    );

    // Strict body: client-asserted key material is refused, and
    // the refusal does not consume the challenge.
    const issuedA = await issueChallenge(a);
    if (issuedA) {
      const signature = await signChallenge(a.clientKey, issuedA.challenge);
      const withKey = await verifyChallenge(a, issuedA.challengeId, signature, {
        publicKey: a.clientPublicKey,
      });
      const proper = await verifyChallenge(a, issuedA.challengeId, signature);
      check(
        'verify refuses a client-asserted publicKey field, then accepts signature only',
        withKey.status === 400 && proper.status === 200 && proper.body.username === a.username,
        `withKey=${withKey.status} proper=${proper.status}`,
      );
    } else {
      check('verify refuses a client-asserted publicKey field', false, 'no challenge issued');
    }
  }

  // Database/session isolation: an account created on A has no
  // session on B, and the same email can register on B as a
  // different account because the databases are separate.
  const email = `two-server-${process.pid}-${suffix}@test.invalid`;
  const password = `Smoke-${randomUUID()}`;
  const signUpA = await postJson(a.tunnelOrigin, '/api/auth/sign-up/email', {
    name: 'Two Server Smoke',
    email,
    password,
  });
  const cookieA = (signUpA.setCookie ?? '').split(';')[0] ?? '';
  const sessionOn = async (server: SmokeServer, cookie: string) => {
    try {
      const response = await fetch(`${server.tunnelOrigin}/api/auth/get-session`, {
        headers: { cookie, origin: server.tunnelOrigin },
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.json().catch(() => null)) as {
        user?: { id?: string; email?: string };
      } | null;
      return { status: response.status, userId: body?.user?.id ?? null, email: body?.user?.email };
    } catch {
      return { status: 0, userId: null, email: undefined };
    }
  };
  const sessionA = cookieA ? await sessionOn(a, cookieA) : { status: 0, userId: null };
  const sessionBWithACookie = cookieA ? await sessionOn(b, cookieA) : { status: 0, userId: null };
  const signUpB = await postJson(b.tunnelOrigin, '/api/auth/sign-up/email', {
    name: 'Two Server Smoke',
    email,
    password,
  });
  const cookieB = (signUpB.setCookie ?? '').split(';')[0] ?? '';
  const sessionB = cookieB ? await sessionOn(b, cookieB) : { status: 0, userId: null };
  check(
    'account/session on a is live on a and meaningless on b',
    signUpA.status === 200 &&
      cookieA.length > 0 &&
      sessionA.userId !== null &&
      sessionBWithACookie.userId === null,
    `signUpA=${signUpA.status} sessionA user=${sessionA.userId ?? 'none'} ` +
      `b-with-a-cookie status=${sessionBWithACookie.status} user=${sessionBWithACookie.userId ?? 'none'}`,
  );
  check(
    'same email registers on b as a distinct account (separate databases)',
    signUpB.status === 200 && sessionB.userId !== null && sessionB.userId !== sessionA.userId,
    `signUpB=${signUpB.status} userA=${sessionA.userId ?? 'none'} userB=${sessionB.userId ?? 'none'}`,
  );

  // Switching: A active, switch to B, switch back to A. The
  // candidate is proven (probe/tunnel/handshake/login) before the
  // active endpoint moves and the previous tunnel is torn down.
  active = a;
  check(
    'active endpoint starts on a',
    active === a && (await health(a.tunnelOrigin))?.body.ok === true,
  );
  const switchedToB = await switchTo(b);
  const aTunnelDead = (await health(a.tunnelOrigin)) === null;
  check(
    'switch a -> b: b verified and active, a tunnel torn down',
    switchedToB && active === b && aTunnelDead && (await health(b.tunnelOrigin))?.body.ok === true,
  );
  const switchedToA = await switchTo(a);
  const bTunnelDead = (await health(b.tunnelOrigin)) === null;
  check(
    'switch b -> a: a re-probed, re-tunnelled, verified and active, b tunnel torn down',
    switchedToA && active === a && bTunnelDead && (await health(a.tunnelOrigin))?.body.ok === true,
  );

  // Failed candidate: wrong key, the tunnel process itself fails.
  const candidatePort1 = await freePort();
  const failedTunnel = await startTunnel(b, { keyPath: a.clientKey, localPort: candidatePort1 });
  const failedCode = await waitForExit(failedTunnel, 20_000);
  check(
    'failed candidate tunnel (wrong key) leaves a active and live',
    failedCode !== null &&
      failedCode !== 0 &&
      active === a &&
      (await health(a.tunnelOrigin))?.body.ok === true,
    `candidate exit=${failedCode}`,
  );

  // Failed candidate: tunnel authenticates but forwards to a dead
  // port, so the handshake fails; candidate is torn down, a stays.
  const deadPort = await freePort();
  const candidatePort2 = await freePort();
  const deadTunnel = await startTunnel(b, { localPort: candidatePort2, targetPort: deadPort });
  const deadHandshake = await health(`http://127.0.0.1:${candidatePort2}`);
  await stopChild(deadTunnel);
  const reloginA = await loginViaChallenge(a);
  check(
    'failed candidate handshake (dead target) leaves a active, live and able to log in',
    deadHandshake === null &&
      active === a &&
      (await health(a.tunnelOrigin))?.body.ok === true &&
      reloginA?.ok === true,
  );
} catch (error) {
  failures += 1;
  console.error(`FAIL  remote-two-server-smoke aborted: ${String(error)}`);
} finally {
  for (const child of [...children].reverse()) {
    await stopChild(child);
  }
  for (const username of createdUsers) {
    const removed = await run(['/usr/sbin/userdel', '--remove', username]);
    if (removed.code !== 0) {
      failures += 1;
      console.error(
        `FAIL  cleanup userdel ${username} exit=${removed.code}: ${removed.stderr.slice(-200)}`,
      );
    } else {
      console.log(`cleanup  removed throwaway user ${username} and its home`);
    }
  }
  if (externalUrl) {
    const { Pool } = await import('pg');
    const admin = new Pool({ connectionString: externalUrl });
    for (const name of scratchDbs) {
      await admin.query(`drop database if exists ${name} with (force)`).catch(() => undefined);
    }
    await admin.end().catch(() => undefined);
  } else {
    await withTimeout('embedded postgres stop', pg.stop(), 30_000).catch(() => undefined);
  }
  rmSync(workDir, { recursive: true, force: true });
}

const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);
if (failures > 0) {
  console.error(`${failures} remote two-server check(s) failed (${elapsedSeconds}s)`);
  // exitCode, not exit(): embedded-postgres registers an exit hook
  // that warns (and cannot run) under process.exit.
  process.exitCode = 1;
} else {
  console.log(`remote two-server smoke: all checks passed (${elapsedSeconds}s)`);
}
