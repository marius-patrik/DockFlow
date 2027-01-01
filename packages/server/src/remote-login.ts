import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { createRateLimiter } from './create-rate-limiter';

/**
 * Remote login by local challenge signing (server side only).
 *
 * Trust model (maintainer decision): there is no keychain
 * secret-to-server exception. The client signs a server-issued
 * challenge locally with the user's SSH private key; only the OpenSSH
 * signature travels. This module verifies that signature against the
 * public keys already trusted for that system user on this host —
 * `~/.ssh/authorized_keys`, resolved through the system account
 * database (getent, then /etc/passwd) — so removing a key revokes
 * login immediately and no client-asserted key or identity is ever
 * trusted. The private key / keychain secret is never sent here.
 *
 * Flow:
 *   POST /api/remote-login/challenge { username }
 *     -> { challengeId, challenge, expiresAt }
 *   client: ssh-keygen -Y sign -n dockflow-login -f <key> <challenge>
 *   POST /api/remote-login/verify { challengeId, signature }
 *     -> { username }   (verified system username only)
 *
 * Mapping a verified system username to a Dockflow account/session is
 * a separate slice (#1630); this module deliberately returns the
 * username and nothing else, and sets no cookie.
 *
 * Challenge payload (canonical, signed verbatim, single line so no
 * control character ever reaches the local signer):
 *   dockflow-login/v1 audience=<server public origin>
 *     username=<system username> nonce=<base64url random>
 *     expires-at=<ISO 8601>
 * The audience binds the signature to this server's public origin, so
 * a signature harvested for another Dockflow server (or another
 * purpose — the ssh-keygen namespace is `dockflow-login`) cannot be
 * replayed here. Challenges are single-use (consumed by any verify
 * attempt, success or failure), short-lived, capped in count, and
 * stored in memory keyed by the SHA-256 of the challenge id with a
 * SHA-256 of the canonical payload, so a memory disclosure yields no
 * submittable challenge id. Issuance does not check that the user
 * exists, so the endpoint cannot enumerate system accounts; verify
 * fails closed for unknown users, missing/unreadable authorized_keys,
 * and every other failure, with one generic error body.
 */

export const REMOTE_LOGIN_NAMESPACE = 'dockflow-login';
export const REMOTE_LOGIN_CHALLENGE_PATH = '/api/remote-login/challenge';
export const REMOTE_LOGIN_VERIFY_PATH = '/api/remote-login/verify';

const DEFAULT_TTL_MS = 2 * 60 * 1000;
const DEFAULT_MAX_CHALLENGES = 1024;
const DEFAULT_MAX_PER_USERNAME = 5;
const MAX_AUTHORIZED_KEYS_BYTES = 256 * 1024;
const MAX_SIGNATURE_CHARS = 8 * 1024;
const MAX_BODY_BYTES = 16 * 1024;
const COMMAND_TIMEOUT_MS = 5_000;
const MAX_COMMAND_OUTPUT_BYTES = 64 * 1024;

/**
 * Strict POSIX-style username: lowercase letter/underscore start, then
 * lowercase letters, digits, underscore, hyphen; max 32 chars. This
 * is the only shape ever handed to getent or used as an ssh-keygen
 * principal, so option injection (`-o...`), path traversal and
 * whitespace/newline smuggling are impossible by construction.
 */
const USERNAME_PATTERN = /^[a-z_][a-z0-9_-]{0,31}$/;

export function isValidRemoteLoginUsername(value: unknown): value is string {
  return typeof value === 'string' && USERNAME_PATTERN.test(value);
}

/** Normalise a configured public URL to its exact origin, or throw. */
export function remoteLoginAudience(publicUrl: string): string {
  const url = new URL(publicUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`remote-login audience must be http(s), got: ${publicUrl}`);
  }
  if (url.username || url.password) {
    throw new Error('remote-login audience must not contain credentials');
  }
  return url.origin;
}

export interface RemoteLoginChallengeFields {
  audience: string;
  username: string;
  nonce: string;
  expiresAt: string;
}

/**
 * The exact bytes the client signs. One canonical definition, single
 * line, fixed field order; every value is space-free by construction
 * (origin, pattern-validated username, base64url nonce, ISO expiry),
 * so the encoding is unambiguous.
 */
