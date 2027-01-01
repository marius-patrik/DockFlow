import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  authorizedKeysToAllowedSigners,
  canonicalRemoteLoginChallenge,
  createRemoteLoginHandler,
  createRemoteLoginService,
  createSystemUserResolver,
  isValidRemoteLoginUsername,
  parsePasswdEntry,
  REMOTE_LOGIN_NAMESPACE,
  RemoteLoginError,
  type RemoteLoginFailure,
  type SystemUser,
} from '../../../packages/server/src/remote-login';

const execFileAsync = promisify(execFile);
const AUDIENCE = 'https://server.example.ts.net:8443';

let root: string;
let aliceHome: string;
let bobHome: string;
let aliceKey: string;
let bobKey: string;
let alicePublicKey: string;
let bobPublicKey: string;

async function makeUser(name: string): Promise<{ home: string; key: string; publicKey: string }> {
  const home = path.join(root, name);
  const sshDir = path.join(home, '.ssh');
  await mkdir(sshDir, { recursive: true, mode: 0o700 });
  await chmod(home, 0o755);
  await chmod(sshDir, 0o700);
  const key = path.join(root, `${name}-key`);
  await execFileAsync('ssh-keygen', ['-t', 'ed25519', '-N', '', '-C', name, '-f', key]);
  const publicKey = (await readFile(`${key}.pub`, 'utf8')).trim();
  await writeFile(path.join(sshDir, 'authorized_keys'), `${publicKey}\n`, { mode: 0o600 });
  return { home, key, publicKey };
}

async function sign(keyPath: string, payload: string): Promise<string> {
  const file = path.join(root, `payload-${Math.random().toString(36).slice(2)}`);
  await writeFile(file, payload);
  await execFileAsync('ssh-keygen', [
    '-Y',
    'sign',
    '-f',
    keyPath,
    '-n',
    REMOTE_LOGIN_NAMESPACE,
    file,
  ]);
  return readFile(`${file}.sig`, 'utf8');
}

type ServiceDeps = Parameters<typeof createRemoteLoginService>[0];
function makeService(overrides: Partial<ServiceDeps> = {}) {
  const logs: string[] = [];
  let nowMs = Date.parse('2026-12-31T00:00:00.000Z');
  const homes: Record<string, string> = { alice: aliceHome, bob: bobHome };
  const service = createRemoteLoginService({
    audience: AUDIENCE,
    now: () => nowMs,
    log: (line) => logs.push(line),
    resolveSystemUser: async (username): Promise<SystemUser | null> => {
      const home = homes[username];
      if (!home) return null;
      return { username, uid: process.getuid?.() ?? 0, home, shell: '/bin/bash' };
    },
    ...overrides,
  });
  return {
    service,
    logs,
    advance: (ms: number) => {
      nowMs += ms;
    },
  };
}

