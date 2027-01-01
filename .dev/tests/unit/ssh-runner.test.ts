import { describe, expect, test } from 'bun:test';
import type { SshBootstrapPlan } from '../../../plugins/remote/functions/remote-servers/ssh-login/build-ssh-bootstrap-plan';
import { createTauriSshRunner as createSplitTauriSshRunner } from '../../../plugins/remote/functions/remote-servers/ssh-login/create-tauri-ssh-runner';
import {
  forgetKnownHostKey,
  knownHostKeyFingerprint,
  loadKnownHostKeys,
  trustKnownHostKey,
} from '../../../plugins/remote/functions/remote-servers/ssh-login/known-host-keys';
import { DEFAULT_SSH_LOGIN_SETTINGS } from '../../../plugins/remote/functions/remote-servers/ssh-login/ssh-login-settings';
import {
  argvWithTrustedHostKey,
  createTauriSshRunner,
  deriveLocalForwardPort,
  tunnelFailureResult,
} from '../../../plugins/remote/functions/remote-servers/ssh-login/ssh-runner';

const FP = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
const FP2 = 'SHA256:ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcd';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    dump: () => [...map.values()].join('\n'),
    seed: (key: string, value: string) => void map.set(key, value),
  };
}

describe('TOFU known-host-key persistence', () => {
  test('trust, read back per server, forget', () => {
    const storage = memoryStorage();
    expect(trustKnownHostKey({ serverId: 'a', fingerprint: FP, target: 'u@a' }, storage, 123)).toBe(
      true,
    );
    expect(trustKnownHostKey({ serverId: 'b', fingerprint: FP2 }, storage, 124)).toBe(true);
    expect(knownHostKeyFingerprint('a', storage)).toBe(FP);
    expect(knownHostKeyFingerprint('b', storage)).toBe(FP2);
    expect(loadKnownHostKeys(storage)).toEqual([
      { serverId: 'a', fingerprint: FP, target: 'u@a', trustedAt: 123 },
      { serverId: 'b', fingerprint: FP2, target: null, trustedAt: 124 },
    ]);
    expect(forgetKnownHostKey('a', storage)).toBe(true);
    expect(knownHostKeyFingerprint('a', storage)).toBeNull();
    expect(knownHostKeyFingerprint('b', storage)).toBe(FP2);
  });

  test('a different fingerprint never silently overwrites trust', () => {
    const storage = memoryStorage();
    trustKnownHostKey({ serverId: 'a', fingerprint: FP }, storage);
    expect(trustKnownHostKey({ serverId: 'a', fingerprint: FP2 }, storage)).toBe(false);
    expect(knownHostKeyFingerprint('a', storage)).toBe(FP);
    // Same fingerprint again is idempotent; malformed is refused.
    expect(trustKnownHostKey({ serverId: 'a', fingerprint: FP }, storage)).toBe(true);
    expect(trustKnownHostKey({ serverId: 'c', fingerprint: 'SHA256:nope' }, storage)).toBe(false);
    expect(knownHostKeyFingerprint('c', storage)).toBeNull();
  });

  test('junk persisted records are dropped, no secret material kept', () => {
    const storage = memoryStorage();
    storage.seed(
      'dockflow.known-host-keys.v1',
      JSON.stringify([
        { serverId: 'a', fingerprint: FP, password: 'hunter2', trustedAt: 1 },
        { serverId: 'a', fingerprint: FP2 },
        { serverId: '', fingerprint: FP },
        { serverId: 'b', fingerprint: 'not-a-fingerprint' },
        'garbage',
        null,
      ]),
    );
    expect(loadKnownHostKeys(storage)).toEqual([
      { serverId: 'a', fingerprint: FP, target: null, trustedAt: 1 },
    ]);
    trustKnownHostKey({ serverId: 'b', fingerprint: FP2 }, storage);
    expect(JSON.parse(storage.dump())).toEqual(expect.anything());
    expect(storage.dump().split('hunter2')).toHaveLength(1);
    storage.seed('dockflow.known-host-keys.v1', '{not json');
    expect(loadKnownHostKeys(storage)).toEqual([]);
  });
});

