import { afterEach, describe, expect, test } from 'bun:test';
import {
  currentEndpointEpoch,
  endpointUrl,
  getActiveRemoteServer,
  onEndpointTeardown,
} from '../../../packages/lib/src/remote-servers/active-endpoint';
import type { RemoteServerEntry } from '../../../packages/lib/src/remote-servers/remote-server-types';
import { cancelPendingHostKey } from '../../../plugins/remote/functions/remote-servers/cancel-pending-host-key';
import { confirmPendingHostKey } from '../../../plugins/remote/functions/remote-servers/confirm-pending-host-key';
import { connectRemoteServer } from '../../../plugins/remote/functions/remote-servers/connect-remote-server';
import { disconnectRemoteServer } from '../../../plugins/remote/functions/remote-servers/disconnect-remote-server';
import { getRemoteSessionState } from '../../../plugins/remote/functions/remote-servers/get-remote-session-state';
import type { RemoteServerHandshake } from '../../../plugins/remote/functions/remote-servers/handshake-remote-server';
import { initializePersistedRemoteEndpoint } from '../../../plugins/remote/functions/remote-servers/initialize-persisted-remote-endpoint';
import { recheckRemoteSession } from '../../../plugins/remote/functions/remote-servers/recheck-remote-session';
import { resetRemoteSessionForTests } from '../../../plugins/remote/functions/remote-servers/reset-remote-session-for-tests';
import { restorePersistedRemoteServer } from '../../../plugins/remote/functions/remote-servers/restore-persisted-remote-server';
import { seedCurrentOriginServer } from '../../../plugins/remote/functions/remote-servers/seed-current-origin-server';
import type { SshBootstrapPlan } from '../../../plugins/remote/functions/remote-servers/ssh-login/build-ssh-bootstrap-plan';
import { DEFAULT_SSH_LOGIN_SETTINGS } from '../../../plugins/remote/functions/remote-servers/ssh-login/ssh-login-settings';
import {
  deriveLocalForwardPort,
  type SshRunner,
} from '../../../plugins/remote/functions/remote-servers/ssh-login/ssh-runner';

const mac: RemoteServerEntry = {
  id: 'mac',
  name: 'Mac',
  origin: 'https://host.example.ts.net:8443',
  authMethod: 'ssh-key',
  transport: 'tailscale',
  ssh: null,
  color: null,
  icon: null,
};
const sshBox: RemoteServerEntry = {
  ...mac,
  id: 'box',
  name: 'Box',
  origin: 'http://127.0.0.1:5173',
  transport: 'ssh-forward',
  ssh: {
    hostname: 'box.example',
    username: 'user',
    port: 22,
    identityFile: null,
    proxyJump: null,
    alias: null,
  },
};

const sshBox2: RemoteServerEntry = {
  ...sshBox,
  id: 'box2',
  name: 'Box 2',
  ssh: {
    hostname: 'box2.example',
    username: 'user',
    port: 22,
    identityFile: null,
    proxyJump: null,
    alias: null,
  },
};

/** Recording fake runner: probe succeeds unless overridden. */
function fakeRunner(
  probe?: (plan: SshBootstrapPlan) => { exitCode: number; stdout: string; stderr: string },
) {
  const events: string[] = [];
  const runner: SshRunner = {
    probe: async (plan) => {
      events.push(`probe:${plan.serverId}`);
      return probe?.(plan) ?? { exitCode: 0, stdout: 'user\n', stderr: '' };
    },
    startTunnel: async (plan) => {
      events.push(`tunnel-start:${plan.serverId}:${plan.localForwardPort}`);
      return { serverId: plan.serverId, localForwardPort: plan.localForwardPort ?? 0 };
    },
    stopTunnel: async (serverId) => {
      events.push(`tunnel-stop:${serverId}`);
    },
    signChallenge: async (_challenge, identityFile) => {
      events.push(`sign:${identityFile}`);
      return '-----BEGIN SSH SIGNATURE-----\nU1NIU0lH\n-----END SSH SIGNATURE-----';
    },
  };
  return { runner, events };
}