async function expectVerifyFailure(
  promise: Promise<unknown>,
  reason: RemoteLoginFailure,
): Promise<void> {
  try {
    await promise;
    throw new Error(`expected verify to fail with ${reason}`);
  } catch (error) {
    expect(error).toBeInstanceOf(RemoteLoginError);
    expect((error as RemoteLoginError).reason).toBe(reason);
  }
}

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'dockflow-remote-login-test-'));
  const alice = await makeUser('alice');
  const bob = await makeUser('bob');
  aliceHome = alice.home;
  bobHome = bob.home;
  aliceKey = alice.key;
  bobKey = bob.key;
  alicePublicKey = alice.publicKey;
  bobPublicKey = bob.publicKey;
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('remote-login challenge signing', () => {
  test('real ed25519 signature over the issued challenge verifies the username', async () => {
    const { service, logs } = makeService();
    const issued = service.issue('alice');
    expect(issued.challenge).toContain(`audience=${AUDIENCE}`);
    expect(issued.challenge).toContain('username=alice');
    expect(issued.challenge).toMatch(
      /^dockflow-login\/v1 audience=\S+ username=alice nonce=\S+ expires-at=\S+$/,
    );
    const signature = await sign(aliceKey, issued.challenge);
    await expect(service.verify(issued.challengeId, signature)).resolves.toEqual({
      username: 'alice',
    });
    // Audit lines are exactly these: no challenge id, nonce or
    // signature material ever reaches the log.
    expect(logs).toEqual([
      '[remote-login] challenge-issued username=alice',
      '[remote-login] verify-ok username=alice',
    ]);
  });

  test('replay of a consumed challenge is rejected', async () => {
    const { service } = makeService();
    const issued = service.issue('alice');
    const signature = await sign(aliceKey, issued.challenge);
    await service.verify(issued.challengeId, signature);
    await expectVerifyFailure(service.verify(issued.challengeId, signature), 'unknown-challenge');
  });

  test('a failed attempt consumes the challenge (no retry oracle)', async () => {
    const { service } = makeService();
    const issued = service.issue('alice');
    const signature = await sign(aliceKey, issued.challenge);
    await expectVerifyFailure(service.verify(issued.challengeId, 'garbage'), 'bad-signature');
    await expectVerifyFailure(service.verify(issued.challengeId, signature), 'unknown-challenge');
  });

  test('expired challenge is rejected even with a valid signature', async () => {
    const { service, advance } = makeService();
    const issued = service.issue('alice');
    const signature = await sign(aliceKey, issued.challenge);
    advance(2 * 60 * 1000 + 1);
    await expectVerifyFailure(service.verify(issued.challengeId, signature), 'expired-challenge');
  });

  test('signature bound to a different audience is rejected', async () => {
    const { service } = makeService();
    const issued = service.issue('alice');
    const nonce = / nonce=(\S+)/.exec(issued.challenge)?.[1] ?? '';
    const foreign = canonicalRemoteLoginChallenge({
      audience: 'https://other.example.ts.net:8443',
      username: 'alice',
      nonce,
      expiresAt: issued.expiresAt,
    });
    const signature = await sign(aliceKey, foreign);
    await expectVerifyFailure(service.verify(issued.challengeId, signature), 'bad-signature');
  });

  test("another user's key cannot answer this user's challenge", async () => {
    const { service } = makeService();
    const aliceChallenge = service.issue('alice');
    const bobSignature = await sign(bobKey, aliceChallenge.challenge);
    await expectVerifyFailure(
      service.verify(aliceChallenge.challengeId, bobSignature),
      'bad-signature',
    );

    const bobChallenge = service.issue('bob');
    const aliceSignature = await sign(aliceKey, bobChallenge.challenge);
    await expectVerifyFailure(
      service.verify(bobChallenge.challengeId, aliceSignature),
      'bad-signature',
    );
  });

  test('removing the key from authorized_keys revokes immediately', async () => {
    const { service } = makeService();
    const issued = service.issue('alice');
    const signature = await sign(aliceKey, issued.challenge);
    const file = path.join(aliceHome, '.ssh', 'authorized_keys');
    await writeFile(file, `${bobPublicKey}\n`, { mode: 0o600 });
    try {
      await expectVerifyFailure(service.verify(issued.challengeId, signature), 'bad-signature');
    } finally {
      await writeFile(file, `${alicePublicKey}\n`, { mode: 0o600 });
    }
  });

  test('unknown system user fails closed at verify, issuance does not enumerate', async () => {
    const { service } = makeService();
    const issued = service.issue('mallory');
    const signature = await sign(aliceKey, issued.challenge);
    await expectVerifyFailure(service.verify(issued.challengeId, signature), 'unknown-user');
  });

  test('challenge store is capped', () => {
    const { service } = makeService({ audience: AUDIENCE, maxChallenges: 2, maxPerUsername: 10 });
    service.issue('alice');
    service.issue('bob');
    expect(() => service.issue('carol')).toThrow(RemoteLoginError);
    expect(service.pendingCount()).toBe(2);
  });

  test('per-username cap evicts only that username oldest challenge', async () => {
    const { service } = makeService({ audience: AUDIENCE, maxPerUsername: 1 });
    const first = service.issue('alice');
    const bobChallenge = service.issue('bob');
    service.issue('alice');
    const signature = await sign(aliceKey, first.challenge);
    await expectVerifyFailure(service.verify(first.challengeId, signature), 'unknown-challenge');
    const bobSignature = await sign(bobKey, bobChallenge.challenge);
    await expect(service.verify(bobChallenge.challengeId, bobSignature)).resolves.toEqual({
      username: 'bob',
    });
  });
});

