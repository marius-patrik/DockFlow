import { describe, expect, test } from 'bun:test';
import { normalizeRemoteServerEntry } from '../../../packages/client/src/lib/remote-servers/normalize-remote-server-entry';
import type { RemoteServerEntry } from '../../../packages/client/src/lib/remote-servers/remote-server-types';
import { buildSshBootstrapPlan } from '../../../packages/client/src/lib/remote-servers/ssh-login/build-ssh-bootstrap-plan';
import {
  classifySshLoginResult,
  type SshLoginFailureKind,
} from '../../../packages/client/src/lib/remote-servers/ssh-login/classify-ssh-login-result';
import { decideHostKeyTrust } from '../../../packages/client/src/lib/remote-servers/ssh-login/decide-host-key-trust';
import {
  DEFAULT_SSH_LOGIN_SETTINGS,
  normalizeSshLoginSettings,
} from '../../../packages/client/src/lib/remote-servers/ssh-login/ssh-login-settings';

function entry(overrides: Partial<RemoteServerEntry> = {}): RemoteServerEntry {
  const parsed = normalizeRemoteServerEntry({
    id: 'a',
    name: 'A',
    origin: 'https://a.example.net:8443',
    authMethod: 'ssh-key',
    transport: 'ssh-forward',
    ssh: { hostname: 'a.example.net', username: 'alice', port: 2222 },
  });
  if (!parsed) throw new Error('entry should parse');
  return { ...parsed, ...overrides };
}

const FP = 'SHA256:AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd';

describe('ssh login settings', () => {
  test('defaults are TOFU-ask, no agent forwarding, no secret fields', () => {
    expect(DEFAULT_SSH_LOGIN_SETTINGS.strictHostKeyChecking).toBe('ask');
    expect(DEFAULT_SSH_LOGIN_SETTINGS.forwardAgent).toBe(false);
    expect(Object.keys(DEFAULT_SSH_LOGIN_SETTINGS).filter((k) => /pass|secret/i.test(k))).toEqual(
      [],
    );
  });

  test('normalisation clamps junk and rejects secret-bearing keys', () => {
    const { settings, rejectedSecretKeys } = normalizeSshLoginSettings({
      connectTimeoutSec: 9999,
      localForwardPort: '16000',
      remotePort: 70000,
      strictHostKeyChecking: 'no',
      forwardAgent: 'yes',
      password: 'hunter2',
      passphrase: 'hunter2',
    });
    expect(settings.connectTimeoutSec).toBe(DEFAULT_SSH_LOGIN_SETTINGS.connectTimeoutSec);
    expect(settings.localForwardPort).toBe(16000);
    expect(settings.remotePort).toBeNull();
    expect(settings.strictHostKeyChecking).toBe('ask');
    expect(settings.forwardAgent).toBe(false);
    expect(rejectedSecretKeys.sort()).toEqual(['passphrase', 'password']);
    expect(settings).toEqual({ ...DEFAULT_SSH_LOGIN_SETTINGS, localForwardPort: 16000 });
    expect(normalizeSshLoginSettings('junk').settings).toEqual(DEFAULT_SSH_LOGIN_SETTINGS);
  });
});

describe('ssh bootstrap plan', () => {
  test('probe: BatchMode publickey, fixed id -un, argv only', () => {
    const result = buildSshBootstrapPlan(entry(), 'probe');
    if (!result.ok) throw new Error(result.errors.join());
    expect(result.plan.argv).toContain('BatchMode=yes');
    expect(result.plan.argv).toContain('PreferredAuthentications=publickey');
    expect(result.plan.argv).toContain('StrictHostKeyChecking=ask');
    expect(result.plan.argv).toContain('ForwardAgent=no');
    expect(result.plan.argv.slice(-3)).toEqual(['alice@a.example.net', 'id', '-un']);
    expect(result.plan.interactive).toBe(false);
    expect(result.plan.hostKeyPromptPossible).toBe(true);
    expect(result.plan.origin).toBe('https://a.example.net:8443');
  });

  test('system-login: no BatchMode, OpenSSH owns the password prompt', () => {
    const result = buildSshBootstrapPlan(entry({ authMethod: 'system-login' }), 'tunnel');
    if (!result.ok) throw new Error(result.errors.join());
    expect(result.plan.argv.filter((a) => a.startsWith('BatchMode'))).toEqual([]);
    expect(result.plan.argv).toContain(
      'PreferredAuthentications=keyboard-interactive,password,publickey',
    );
    expect(result.plan.interactive).toBe(true);
    expect(result.plan.argv).toContain('-N');
    expect(result.plan.argv).toContain('15173:127.0.0.1:8443');
    expect(result.plan.origin).toBe('http://127.0.0.1:15173');
  });

  test('adjustable settings land in argv; multiple servers stay independent', () => {
    const settings = {
      ...DEFAULT_SSH_LOGIN_SETTINGS,
      connectTimeoutSec: 3,
      localForwardPort: 17000,
      remotePort: 9000,
      identitiesOnly: true,
      strictHostKeyChecking: 'yes' as const,
    };
    const a = buildSshBootstrapPlan(entry(), 'tunnel', settings);
    const b = buildSshBootstrapPlan(
      entry({
        id: 'b',
        origin: 'http://b.local:5173',
        ssh: {
          hostname: 'b.local',
          username: 'bob',
          port: 22,
          identityFile: '~/.ssh/id b',
          proxyJump: 'jump.example.net',
          alias: null,
        },
      }),
      'tunnel',
      settings,
    );
    if (!a.ok || !b.ok) throw new Error('plans should build');
    expect(a.plan.argv).toContain('ConnectTimeout=3');
    expect(a.plan.argv).toContain('17000:127.0.0.1:9000');
    expect(a.plan.argv).toContain('IdentitiesOnly=yes');
    expect(b.plan.serverId).toBe('b');
    expect(b.plan.argv).toContain('~/.ssh/id b');
    expect(b.plan.argv).toContain('jump.example.net');
    expect(b.plan.argv.at(-1)).toBe('bob@b.local');
  });

  test('leading-dash / metacharacter injection is rejected at spawn boundary', () => {
    const base = entry();
    const ssh = base.ssh as NonNullable<RemoteServerEntry['ssh']>;
    for (const bad of [
      { ...ssh, hostname: '-oProxyCommand=evil' },
      { ...ssh, username: '-lroot' },
      { ...ssh, alias: '-oProxyCommand=evil' },
      { ...ssh, proxyJump: '-oProxyCommand=evil' },
      { ...ssh, identityFile: '-oProxyCommand=evil' },
      { ...ssh, identityFile: '/tmp/key\nProxyCommand evil' },
      { ...ssh, hostname: 'host;rm -rf /' },
    ]) {
      const result = buildSshBootstrapPlan({ ...base, ssh: bad }, 'probe');
      expect(result.ok).toBe(false);
    }
    expect(buildSshBootstrapPlan(entry({ ssh: null }), 'probe')).toEqual({
      ok: false,
      errors: ['missing-ssh-target'],
    });
    expect(
      buildSshBootstrapPlan(entry(), 'tunnel', {
        ...DEFAULT_SSH_LOGIN_SETTINGS,
        localForwardPort: 70000,
      }).ok,
    ).toBe(false);
  });
});