describe('ssh runner helpers', () => {
  test('local forward port is stable per server and distinct across servers', () => {
    expect(deriveLocalForwardPort('box', 15173)).toBe(deriveLocalForwardPort('box', 15173));
    expect(deriveLocalForwardPort('box', 15173)).not.toBe(deriveLocalForwardPort('box2', 15173));
    expect(deriveLocalForwardPort('mac', 15173)).not.toBe(deriveLocalForwardPort('desktop', 15173));
    for (const id of ['a', 'b', 'server-1', 'server-2']) {
      const port = deriveLocalForwardPort(id, 15173);
      expect(port).toBeGreaterThanOrEqual(15173);
      expect(port).toBeLessThan(16173);
    }
    // Base near the ceiling falls back instead of overflowing.
    expect(deriveLocalForwardPort('box', 65500)).toBe(65500);
  });

  test('trusted argv only flips StrictHostKeyChecking to accept-new', () => {
    const argv = [
      'ssh',
      '-o',
      'StrictHostKeyChecking=ask',
      '-o',
      'BatchMode=yes',
      'u@h',
      'id',
      '-un',
    ];
    expect(argvWithTrustedHostKey(argv)).toEqual([
      'ssh',
      '-o',
      'StrictHostKeyChecking=accept-new',
      '-o',
      'BatchMode=yes',
      'u@h',
      'id',
      '-un',
    ]);
    expect(argv).toContain('StrictHostKeyChecking=ask');
  });

  test('tauri runner maps probe/tunnel/stop to native commands', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const runner = createTauriSshRunner(async (command, args) => {
      calls.push([command, args]);
      if (command === 'ssh_probe') return { exitCode: 0, stdout: 'user\n', stderr: '' };
      return null;
    });
    const plan = {
      serverId: 'box',
      kind: 'tunnel',
      argv: ['ssh', '-N', 'u@box'],
      origin: 'http://127.0.0.1:15173',
      target: 'u@box',
      authMethod: 'ssh-key',
      interactive: false,
      hostKeyPromptPossible: true,
      localForwardPort: 15173,
      remotePort: 5173,
      settings: DEFAULT_SSH_LOGIN_SETTINGS,
    } satisfies SshBootstrapPlan;
    expect(await runner.probe(plan)).toEqual({ exitCode: 0, stdout: 'user\n', stderr: '' });
    expect(await runner.startTunnel(plan)).toEqual({ serverId: 'box', localForwardPort: 15173 });
    await runner.stopTunnel('box');
    expect(calls.map(([command]) => command)).toEqual([
      'ssh_probe',
      'ssh_tunnel_start',
      'ssh_tunnel_stop',
    ]);
    expect(calls[1]![1]).toEqual({
      serverId: 'box',
      argv: ['ssh', '-N', 'u@box'],
      localForwardPort: 15173,
    });
  });

  test('tauri runner signs challenges locally, signature only', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const signature = '-----BEGIN SSH SIGNATURE-----\nU1NIU0lH\n-----END SSH SIGNATURE-----';
    const runner = createTauriSshRunner(async (command, args) => {
      calls.push([command, args]);
      return { signature };
    });
    expect(await runner.signChallenge('chal-123', '~/.ssh/work')).toBe(signature);
    expect(await runner.signChallenge('chal-123', null)).toBe(signature);
    expect(calls).toEqual([
      ['ssh_sign_challenge', { challenge: 'chal-123', identityFile: '~/.ssh/work' }],
      ['ssh_sign_challenge', { challenge: 'chal-123', identityFile: null }],
    ]);
    const broken = createTauriSshRunner(async () => ({ signature: 'not-a-signature' }));
    await expect(broken.signChallenge('chal-123', null)).rejects.toThrow('returned no signature');
    // The split runner unit (default-ssh-runner) carries the same
    // signChallenge contract as the canonical ssh-runner module.
    const split = createSplitTauriSshRunner(async () => ({ signature }));
    expect(await split.signChallenge('chal-123', null)).toBe(signature);
  });

  test('tunnel start failure carries the run result for classification', async () => {
    const runner = createTauriSshRunner(async () => ({
      exitCode: 255,
      stdout: '',
      stderr: 'Permission denied (publickey).',
    }));
    const plan = {
      serverId: 'box',
      kind: 'tunnel',
      argv: ['ssh', '-N', 'u@box'],
      origin: 'http://127.0.0.1:15173',
      target: 'u@box',
      authMethod: 'ssh-key',
      interactive: false,
      hostKeyPromptPossible: true,
      localForwardPort: 15173,
      remotePort: 5173,
      settings: DEFAULT_SSH_LOGIN_SETTINGS,
    } satisfies SshBootstrapPlan;
    const caught = await runner.startTunnel(plan).catch((error: unknown) => error);
    expect(tunnelFailureResult(caught)).toEqual({
      exitCode: 255,
      stdout: '',
      stderr: 'Permission denied (publickey).',
    });
    expect(tunnelFailureResult(new Error('boom')).stderr).toBe('boom');
  });
});