describe('remote-login validation helpers', () => {
  test('username validation is strict', () => {
    expect(isValidRemoteLoginUsername('alice')).toBe(true);
    expect(isValidRemoteLoginUsername('a_b-c9')).toBe(true);
    const badNames = [
      '',
      'Alice',
      '../alice',
      '-oProxyCommand=x',
      'a b',
      'a/b',
      'a\nb',
      '9alice',
      'a'.repeat(33),
      42,
      null,
    ];
    for (const bad of badNames) {
      expect(isValidRemoteLoginUsername(bad)).toBe(false);
    }
    const { service } = makeService();
    expect(() => service.issue('../alice')).toThrow(RemoteLoginError);
  });

  test('passwd parsing requires exact user and absolute home', () => {
    expect(parsePasswdEntry('alice:x:1000:1000:Alice:/home/alice:/bin/bash', 'alice')).toEqual({
      username: 'alice',
      uid: 1000,
      home: '/home/alice',
      shell: '/bin/bash',
    });
    expect(parsePasswdEntry('alice2:x:1000:1000::/home/alice2:/bin/bash', 'alice')).toBeNull();
    expect(parsePasswdEntry('alice:x:1000:1000::relative:/bin/bash', 'alice')).toBeNull();
    expect(parsePasswdEntry('alice:x:nope:1000::/home/alice:/bin/bash', 'alice')).toBeNull();
  });

  test('system user resolution prefers getent, falls back to passwd, fails closed', async () => {
    const getentCalls: string[][] = [];
    const viaGetent = createSystemUserResolver(
      async (argv) => {
        getentCalls.push(argv);
        return { exitCode: 0, stdout: 'alice:x:1000:1000::/home/alice:/bin/bash\n', stderr: '' };
      },
      async () => null,
    );
    await expect(viaGetent('alice')).resolves.toMatchObject({ home: '/home/alice', uid: 1000 });
    expect(getentCalls[0]?.slice(1)).toEqual(['passwd', 'alice']);

    const viaPasswd = createSystemUserResolver(
      async () => ({ exitCode: 2, stdout: '', stderr: '' }),
      async () => 'bob:x:1001:1001::/home/bob:/bin/zsh\n',
    );
    await expect(viaPasswd('bob')).resolves.toMatchObject({ home: '/home/bob' });
    await expect(viaPasswd('mallory')).resolves.toBeNull();
    await expect(viaPasswd('../alice')).resolves.toBeNull();
  });

  test('authorized_keys conversion trusts plain keys only, never options or certs', () => {
    const [, aliceData] = alicePublicKey.split(/\s+/);
    const [, bobData] = bobPublicKey.split(/\s+/);
    const converted = authorizedKeysToAllowedSigners(
      [
        '# comment',
        alicePublicKey,
        `command="id",restrict ssh-ed25519 ${bobData} restricted`,
        `from="10.0.0.0/8" ssh-ed25519 ${bobData} sourced`,
        `cert-authority ssh-ed25519 ${bobData} ca`,
        `ssh-ed25519-cert-v01@openssh.com ${bobData} cert`,
        'ssh-ed25519 not!!base64 broken',
        '',
      ].join('\n'),
      'alice',
    );
    expect(converted).toBe(
      `alice namespaces="${REMOTE_LOGIN_NAMESPACE}" ssh-ed25519 ${aliceData}\n`,
    );
  });

  test('a key granted only with authorized_keys options does not verify', async () => {
    const { service } = makeService();
    const file = path.join(aliceHome, '.ssh', 'authorized_keys');
    await writeFile(file, `command="id",restrict ${alicePublicKey}\n`, { mode: 0o600 });
    try {
      const issued = service.issue('alice');
      const signature = await sign(aliceKey, issued.challenge);
      await expectVerifyFailure(
        service.verify(issued.challengeId, signature),
        'no-authorized-keys',
      );
    } finally {
      await writeFile(file, `${alicePublicKey}\n`, { mode: 0o600 });
    }
  });
});