describe('ssh login result classification + TOFU', () => {
  test('probe success yields the server-verified username only', () => {
    expect(classifySshLoginResult({ exitCode: 0, stdout: 'alice\n', stderr: '' })).toEqual({
      status: 'ok',
      verifiedUsername: 'alice',
    });
    expect(classifySshLoginResult({ exitCode: 0, stdout: 'not a user!', stderr: '' })).toEqual({
      status: 'ok',
      verifiedUsername: null,
    });
  });

  test('host-key unknown vs mismatch, fingerprint extracted, stderr not echoed', () => {
    const unknown = classifySshLoginResult({
      exitCode: 255,
      stdout: '',
      stderr: `The authenticity of host 'a' can't be established.\nED25519 key fingerprint is ${FP}.\nHost key verification failed.`,
    });
    expect(unknown).toEqual({
      status: 'error',
      kind: 'host-key-unknown',
      fingerprint: FP,
      retryable: false,
    });
    const mismatch = classifySshLoginResult({
      exitCode: 255,
      stdout: '',
      stderr: `@@@ REMOTE HOST IDENTIFICATION HAS CHANGED! @@@\nHost key verification failed.`,
    });
    expect(mismatch.status === 'error' && mismatch.kind).toBe('host-key-mismatch');
  });

  test('auth/network/forward failures classify with retryability', () => {
    const cases: [string, SshLoginFailureKind, boolean][] = [
      ['alice@a: Permission denied (publickey).', 'auth-denied', false],
      ['bind [127.0.0.1]:15173: Address already in use', 'forward-bind-failed', true],
      ['ssh: connect to host a port 22: Connection refused', 'connection-refused', true],
      ['ssh: Could not resolve hostname a', 'dns-failed', true],
      ['ssh: connect to host a port 22: Connection timed out', 'timeout', true],
      ['something else entirely', 'unknown', false],
    ];
    for (const [stderr, kind, retryable] of cases) {
      const result = classifySshLoginResult({ exitCode: 255, stdout: '', stderr });
      expect(result.status === 'error' && result.kind).toBe(kind);
      expect(result.status === 'error' && result.retryable).toBe(retryable);
    }
  });

  test('TOFU: prompt/accept-new/strict, mismatch always rejected', () => {
    const other = 'SHA256:ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210zyxw';
    expect(
      decideHostKeyTrust({ policy: 'ask', knownFingerprint: null, presentedFingerprint: FP })
        .decision,
    ).toBe('prompt');
    expect(
      decideHostKeyTrust({
        policy: 'ask',
        knownFingerprint: null,
        presentedFingerprint: FP,
        userConfirmed: true,
      }).decision,
    ).toBe('trust-new');
    expect(
      decideHostKeyTrust({ policy: 'accept-new', knownFingerprint: null, presentedFingerprint: FP })
        .decision,
    ).toBe('trust-new');
    expect(
      decideHostKeyTrust({ policy: 'yes', knownFingerprint: null, presentedFingerprint: FP })
        .decision,
    ).toBe('reject-unknown');
    expect(
      decideHostKeyTrust({ policy: 'ask', knownFingerprint: FP, presentedFingerprint: FP })
        .decision,
    ).toBe('trust-known');
    expect(
      decideHostKeyTrust({
        policy: 'accept-new',
        knownFingerprint: FP,
        presentedFingerprint: other,
        userConfirmed: true,
      }).decision,
    ).toBe('reject-mismatch');
    expect(
      decideHostKeyTrust({ policy: 'ask', knownFingerprint: null, presentedFingerprint: 'junk' })
        .decision,
    ).toBe('reject-invalid');
  });
});
