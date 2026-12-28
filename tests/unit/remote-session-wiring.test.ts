import { afterEach, describe, expect, test } from 'bun:test';
import {
  currentEndpointEpoch,
  endpointUrl,
  getActiveRemoteServer,
  onEndpointTeardown,
} from '../../src/lib/remote-servers/active-endpoint';
import {
  cancelPendingHostKey,
  confirmPendingHostKey,
  connectRemoteServer,
  disconnectRemoteServer,
  getRemoteSessionState,
  resetRemoteSessionForTests,
  restorePersistedRemoteServer,
} from '../../src/lib/remote-servers/connect-remote-server';
import type { RemoteServerHandshake } from '../../src/lib/remote-servers/handshake-remote-server';
import type { RemoteServerEntry } from '../../src/lib/remote-servers/remote-server-types';

const mac: RemoteServerEntry = {
  id: 'mac',
  name: 'Mac',
  origin: 'https://mac.example.ts.net:8443',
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
    username: 'patrik',
    port: 22,
    identityFile: null,
    proxyJump: null,
    alias: null,
  },
};

const okHandshake: RemoteServerHandshake = {
  ok: true,
  status: 200,
  database: true,
  version: '1.2.3',
  error: null,
};
const signedIn = async () => ({ userId: 'u1', username: 'Patrik' });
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
    expect(endpointUrl('/api/trpc')).toBe('https://mac.example.ts.net:8443/api/trpc');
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

  test('ssh-forward without a runner is honest, never fakes a tunnel', async () => {
    const state = await connectRemoteServer(sshBox, {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
    });
    expect(state).toMatchObject({ status: 'error', kind: 'ssh-bootstrap-unavailable' });
    expect(getActiveRemoteServer()).toBeNull();
  });

  test('ssh-forward with runner: TOFU prompt, confirm, forwarded origin active', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    let runs = 0;
    const deps = {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      runSshBootstrap: async (
        _plan: unknown,
        _entry: unknown,
        options: { userConfirmedFingerprint: string | null },
      ) => {
        runs += 1;
        return options.userConfirmedFingerprint === fingerprint
          ? { exitCode: 0, stdout: 'patrik\n', stderr: '' }
          : {
              exitCode: 255,
              stdout: '',
              stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
            };
      },
    };
    const prompted = await connectRemoteServer(sshBox, deps);
    expect(prompted).toMatchObject({ status: 'host-key-prompt', fingerprint });
    expect(getActiveRemoteServer()).toBeNull();
    const connected = await confirmPendingHostKey();
    expect(connected).toMatchObject({ status: 'connected', verifiedUsername: 'patrik' });
    expect(runs).toBe(2);
    expect(getActiveRemoteServer()?.origin).toBe('http://127.0.0.1:15173');
  });

  test('TOFU cancel and host-key mismatch are hard stops', async () => {
    const fingerprint = 'SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD';
    const deps = {
      handshake: async () => okHandshake,
      fetchSession: signedIn,
      runSshBootstrap: async () => ({
        exitCode: 255,
        stdout: '',
        stderr: `The authenticity of host 'box.example' can't be established.\nED25519 key fingerprint is ${fingerprint}.`,
      }),
    };
    await connectRemoteServer(sshBox, deps);
    expect(cancelPendingHostKey()).toMatchObject({ status: 'error', kind: 'host-key-rejected' });

    const mismatch = await connectRemoteServer(sshBox, {
      ...deps,
      runSshBootstrap: async () => ({
        exitCode: 255,
        stdout: '',
        stderr: '@@@ REMOTE HOST IDENTIFICATION HAS CHANGED! @@@',
      }),
    });
    expect(mismatch).toMatchObject({
      status: 'error',
      kind: 'host-key-mismatch',
      retryable: false,
    });
    expect(getActiveRemoteServer()).toBeNull();
  });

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
});