export function canonicalRemoteLoginChallenge(fields: RemoteLoginChallengeFields): string {
  return [
    'dockflow-login/v1',
    `audience=${remoteLoginAudience(fields.audience)}`,
    `username=${fields.username}`,
    `nonce=${fields.nonce}`,
    `expires-at=${fields.expiresAt}`,
  ].join(' ');
}

export type RemoteLoginFailure =
  | 'invalid-username'
  | 'challenge-capacity'
  | 'unknown-challenge'
  | 'expired-challenge'
  | 'unknown-user'
  | 'no-authorized-keys'
  | 'bad-signature'
  | 'verify-unavailable';

export class RemoteLoginError extends Error {
  readonly reason: RemoteLoginFailure;
  constructor(reason: RemoteLoginFailure) {
    super(`remote login failed: ${reason}`);
    this.name = 'RemoteLoginError';
    this.reason = reason;
  }
}

export interface SystemUser {
  username: string;
  uid: number;
  home: string;
  shell?: string | undefined;
}

export interface CommandResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export type RunCommand = (
  argv: string[],
  options: { stdin?: string; timeoutMs?: number },
) => Promise<CommandResult>;

export interface RemoteLoginDeps {
  /** Server public origin (PUBLIC_URL); signatures bind to it. */
  audience: string;
  now?: (() => number) | undefined;
  ttlMs?: number | undefined;
  maxChallenges?: number | undefined;
  maxPerUsername?: number | undefined;
  /** Resolve a system user; null = no such user (fail closed). */
  resolveSystemUser?: ((username: string) => Promise<SystemUser | null>) | undefined;
  /** Raw authorized_keys contents for a resolved user; null = none. */
  readAuthorizedKeys?: ((user: SystemUser) => Promise<string | null>) | undefined;
  runCommand?: RunCommand | undefined;
  /** ssh-keygen binary; default resolves /usr/bin, /bin, then PATH. */
  sshKeygenPath?: string | undefined;
  /** Audit sink; lines never contain ids, nonces, keys or signatures. */
  log?: ((line: string) => void) | undefined;
}

export interface IssuedChallenge {
  challengeId: string;
  challenge: string;
  expiresAt: string;
}

export interface RemoteLoginService {
  issue(username: string): IssuedChallenge;
  verify(challengeId: string, signature: string): Promise<{ username: string }>;
  /** Pending (unexpired or not yet pruned) challenge count. */
  pendingCount(): number;
}

interface StoredChallenge {
  username: string;
  audience: string;
  nonce: string;
  expiresAtMs: number;
  expiresAt: string;
  /** SHA-256 of the canonical payload, checked before verifying. */
  payloadHash: string;
  issuedAtMs: number;
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/** Parse one /etc/passwd-format line for exactly `username`. */
export function parsePasswdEntry(line: string, username: string): SystemUser | null {
  const fields = line.trim().split(':');
  if (fields.length < 7) return null;
  const [name, , uidRaw, , , home, shell] = fields;
  if (name !== username) return null;
  const uid = Number(uidRaw);
  if (!Number.isInteger(uid) || uid < 0) return null;
  if (!home || !path.isAbsolute(home)) return null;
  return { username, uid, home, shell: shell || undefined };
}

function defaultRunCommand(argv: string[], options: { stdin?: string; timeoutMs?: number }) {
  return new Promise<CommandResult>((resolve) => {
    const [command, ...args] = argv;
    if (!command) {
      resolve({ exitCode: null, stdout: '', stderr: 'empty argv' });
      return;
    }
    // Allowlisted env: no server secrets, no HOME (systemd units have
    // none anyway); ssh-keygen/getent need only PATH and a C locale.
    const child = spawn(command, args, {
      env: { PATH: process.env.PATH ?? '/usr/bin:/bin', LC_ALL: 'C' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode, stdout, stderr });
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(null);
    }, options.timeoutMs ?? COMMAND_TIMEOUT_MS);
    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_COMMAND_OUTPUT_BYTES) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_COMMAND_OUTPUT_BYTES) stderr += chunk.toString('utf8');
    });
    child.on('error', () => finish(null));
    child.on('close', (code) => finish(code));
    child.stdin.on('error', () => undefined);
    child.stdin.end(options.stdin ?? '');
  });
}

