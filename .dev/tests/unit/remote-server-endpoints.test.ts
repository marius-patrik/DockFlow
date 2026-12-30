import { afterEach, describe, expect, test } from 'bun:test';
import { currentEndpointEpoch } from '../../../packages/client/src/lib/remote-servers/current-endpoint-epoch';
import { endpointCredentials } from '../../../packages/client/src/lib/remote-servers/endpoint-credentials';
import { endpointUrl } from '../../../packages/client/src/lib/remote-servers/endpoint-url';
import { endpointWsUrl } from '../../../packages/client/src/lib/remote-servers/endpoint-ws-url';
import { getActiveRemoteServer } from '../../../packages/client/src/lib/remote-servers/get-active-remote-server';
import { handshakeRemoteServer } from '../../../packages/client/src/lib/remote-servers/handshake-remote-server';
import { isCurrentEndpointEpoch } from '../../../packages/client/src/lib/remote-servers/is-current-endpoint-epoch';
import { onEndpointTeardown } from '../../../packages/client/src/lib/remote-servers/on-endpoint-teardown';
import type { RemoteServerEntry } from '../../../packages/client/src/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '../../../packages/client/src/lib/remote-servers/resolve-remote-server-endpoints';
import { rewriteEndpointRequest } from '../../../packages/client/src/lib/remote-servers/rewrite-endpoint-request';
import { serverCacheNamespace } from '../../../packages/client/src/lib/remote-servers/server-cache-namespace';
import { serverMirrorKey } from '../../../packages/client/src/lib/remote-servers/server-mirror-key';
import { setActiveRemoteServer } from '../../../packages/client/src/lib/remote-servers/set-active-remote-server';
import { subscribeActiveRemoteServer } from '../../../packages/client/src/lib/remote-servers/subscribe-active-remote-server';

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
const desktop: RemoteServerEntry = { ...mac, id: 'desktop', origin: 'http://192.168.1.5:5173' };

afterEach(() => {
  setActiveRemoteServer(null);
});

describe('active endpoint plumbing', () => {
  test('same-origin default keeps relative paths and legacy mirror keys', () => {
    expect(getActiveRemoteServer()).toBeNull();
    expect(endpointUrl('/api/trpc')).toBe('/api/trpc');
    expect(endpointWsUrl('/api/watch', 'https://dockflow.local')).toBe(
      'wss://dockflow.local/api/watch',
    );
    expect(endpointCredentials()).toBe('same-origin');
    expect(serverMirrorKey('dockflow.settings', 'u1')).toBe('dockflow.settings:u1');
    expect(serverCacheNamespace('u1')).toBe('same-origin:u1');
  });

  test('every endpoint derives from the active entry origin', () => {
    setActiveRemoteServer(mac);
    expect(endpointUrl('/api/trpc')).toBe('https://host.example.ts.net:8443/api/trpc');
    expect(endpointUrl('/api/pdf/file?path=a%20b')).toBe(
      'https://host.example.ts.net:8443/api/pdf/file?path=a%20b',
    );
    expect(endpointWsUrl('/api/terminal')).toBe('wss://host.example.ts.net:8443/api/terminal');
    expect(endpointWsUrl('/api/lsp/ws?server=typescript')).toBe(
      'wss://host.example.ts.net:8443/api/lsp/ws?server=typescript',
    );
    expect(endpointCredentials()).toBe('include');
    const endpoints = resolveRemoteServerEndpoints(mac);
    expect(endpoints.authUrl).toBe('https://host.example.ts.net:8443/api/auth');
    expect(endpoints.agentUrl).toBe('https://host.example.ts.net:8443/api/agent');
    expect(endpoints.acpEventsUrl).toBe('https://host.example.ts.net:8443/api/acp/events');
    expect(endpoints.apiUrl('/api/music/radio/1')).toBe(
      'https://host.example.ts.net:8443/api/music/radio/1',
    );
    setActiveRemoteServer(desktop);
    expect(endpointWsUrl('/api/watch')).toBe('ws://192.168.1.5:5173/api/watch');
  });

  test('rejects absolute and protocol-relative paths (cookie leak guard)', () => {
    setActiveRemoteServer(mac);
    expect(() => endpointUrl('https://evil.example/api/trpc')).toThrow();
    expect(() => endpointUrl('//evil.example/api/trpc')).toThrow();
    expect(() => endpointWsUrl('//evil.example/api/watch')).toThrow();
  });

  test('switch bumps epoch, runs teardown, notifies; reselect is a no-op', () => {
    const events: string[] = [];
    const offTeardown = onEndpointTeardown(() => events.push('teardown'));
    const offSubscribe = subscribeActiveRemoteServer(() => events.push('notify'));
    const start = currentEndpointEpoch();
    setActiveRemoteServer(mac);
    expect(currentEndpointEpoch()).toBe(start + 1);
    expect(isCurrentEndpointEpoch(start)).toBe(false);
    expect(events).toEqual(['teardown', 'notify']);
    setActiveRemoteServer({ ...mac });
    expect(currentEndpointEpoch()).toBe(start + 1);
    expect(events).toEqual(['teardown', 'notify']);
    setActiveRemoteServer(desktop);
    expect(currentEndpointEpoch()).toBe(start + 2);
    offTeardown();
    offSubscribe();
  });

  test('cache namespace and mirrors scope serverId+userId', () => {
    setActiveRemoteServer(mac);
    expect(serverCacheNamespace('u1')).toBe('mac:u1');
    expect(serverCacheNamespace(null)).toBe('mac:anonymous');
    expect(serverMirrorKey('dockflow.settings', 'u1')).toBe('dockflow.settings:mac:u1');
    setActiveRemoteServer(desktop);
    expect(serverMirrorKey('dockflow.settings', 'u1')).toBe('dockflow.settings:desktop:u1');
  });

  test('rewrite moves serving-origin requests only, preserving path/query', () => {
    const sameOrigin = rewriteEndpointRequest(
      'https://dockflow.local/api/auth/get-session?x=1',
      undefined,
      'https://dockflow.local',
    );
    expect(sameOrigin.input).toBe('https://dockflow.local/api/auth/get-session?x=1');
    setActiveRemoteServer(mac);
    const moved = rewriteEndpointRequest(
      'https://dockflow.local/api/auth/get-session?x=1',
      { method: 'GET' },
      'https://dockflow.local',
    );
    expect(moved.input).toBe('https://host.example.ts.net:8443/api/auth/get-session?x=1');
    expect(moved.init?.credentials).toBe('include');
    const thirdParty = rewriteEndpointRequest(
      'https://api.github.com/user',
      undefined,
      'https://dockflow.local',
    );
    expect(thirdParty.input).toBe('https://api.github.com/user');
    expect(thirdParty.init).toBeUndefined();
  });
});