const okHandshake: RemoteServerHandshake = {
  ok: true,
  status: 200,
  database: true,
  version: '1.2.3',
  error: null,
};
const signedIn = async () => ({ userId: 'u1', username: 'User' });
const signedOut = async () => null;

afterEach(() => resetRemoteSessionForTests());

describe('session wiring', () => {
  test('handshake ok + session -> connected, endpoint moved, teardown fired', async () => {
    let teardowns = 0;
    const off = onEndpointTeardown(() => {
      teardowns += 1;
    });
    const epochBefore = currentEndpointEpoch();
    const state = await connectRemoteServer(mac, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
    });
    off();
    expect(state.status).toBe('connected');
    expect(getActiveRemoteServer()?.id).toBe('mac');
    expect(endpointUrl('/api/trpc')).toBe('https://host.example.ts.net:8443/api/trpc');
    expect(currentEndpointEpoch()).toBe(epochBefore + 1);
    expect(teardowns).toBe(1);
  });

  test('handshake ok + no session -> needs-auth, endpoint still moved for login', async () => {
    const state = await connectRemoteServer(mac, {
      handshake: async () => okHandshake,
      fetchSession: signedOut,
    });
    expect(state).toMatchObject({ status: 'needs-auth', serverId: 'mac', version: '1.2.3' });
    expect(getActiveRemoteServer()?.id).toBe('mac');
  });

  test('unreachable / not-dockflow / unhealthy never move the endpoint', async () => {
    const cases: [RemoteServerHandshake, string][] = [
      [
        { ok: false, status: null, database: null, version: null, error: 'fetch failed' },
        'unreachable',
      ],
      [
        {
          ok: false,
          status: 200,
          database: null,
          version: null,
          error: 'Server did not report ok',
        },
        'not-dockflow',
      ],
      [
        {
          ok: false,
          status: 200,
          database: false,
          version: null,
          error: 'Server database is unhealthy',
        },
        'unhealthy',
      ],
    ];
    for (const [handshake, kind] of cases) {
      const state = await connectRemoteServer(mac, {
        handshake: async () => handshake,
        fetchSession: signedIn,
      });
      expect(state).toMatchObject({ status: 'error', kind });
      expect(getActiveRemoteServer()).toBeNull();
    }
  });

  test('session check failure after good handshake does not switch', async () => {
    const state = await connectRemoteServer(mac, {
      handshake: async () => okHandshake,
      fetchSession: async () => {
        throw new Error('CORS blocked');
      },
    });
    expect(state).toMatchObject({ status: 'error', kind: 'unreachable', retryable: true });
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('stale attempt cannot overwrite a newer disconnect', async () => {
    let release: (value: RemoteServerHandshake) => void = () => {};
    const pending = connectRemoteServer(mac, {
      handshake: () => new Promise((resolve) => (release = resolve)),
      fetchSession: signedIn,
    });
    disconnectRemoteServer();
    release(okHandshake);
    await pending;
    expect(getRemoteSessionState().status).toBe('same-origin');
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('disconnect returns to same-origin with epoch bump', async () => {
    await connectRemoteServer(mac, { handshake: async () => okHandshake, fetchSession: signedIn });
    const epoch = currentEndpointEpoch();
    expect(disconnectRemoteServer().status).toBe('same-origin');
    expect(getActiveRemoteServer()).toBeNull();
    expect(endpointUrl('/api/trpc')).toBe('/api/trpc');
    expect(currentEndpointEpoch()).toBe(epoch + 1);
  });
});

describe('ssh host shell', () => {
  test('ssh-forward without a runner is honest, never fakes a tunnel', async () => {
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: null,
    });
    expect(state).toMatchObject({ status: 'error', kind: 'ssh-bootstrap-unavailable' });
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('ssh-forward with runner: TOFU prompt, confirm, trust persisted, tunnel active', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    const trusted: string[] = [];
    const { runner, events } = fakeRunner((plan) =>
      plan.argv.includes('StrictHostKeyChecking=accept-new')
        ? { exitCode: 0, stdout: 'user\n', stderr: '' }
        : {
            exitCode: 255,
            stdout: '',
            stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
          },
    );
    const deps = {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: runner,
      knownHostKeyFingerprint: () => null,
      trustHostKey: (_entry: RemoteServerEntry, fp: string) => trusted.push(fp),
    };
    const prompted = await connectRemoteServer(sshBox, deps);
    expect(prompted).toMatchObject({ status: 'host-key-prompt', fingerprint });
    expect(getActiveRemoteServer()).toBeNull();
    expect(events).toEqual(['probe:box']);
    const connected = await confirmPendingHostKey();
    expect(connected).toMatchObject({ status: 'connected', verifiedUsername: 'user' });
    expect(trusted).toEqual([fingerprint]);
    expect(getActiveRemoteServer()?.origin).toBe(
      `http://127.0.0.1:${deriveLocalForwardPort('box', 15173)}`,
    );
    expect(events).toEqual([
      'probe:box',
      'probe:box',
      `tunnel-start:box:${deriveLocalForwardPort('box', 15173)}`,
    ]);
  });

  test('persisted fingerprint mismatch is a hard stop, never a prompt', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    const { runner, events } = fakeRunner(() => ({
      exitCode: 255,
      stdout: '',
      stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
    }));
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: runner,
      knownHostKeyFingerprint: () => 'SHA256:ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcd',
      trustHostKey: () => {
        throw new Error('must not trust a mismatched key');
      },
    });
    expect(state).toMatchObject({ status: 'error', kind: 'host-key-mismatch', retryable: false });
    expect(events).toEqual(['probe:box']);
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('accept-new policy trusts first-seen key without a prompt and persists it', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    const trusted: string[] = [];
    const { runner } = fakeRunner((plan) =>
      plan.argv.includes('StrictHostKeyChecking=accept-new')
        ? { exitCode: 0, stdout: 'user\n', stderr: '' }
        : {
            exitCode: 255,
            stdout: '',
            stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
          },
    );
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: runner,
      sshSettings: { ...DEFAULT_SSH_LOGIN_SETTINGS, strictHostKeyChecking: 'accept-new' },
      knownHostKeyFingerprint: () => null,
      trustHostKey: (_entry: RemoteServerEntry, fp: string) => trusted.push(fp),
    });
    expect(state.status).toBe('connected');
    expect(trusted).toEqual([fingerprint]);
  });

  test('TOFU cancel and host-key mismatch are hard stops', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    const unknown = fakeRunner(() => ({
      exitCode: 255,
      stdout: '',
      stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
    }));
    const deps = {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: unknown.runner,
      knownHostKeyFingerprint: () => null,
    };
    await connectRemoteServer(sshBox, deps);
    expect(cancelPendingHostKey()).toMatchObject({ status: 'error', kind: 'host-key-rejected' });
    expect(unknown.events).toEqual(['probe:box']);

    const changed = fakeRunner(() => ({
      exitCode: 255,
      stdout: '',
      stderr: '@@@ REMOTE HOST IDENTIFICATION HAS CHANGED! @@@',
    }));
    const mismatch = await connectRemoteServer(sshBox, { ...deps, sshRunner: changed.runner });
    expect(mismatch).toMatchObject({
      status: 'error',
      kind: 'host-key-mismatch',
      retryable: false,
    });
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('two servers: switch retires old tunnel only after new one proves out', async () => {
    const { runner, events } = fakeRunner();
    const deps = { handshake: async () => okHandshake, fetchSession: signedIn, sshRunner: runner };
    expect((await connectRemoteServer(sshBox, deps)).status).toBe('connected');
    expect((await connectRemoteServer(sshBox2, deps)).status).toBe('connected');
    expect(getActiveRemoteServer()?.id).toBe('box2');
    // Distinct local ports let both tunnels coexist during the switch.
    expect(deriveLocalForwardPort('box', 15173)).not.toBe(deriveLocalForwardPort('box2', 15173));
    expect(events).toEqual([
      'probe:box',
      `tunnel-start:box:${deriveLocalForwardPort('box', 15173)}`,
      'probe:box2',
      `tunnel-start:box2:${deriveLocalForwardPort('box2', 15173)}`,
      'tunnel-stop:box',
    ]);

    // Failed switch back: candidate tunnel torn down, box2 stays live.
    const failed = await connectRemoteServer(sshBox, {
      ...deps,
      handshake: async () => ({ ...okHandshake, ok: false, status: null, error: 'down' }),
    });
    expect(failed).toMatchObject({ status: 'error', kind: 'unreachable' });
    expect(getActiveRemoteServer()?.id).toBe('box2');
    expect(events.slice(-3)).toEqual([
      'probe:box',
      `tunnel-start:box:${deriveLocalForwardPort('box', 15173)}`,
      'tunnel-stop:box',
    ]);

    disconnectRemoteServer();
    await Promise.resolve();
    expect(events.at(-1)).toBe('tunnel-stop:box2');
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('needs-auth keeps the tunnel; recheck flips to connected after sign-in', async () => {
    const { runner, events } = fakeRunner();
    let session: { userId: string; username: string } | null = null;
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: async () => session,
      sshRunner: runner,
      challengeLogin: async () => {
        throw new Error('signature does not match');
      },
    });
    expect(state).toMatchObject({
      status: 'needs-auth',
      serverId: 'box',
      verifiedUsername: 'user',
      challengeIdentity: null,
      challengeLoginError: 'signature does not match',
      origin: `http://127.0.0.1:${deriveLocalForwardPort('box', 15173)}`,
    });
    expect(events.filter((e) => e === 'tunnel-stop:box')).toEqual([]);
    expect((await recheckRemoteSession()).status).toBe('needs-auth');
    session = { userId: 'u1', username: 'User' };
    expect(await recheckRemoteSession()).toMatchObject({
      status: 'connected',
      verifiedUsername: 'user',
    });
    expect(events.filter((e) => e === 'tunnel-stop:box')).toEqual([]);
  });

  test('needs-auth + verified probe: challenge signed locally -> connected', async () => {
    const { runner, events } = fakeRunner();
    let session: { userId: string; username: string } | null = null;
    const boxWithIdentity: RemoteServerEntry = {
      ...sshBox,
      ssh: { ...sshBox.ssh!, identityFile: '~/.ssh/work' },
    };
    const state = await connectRemoteServer(boxWithIdentity, {
      handshake: async () => okHandshake,
      fetchSession: async () => session,
      sshRunner: runner,
      challengeLogin: async ({ username, sign }) => {
        expect(username).toBe('user');
        const signature = await sign('chal-123');
        expect(signature).toContain('BEGIN SSH SIGNATURE');
        session = { userId: 'u1', username: 'User' };
        return { verifiedIdentity: 'user', user: { userId: 'u1', username: 'User' } };
      },
    });
    expect(state).toMatchObject({
      status: 'connected',
      verifiedUsername: 'user',
      challengeIdentity: 'user',
      userId: 'u1',
    });
    // Signed with the entry's configured identity file.
    expect(events).toContain('sign:~/.ssh/work');
    expect(events.filter((e) => e.startsWith('tunnel-stop'))).toEqual([]);
  });

  test('ssh-key needs-auth without a local signer is honestly unavailable', async () => {
    const state = await connectRemoteServer(mac, {
      handshake: async () => okHandshake,
      fetchSession: signedOut,
    });
    expect(state).toMatchObject({ status: 'needs-auth', challengeIdentity: null });
    expect(state.status === 'needs-auth' ? state.challengeLoginError : null).toContain(
      'desktop shell',
    );
  });

  test('auth-denied probe never starts a tunnel and never asks for a password', async () => {
    const { runner, events } = fakeRunner(() => ({
      exitCode: 255,
      stdout: '',
      stderr: 'user@host.example: Permission denied (publickey).',
    }));
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      sshRunner: runner,
    });
    expect(state).toMatchObject({ status: 'error', kind: 'auth-denied', retryable: false });
    expect(events).toEqual(['probe:box']);
    expect(getActiveRemoteServer()).toBeNull();
  });
});