async function firstExisting(paths: string[]): Promise<string | null> {
  for (const candidate of paths) {
    try {
      const stat = await lstat(candidate);
      if (stat.isFile()) return candidate;
    } catch {
      // Not present; try the next candidate.
    }
  }
  return null;
}

/**
 * Default system-user resolution: `getent passwd <username>` (covers
 * LDAP/SSSD/etc. account databases), falling back to /etc/passwd.
 * Username is pattern-validated before it reaches argv, and argv is
 * never a shell string. No match anywhere = null = fail closed.
 * (POSIX account databases only; a host without getent/passwd users —
 * e.g. Windows, or macOS directory-service users — verifies nobody.)
 */
export function createSystemUserResolver(
  runCommand: RunCommand = defaultRunCommand,
  readPasswd: () => Promise<string | null> = async () => {
    try {
      return await readFile('/etc/passwd', 'utf8');
    } catch (error) {
      ignoreCaughtError(
        'read /etc/passwd for remote login',
        error,
        'no readable /etc/passwd (e.g. Windows/macOS) resolves nobody and verify fails closed',
      );
      return null;
    }
  },
): (username: string) => Promise<SystemUser | null> {
  return async (username) => {
    if (!isValidRemoteLoginUsername(username)) return null;
    const getent = (await firstExisting(['/usr/bin/getent', '/bin/getent'])) ?? 'getent';
    const result = await runCommand([getent, 'passwd', username], {
      timeoutMs: COMMAND_TIMEOUT_MS,
    }).catch((error: unknown) => {
      ignoreCaughtError(
        'run getent for remote login',
        error,
        'getent missing or failing falls through to the /etc/passwd lookup below',
      );
      return null;
    });
    if (result && result.exitCode === 0) {
      for (const line of result.stdout.split('\n')) {
        const user = parsePasswdEntry(line, username);
        if (user) return user;
      }
    }
    const passwd = await readPasswd();
    if (passwd) {
      for (const line of passwd.split('\n')) {
        const user = parsePasswdEntry(line, username);
        if (user) return user;
      }
    }
    return null;
  };
}

/**
 * Default authorized_keys reader with sshd-style StrictModes checks:
 * home, ~/.ssh and the file itself must not be group/world-writable,
 * ~/.ssh and the file must be owned by the user (or root), the file
 * must be a regular file (no symlink), and size is capped. Any
 * violation or read failure returns null — fail closed, never a
 * partially trusted key set.
 */
export async function readAuthorizedKeysFile(user: SystemUser): Promise<string | null> {
  const sshDir = path.join(user.home, '.ssh');
  const file = path.join(sshDir, 'authorized_keys');
  try {
    const [homeStat, dirStat, fileStat] = await Promise.all([
      lstat(user.home),
      lstat(sshDir),
      lstat(file),
    ]);
    if (!dirStat.isDirectory() || !fileStat.isFile()) return null;
    if (fileStat.size > MAX_AUTHORIZED_KEYS_BYTES) return null;
    for (const stat of [homeStat, dirStat, fileStat]) {
      if ((stat.mode & 0o022) !== 0) return null;
    }
    for (const stat of [dirStat, fileStat]) {
      if (stat.uid !== user.uid && stat.uid !== 0) return null;
    }
    return await readFile(file, 'utf8');
  } catch (error) {
    ignoreCaughtError(
      'read authorized_keys for remote login',
      error,
      'missing or unreadable authorized_keys trusts no keys and verify fails closed',
    );
    return null;
  }
}

const TRUSTED_KEY_TYPES = new Set([
  'ssh-ed25519',
  'ssh-rsa',
  'ecdsa-sha2-nistp256',
  'ecdsa-sha2-nistp384',
  'ecdsa-sha2-nistp521',
  'sk-ssh-ed25519@openssh.com',
  'sk-ecdsa-sha2-nistp256@openssh.com',
]);

const BASE64_KEY_PATTERN = /^[A-Za-z0-9+/]+={0,3}$/;