describe('remote server handshake', () => {
  const respond = (status: number, body: unknown) => async () => ({
    status,
    json: async () => body,
  });

  test('healthy server without version passes by default, sends no credentials', async () => {
    let seenCredentials: string | undefined;
    const result = await handshakeRemoteServer(mac, {
      fetchFn: async (url, init) => {
        expect(url).toBe('https://host.example.ts.net:8443/api/health');
        seenCredentials = init.credentials;
        return { status: 200, json: async () => ({ ok: true, database: true }) };
      },
    });
    expect(result).toEqual({ ok: true, status: 200, database: true, version: null, error: null });
    expect(seenCredentials).toBe('omit');
  });

  test('version pinning and requirement are honoured', async () => {
    const body = { ok: true, database: true, version: '0.2.0' };
    expect((await handshakeRemoteServer(mac, { fetchFn: respond(200, body) })).version).toBe(
      '0.2.0',
    );
    expect(
      (await handshakeRemoteServer(mac, { fetchFn: respond(200, body), expectedVersion: '0.2.0' }))
        .ok,
    ).toBe(true);
    expect(
      (await handshakeRemoteServer(mac, { fetchFn: respond(200, body), expectedVersion: '0.3.0' }))
        .ok,
    ).toBe(false);
    expect(
      (
        await handshakeRemoteServer(mac, {
          fetchFn: respond(200, { ok: true, database: true }),
          requireVersion: true,
        })
      ).ok,
    ).toBe(false);
  });

  test('unhealthy, non-ok, junk and unreachable all fail honestly', async () => {
    expect(
      (await handshakeRemoteServer(mac, { fetchFn: respond(200, { ok: true, database: false }) }))
        .error,
    ).toContain('database');
    expect((await handshakeRemoteServer(mac, { fetchFn: respond(503, {}) })).status).toBe(503);
    expect((await handshakeRemoteServer(mac, { fetchFn: respond(200, 'junk') })).ok).toBe(false);
    const down = await handshakeRemoteServer(mac, {
      fetchFn: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    expect(down).toEqual({
      ok: false,
      status: null,
      database: null,
      version: null,
      error: 'ECONNREFUSED',
    });
  });
});