describe('remote-login HTTP handler', () => {
  function handler() {
    const logs: string[] = [];
    const homes: Record<string, string> = { alice: aliceHome, bob: bobHome };
    return createRemoteLoginHandler({
      audience: AUDIENCE,
      log: (line) => logs.push(line),
      resolveSystemUser: async (username) => {
        const home = homes[username];
        return home ? { username, uid: process.getuid?.() ?? 0, home, shell: '/bin/bash' } : null;
      },
    });
  }

  function post(pathname: string, body: unknown): Request {
    return new Request(`${AUDIENCE}${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  test('challenge then verify returns the verified username only', async () => {
    const handle = handler();
    const challengeReq = post('/api/remote-login/challenge', { username: 'alice' });
    const challengeRes = await handle(challengeReq, '203.0.113.1');
    expect(challengeRes?.status).toBe(200);
    expect(challengeRes?.headers.get('cache-control')).toBe('no-store');
    const issued = (await challengeRes?.json()) as {
      challengeId: string;
      challenge: string;
      expiresAt: string;
    };
    expect(Object.keys(issued).sort()).toEqual(['challenge', 'challengeId', 'expiresAt']);
    const signature = await sign(aliceKey, issued.challenge);
    const verifyRes = await handle(
      post('/api/remote-login/verify', { challengeId: issued.challengeId, signature }),
      '203.0.113.1',
    );
    expect(verifyRes?.status).toBe(200);
    expect(await verifyRes?.json()).toEqual({ username: 'alice' });
    expect(verifyRes?.headers.get('set-cookie')).toBeNull();
  });

  test('verify failures are one generic 401; replay included', async () => {
    const handle = handler();
    const unknown = await handle(
      post('/api/remote-login/verify', { challengeId: 'nope', signature: 'garbage' }),
      '203.0.113.2',
    );
    expect(unknown?.status).toBe(401);
    expect(await unknown?.json()).toEqual({ error: 'verification failed' });
  });

  test('client-asserted fields, bad usernames and non-POST are refused', async () => {
    const handle = handler();
    const asserted = await handle(
      post('/api/remote-login/challenge', { username: 'alice', publicKey: alicePublicKey }),
      '203.0.113.3',
    );
    expect(asserted?.status).toBe(400);
    const badName = await handle(
      post('/api/remote-login/challenge', { username: '../alice' }),
      '203.0.113.3',
    );
    expect(badName?.status).toBe(400);
    const get = await handle(new Request(`${AUDIENCE}/api/remote-login/challenge`), '203.0.113.3');
    expect(get?.status).toBe(405);
    const other = await handle(post('/api/auth/sign-in', {}), '203.0.113.3');
    expect(other).toBeNull();
  });

  test('per-client rate limit returns 429', async () => {
    const logs: string[] = [];
    const handle = createRemoteLoginHandler({
      audience: AUDIENCE,
      rateLimitPerMinute: 2,
      log: (line) => logs.push(line),
    });
    const first = await handle(
      post('/api/remote-login/challenge', { username: 'alice' }),
      '203.0.113.9',
    );
    const second = await handle(
      post('/api/remote-login/challenge', { username: 'alice' }),
      '203.0.113.9',
    );
    const third = await handle(
      post('/api/remote-login/challenge', { username: 'alice' }),
      '203.0.113.9',
    );
    expect(first?.status).toBe(200);
    expect(second?.status).toBe(200);
    expect(third?.status).toBe(429);
  });
});