/**
 * Convert authorized_keys content to ssh-keygen allowed_signers
 * content for `username`. Only plain key lines
 * (`<keytype> <base64> [comment]`) are trusted. A line carrying
 * authorized_keys options (command=, from=, restrict, expiry-time=,
 * cert-authority, ...) is skipped, never reinterpreted: dropping a
 * restriction would broaden the key's trust beyond what the user
 * granted for SSH, and option syntax differs between the two file
 * formats. Certificate key types are likewise skipped (allowed_signers
 * trusts them only via a cert-authority CA line, a different grant).
 * Each emitted line pins the principal to the username and the
 * namespace to dockflow-login, on top of the -I/-n verify flags.
 */
export function authorizedKeysToAllowedSigners(authorizedKeys: string, username: string): string {
  const lines: string[] = [];
  for (const rawLine of authorizedKeys.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const [keyType, keyData] = line.split(/\s+/);
    if (!keyType || !keyData) continue;
    if (!TRUSTED_KEY_TYPES.has(keyType)) continue;
    if (keyData.length < 40 || !BASE64_KEY_PATTERN.test(keyData)) continue;
    lines.push(`${username} namespaces="${REMOTE_LOGIN_NAMESPACE}" ${keyType} ${keyData}`);
  }
  return lines.length ? `${lines.join('\n')}\n` : '';
}

function isWellFormedSignature(signature: string): boolean {
  if (signature.length === 0 || signature.length > MAX_SIGNATURE_CHARS) return false;
  const lines = signature
    .trim()
    .split('\n')
    .map((line) => line.trim());
  if (lines[0] !== '-----BEGIN SSH SIGNATURE-----') return false;
  if (lines[lines.length - 1] !== '-----END SSH SIGNATURE-----') return false;
  // ssh-keygen does the real parse; this only bounds the input shape.
  return lines.slice(1, -1).every((line) => /^[A-Za-z0-9+/=]+$/.test(line));
}