describe('session restore', () => {
  test('restore reconnects persisted selection once; failure keeps same-origin', async () => {
    const registry = { servers: [mac], activeServerId: 'mac' };
    const state = await restorePersistedRemoteServer(
      { handshake: async () => okHandshake, fetchSession: signedIn },
      registry,
    );
    expect(state.status).toBe('connected');
    // Second call is a no-op even with a failing handshake.
    const again = await restorePersistedRemoteServer(
      {
        handshake: async () => ({ ...okHandshake, ok: false, status: null, error: 'down' }),
        fetchSession: signedIn,
      },
      registry,
    );
    expect(again.status).toBe('connected');
  });

  test('native first run: seeded local server restores to needs-auth in the dialog store (#1915)', async () => {
    // First run in the native shell seeds the local server active and
    // endpoints initialize from it before first render; restore must
    // still connect so the paired-but-signed-out state reaches the
    // one session store the needs-auth dialog subscribes to.
    const registry = seedCurrentOriginServer(
      { servers: [], activeServerId: null },
      'http://tauri.localhost',
    );
    expect(initializePersistedRemoteEndpoint(registry, 'http://tauri.localhost')?.id).toBe(
      'local-server',
    );
    const state = await restorePersistedRemoteServer(
      {
        handshake: async () => okHandshake,
        fetchSession: signedOut,
        currentOrigin: 'http://tauri.localhost',
      },
      registry,
    );
    expect(state).toMatchObject({
      status: 'needs-auth',
      serverId: 'local-server',
      origin: 'http://127.0.0.1:3001',
    });
    expect(getRemoteSessionState()).toMatchObject({
      status: 'needs-auth',
      serverId: 'local-server',
    });
    expect(getActiveRemoteServer()?.origin).toBe('http://127.0.0.1:3001');
  });

  test('native first run: unreachable local server restores to a visible error (#1915)', async () => {
    const registry = seedCurrentOriginServer(
      { servers: [], activeServerId: null },
      'http://tauri.localhost',
    );
    initializePersistedRemoteEndpoint(registry, 'http://tauri.localhost');
    const state = await restorePersistedRemoteServer(
      {
        handshake: async () => ({
          ok: false,
          status: null,
          database: null,
          version: null,
          error: 'fetch failed',
        }),
        fetchSession: signedOut,
        currentOrigin: 'http://tauri.localhost',
      },
      registry,
    );
    expect(state).toMatchObject({ status: 'error', kind: 'unreachable', serverId: 'local-server' });
    expect(getRemoteSessionState()).toMatchObject({ status: 'error', kind: 'unreachable' });
    // Endpoint stays on the persisted local server, never back on the
    // native asset origin.
    expect(getActiveRemoteServer()?.origin).toBe('http://127.0.0.1:3001');
  });

  test('restore never connects to the seeded current-origin entry', async () => {
    const registry = {
      servers: [{ ...mac, id: 'current-origin', origin: 'http://127.0.0.1:5173' }],
      activeServerId: 'current-origin',
    };
    const state = await restorePersistedRemoteServer(
      {
        handshake: async () => okHandshake,
        fetchSession: async () => null,
        currentOrigin: 'http://127.0.0.1:5173',
      },
      registry,
    );
    expect(state.status).toBe('same-origin');
    expect(getActiveRemoteServer()).toBeNull();
  });
});