export function createRemoteLoginService(deps: RemoteLoginDeps): RemoteLoginService {
  const audience = remoteLoginAudience(deps.audience);
  const now = deps.now ?? Date.now;
  const ttlMs = deps.ttlMs ?? DEFAULT_TTL_MS;
  const maxChallenges = deps.maxChallenges ?? DEFAULT_MAX_CHALLENGES;
  const maxPerUsername = deps.maxPerUsername ?? DEFAULT_MAX_PER_USERNAME;
  const runCommand = deps.runCommand ?? defaultRunCommand;
  const resolveSystemUser = deps.resolveSystemUser ?? createSystemUserResolver(runCommand);
  const readAuthorizedKeys = deps.readAuthorizedKeys ?? readAuthorizedKeysFile;
  const log = deps.log ?? ((line: string) => console.info(line));
  const challenges = new Map<string, StoredChallenge>();

  function pruneExpired(atMs: number): void {
    for (const [key, entry] of challenges) {
      if (atMs >= entry.expiresAtMs) challenges.delete(key);
    }
  }

  function audit(outcome: string, username: string, reason?: string): void {
    log(`[remote-login] ${outcome} username=${username}` + (reason ? ` reason=${reason}` : ''));
  }

  return {
    pendingCount: () => challenges.size,

    issue(username) {
      if (!isValidRemoteLoginUsername(username)) {
        throw new RemoteLoginError('invalid-username');
      }
      const atMs = now();
      pruneExpired(atMs);
      // Per-username cap: a flood for one name evicts only that name's
      // oldest challenge, never another user's.
      const mine = [...challenges.entries()]
        .filter(([, entry]) => entry.username === username)
        .sort((a, b) => a[1].issuedAtMs - b[1].issuedAtMs);
      while (mine.length >= maxPerUsername) {
        const oldest = mine.shift();
        if (!oldest) break;
        challenges.delete(oldest[0]);
      }
      if (challenges.size >= maxChallenges) {
        audit('challenge-refused', username, 'challenge-capacity');
        throw new RemoteLoginError('challenge-capacity');
      }
      const challengeId = randomBytes(32).toString('base64url');
      const nonce = randomBytes(32).toString('base64url');
      const expiresAtMs = atMs + ttlMs;
      const expiresAt = new Date(expiresAtMs).toISOString();
      const challenge = canonicalRemoteLoginChallenge({
        audience,
        username,
        nonce,
        expiresAt,
      });
      challenges.set(sha256Hex(challengeId), {
        username,
        audience,
        nonce,
        expiresAtMs,
        expiresAt,
        payloadHash: sha256Hex(challenge),
        issuedAtMs: atMs,
      });
      audit('challenge-issued', username);
      return { challengeId, challenge, expiresAt };
    },

    async verify(challengeId, signature) {
      // Single-use: consume on any attempt, before every check, so a
      // challenge can never be retried, probed or replayed.
      const key = typeof challengeId === 'string' ? sha256Hex(challengeId) : '';
      const entry = challenges.get(key);
      if (entry) challenges.delete(key);
      if (!entry) {
        audit('verify-failed', '-', 'unknown-challenge');
        throw new RemoteLoginError('unknown-challenge');
      }
      const fail: (reason: RemoteLoginFailure) => never = (reason) => {
        audit('verify-failed', entry.username, reason);
        throw new RemoteLoginError(reason);
      };
      if (now() >= entry.expiresAtMs) fail('expired-challenge');
      if (typeof signature !== 'string' || !isWellFormedSignature(signature)) {
        fail('bad-signature');
      }
      const challenge = canonicalRemoteLoginChallenge({
        audience: entry.audience,
        username: entry.username,
        nonce: entry.nonce,
        expiresAt: entry.expiresAt,
      });
      if (sha256Hex(challenge) !== entry.payloadHash) fail('verify-unavailable');

      const user = await resolveSystemUser(entry.username).catch((error: unknown) => {
        ignoreCaughtError(
          'resolve system user for remote login verify',
          error,
          'a resolver failure fails closed as unknown-user, which the audit log records',
        );
        return null;
      });
      if (!user || user.username !== entry.username) fail('unknown-user');
      // Mirror sshd account validity: a nologin/false shell account is
      // not a login account, whatever keys it carries.
      const shellBase = user.shell ? path.basename(user.shell) : '';
      if (shellBase === 'nologin' || shellBase === 'false') fail('unknown-user');

      const authorizedKeys = await readAuthorizedKeys(user).catch((error: unknown) => {
        ignoreCaughtError(
          'read authorized keys for remote login verify',
          error,
          'a key-read failure fails closed as no-authorized-keys, which the audit log records',
        );
        return null;
      });
      if (!authorizedKeys) fail('no-authorized-keys');
      const allowedSigners = authorizedKeysToAllowedSigners(authorizedKeys, entry.username);
      if (!allowedSigners) fail('no-authorized-keys');

      const sshKeygen =
        deps.sshKeygenPath ??
        (await firstExisting(['/usr/bin/ssh-keygen', '/bin/ssh-keygen'])) ??
        (process.platform === 'win32' ? 'ssh-keygen.exe' : 'ssh-keygen');

      // ssh-keygen -Y verify takes the allowed-signers and signature
      // as files; both live in a private temp dir for the call only.
      // Neither is secret (public keys + a signature), but the dir is
      // 0700 and removed in all paths.
      let dir: string | undefined;
      try {
        dir = await mkdtemp(path.join(tmpdir(), 'dockflow-remote-login-'));
        const allowedSignersPath = path.join(dir, 'allowed_signers');
        const signaturePath = path.join(dir, 'challenge.sig');
        await writeFile(allowedSignersPath, allowedSigners, { mode: 0o600 });
        await writeFile(signaturePath, `${signature.trim()}\n`, { mode: 0o600 });
        const result = await runCommand(
          [
            sshKeygen,
            '-Y',
            'verify',
            '-f',
            allowedSignersPath,
            '-I',
            entry.username,
            '-n',
            REMOTE_LOGIN_NAMESPACE,
            '-s',
            signaturePath,
          ],
          { stdin: challenge, timeoutMs: COMMAND_TIMEOUT_MS },
        ).catch((error: unknown) => {
          ignoreCaughtError(
            'run ssh-keygen verify for remote login',
            error,
            'a spawn failure fails closed as verify-unavailable, which the audit log records',
          );
          return null;
        });
        if (!result || result.exitCode === null) fail('verify-unavailable');
        if (result.exitCode !== 0) fail('bad-signature');
      } catch (error) {
        if (error instanceof RemoteLoginError) throw error;
        fail('verify-unavailable');
      } finally {
        if (dir) {
          await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
            // Best-effort cleanup must not mask the verify outcome,
            // but a temp dir left behind on every login is a defect
            // worth seeing (it holds only public keys + a signature).
            reportCaughtError('remove remote-login verify temp dir', error);
          });
        }
      }

      audit('verify-ok', entry.username);
      return { username: entry.username };
    },
  };
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  });
}

/** Parse a strict JSON object body: exact fields, all strings. */
async function parseStrictBody(
  request: Request,
  fields: string[],
): Promise<Record<string, string> | null> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) return null;
  let text: string;
  try {
    text = await request.text();
  } catch (error) {
    ignoreCaughtError(
      'read remote-login request body',
      error,
      'an unreadable body from an unauthenticated client is a generic refusal, not a defect',
    );
    return null;
  }
  if (text.length === 0 || text.length > MAX_BODY_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse remote-login request body',
      error,
      'non-JSON input from an unauthenticated client is a generic refusal, not a defect',
    );
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  // Exact field set: a client-asserted key/identity field (publicKey,
  // username on verify, ...) is refused, never ignored-and-trusted.
  const keys = Object.keys(record).sort();
  if (keys.join(',') !== [...fields].sort().join(',')) return null;
  const out: Record<string, string> = {};
  for (const field of fields) {
    const value = record[field];
    if (typeof value !== 'string') return null;
    out[field] = value;
  }
  return out;
}

export interface RemoteLoginHandlerDeps extends RemoteLoginDeps {
  service?: RemoteLoginService | undefined;
  /** Per-client request budget per endpoint per minute. */
  rateLimitPerMinute?: number | undefined;
}

/**
 * HTTP handler for the two remote-login endpoints. Returns null for
 * any other path so index.ts can fall through. `clientKey` is the
 * peer address from the server (rate-limit bucket); the endpoints are
 * unauthenticated by design — the signature is the credential — so
 * CORS/CSRF gating in index.ts and this rate limit are the perimeter,
 * plus the challenge caps in the service.
 */
export function createRemoteLoginHandler(deps: RemoteLoginHandlerDeps) {
  const service = deps.service ?? createRemoteLoginService(deps);
  const limit = deps.rateLimitPerMinute ?? 30;
  const limiterOptions = { limit, windowMs: 60_000, ...(deps.now ? { now: deps.now } : {}) };
  const challengeLimiter = createRateLimiter(limiterOptions);
  const verifyLimiter = createRateLimiter(limiterOptions);

  return async (request: Request, clientKey?: string): Promise<Response | null> => {
    const { pathname } = new URL(request.url);
    const isChallenge = pathname === REMOTE_LOGIN_CHALLENGE_PATH;
    const isVerify = pathname === REMOTE_LOGIN_VERIFY_PATH;
    if (!isChallenge && !isVerify) return null;
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'method not allowed' }, 405);
    }
    const limiter = isChallenge ? challengeLimiter : verifyLimiter;
    const bucket = limiter.take(clientKey ?? 'unknown');
    if (!bucket.allowed) {
      return jsonResponse({ error: 'too many requests' }, 429);
    }

    if (isChallenge) {
      const body = await parseStrictBody(request, ['username']);
      const username = body?.username;
      if (!isValidRemoteLoginUsername(username)) {
        return jsonResponse({ error: 'invalid request' }, 400);
      }
      try {
        return jsonResponse(service.issue(username), 200);
      } catch (error) {
        if (error instanceof RemoteLoginError && error.reason === 'challenge-capacity') {
          return jsonResponse({ error: 'too many requests' }, 429);
        }
        return jsonResponse({ error: 'invalid request' }, 400);
      }
    }

    const body = await parseStrictBody(request, ['challengeId', 'signature']);
    if (!body) return jsonResponse({ error: 'invalid request' }, 400);
    try {
      const { username } = await service.verify(body.challengeId ?? '', body.signature ?? '');
      // Verified system username only. Account/session mapping is
      // #1630; no cookie or token is minted here.
      return jsonResponse({ username }, 200);
    } catch {
      // One generic body for unknown/expired/replayed/bad-signature/
      // unknown-user: the endpoint is not an oracle for which check
      // failed. The audit log carries the reason server-side.
      return jsonResponse({ error: 'verification failed' }, 401);
    }
  };
}
