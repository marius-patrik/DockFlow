import { describe, expect, test } from 'bun:test';
import { buildSshLoginTarget } from '../../src/lib/remote-servers/build-ssh-login-target';
import { normalizeRemoteServerEntry } from '../../src/lib/remote-servers/normalize-remote-server-entry';
import { normalizeRemoteServerRegistry } from '../../src/lib/remote-servers/normalize-remote-server-registry';
import { resolveRemoteServerEndpoints } from '../../src/lib/remote-servers/resolve-remote-server-endpoints';

const entry = {
  id: 'mac',
  name: 'Mac',
  origin: 'https://mac.example.ts.net:8443/some/path?x=1',
  authMethod: 'ssh-key',
  transport: 'tailscale',
  ssh: { hostname: 'mac.example.ts.net', username: 'patrik', port: 22 },
};

describe('remote server registry', () => {
  test('normalises an entry and strips origin to scheme/host/port', () => {
    const parsed = normalizeRemoteServerEntry(entry);
    expect(parsed?.origin).toBe('https://mac.example.ts.net:8443');
    expect(parsed?.authMethod).toBe('ssh-key');
    expect(parsed?.transport).toBe('tailscale');
    expect(parsed && buildSshLoginTarget(parsed)).toBe('patrik@mac.example.ts.net');
  });

  test('rejects credential-bearing and non-http origins', () => {
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'https://u:p@host' })).toBeNull();
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'file:///etc/passwd' })).toBeNull();
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'not a url' })).toBeNull();
  });

  test('rejects shell metacharacters in ssh targets', () => {
    const parsed = normalizeRemoteServerEntry({
      ...entry,
      ssh: { hostname: 'host; rm -rf /', username: 'patrik' },
    });
    expect(parsed?.ssh).toBeNull();
    const optionInjection = normalizeRemoteServerEntry({
      ...entry,
      ssh: { hostname: '-oProxyCommand=evil', username: 'patrik' },
    });
    expect(optionInjection?.ssh).toBeNull();
  });

  test('registry starts empty: no built-in or hardcoded server', () => {
    expect(normalizeRemoteServerRegistry(null)).toEqual({ servers: [], activeServerId: null });
    expect(normalizeRemoteServerRegistry({})).toEqual({ servers: [], activeServerId: null });
    expect(normalizeRemoteServerRegistry('junk')).toEqual({ servers: [], activeServerId: null });
  });

  test('registry dedupes ids and drops a dangling active id', () => {
    const registry = normalizeRemoteServerRegistry({
      servers: [entry, entry, { junk: true }],
      activeServerId: 'missing',
    });
    expect(registry.servers).toHaveLength(1);
    expect(registry.activeServerId).toBeNull();
  });

  test('endpoints all derive from the selected server origin', () => {
    const parsed = normalizeRemoteServerEntry(entry);
    if (!parsed) throw new Error('entry should parse');
    const endpoints = resolveRemoteServerEndpoints(parsed);
    expect(endpoints.authUrl).toBe('https://mac.example.ts.net:8443/api/auth');
    expect(endpoints.trpcUrl).toBe('https://mac.example.ts.net:8443/api/trpc');
    expect(endpoints.healthUrl).toBe('https://mac.example.ts.net:8443/api/health');
    expect(endpoints.terminalWsUrl).toBe('wss://mac.example.ts.net:8443/api/terminal');
    expect(endpoints.watchWsUrl).toBe('wss://mac.example.ts.net:8443/api/watch');
  });

  test('multiple servers coexist with one active selection', () => {
    const registry = normalizeRemoteServerRegistry({
      servers: [
        entry,
        { ...entry, id: 'desktop', name: 'Desktop', origin: 'http://desktop.local:5173' },
      ],
      activeServerId: 'desktop',
    });
    expect(registry.servers.map((server) => server.id)).toEqual(['mac', 'desktop']);
    expect(registry.activeServerId).toBe('desktop');
  });
});

import { probeRemoteServer } from '../../src/lib/remote-servers/probe-remote-server';
import {
  activeRemoteServer,
  moveRemoteServer,
  removeRemoteServer,
  selectRemoteServer,
  upsertRemoteServer,
} from '../../src/lib/remote-servers/remote-server-registry-ops';
import {
  newRemoteServerSession,
  planRemoteServerLogin,
  transitionRemoteServerSession,
} from '../../src/lib/remote-servers/remote-server-session';
import {
  loadRemoteServerRegistry,
  saveRemoteServerRegistry,
} from '../../src/lib/remote-servers/remote-server-store';

describe('remote server registry ops + session', () => {
  const two = normalizeRemoteServerRegistry({
    servers: [entry, { ...entry, id: 'desktop', name: 'Desktop', origin: 'http://d.local:5173' }],
    activeServerId: 'mac',
  });

  test('upsert/remove/select/move are pure and junk-tolerant', () => {
    expect(upsertRemoteServer(two, { junk: true })).toBe(two);
    const renamed = upsertRemoteServer(two, { ...entry, name: 'Mac 2' });
    expect(renamed.servers[0]?.name).toBe('Mac 2');
    expect(two.servers[0]?.name).toBe('Mac');
    expect(selectRemoteServer(two, 'missing')).toBe(two);
    expect(activeRemoteServer(selectRemoteServer(two, 'desktop'))?.id).toBe('desktop');
    expect(removeRemoteServer(two, 'mac').activeServerId).toBeNull();
    expect(moveRemoteServer(two, 'desktop', -1).servers.map((s) => s.id)).toEqual([
      'desktop',
      'mac',
    ]);
    expect(moveRemoteServer(two, 'mac', -1)).toBe(two);
  });

  test('registry persists client-side and reloads normalised', () => {
    const backing = new Map<string, string>();
    const storage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => void backing.set(key, value),
    };
    expect(saveRemoteServerRegistry(two, storage)).toBe(true);
    expect(loadRemoteServerRegistry(storage)).toEqual(two);
    backing.set([...backing.keys()][0] as string, '{broken');
    expect(loadRemoteServerRegistry(storage)).toEqual({ servers: [], activeServerId: null });
  });

  test('session transitions are guarded; logout clears verified user', () => {
    const session = newRemoteServerSession('mac', 1);
    expect(transitionRemoteServerSession(session, 'connected', 2)).toBe(session);
    const connected = transitionRemoteServerSession(
      transitionRemoteServerSession(
        transitionRemoteServerSession(session, 'connecting', 2),
        'authenticating',
        3,
      ),
      'connected',
      4,
      { verifiedUsername: 'patrik' },
    );
    expect(connected.verifiedUsername).toBe('patrik');
    const out = transitionRemoteServerSession(connected, 'disconnected', 5);
    expect(out.verifiedUsername).toBeNull();
    expect(out.error).toBeNull();
  });

  test('login plan: direct origin vs ssh-forward argv, no stored secret', () => {
    const direct = normalizeRemoteServerEntry(entry);
    if (!direct) throw new Error('entry should parse');
    expect(planRemoteServerLogin(direct)).toEqual({
      kind: 'direct-origin',
      origin: 'https://mac.example.ts.net:8443',
      sshArgv: null,
      interactive: false,
    });
    const forwarded = { ...direct, transport: 'ssh-forward' as const };
    const keyPlan = planRemoteServerLogin(forwarded, { localForwardPort: 16000 });
    expect(keyPlan?.origin).toBe('http://127.0.0.1:16000');
    expect(keyPlan?.sshArgv).toContain('BatchMode=yes');
    expect(keyPlan?.sshArgv).toContain('16000:127.0.0.1:8443');
    expect(keyPlan?.sshArgv?.at(-1)).toBe('patrik@mac.example.ts.net');
    expect(keyPlan?.interactive).toBe(false);
    const systemPlan = planRemoteServerLogin({ ...forwarded, authMethod: 'system-login' });
    expect(systemPlan?.sshArgv).not.toContain('BatchMode=yes');
    expect(systemPlan?.interactive).toBe(true);
    expect(planRemoteServerLogin({ ...forwarded, ssh: null })).toBeNull();
  });

  test('health probe reports reachability honestly', async () => {
    const parsed = normalizeRemoteServerEntry(entry);
    if (!parsed) throw new Error('entry should parse');
    const ok = await probeRemoteServer(parsed, { fetchFn: async () => ({ status: 200 }) });
    expect(ok).toEqual({ ok: true, status: 200, error: null });
    const down = await probeRemoteServer(parsed, {
      fetchFn: async () => {
        throw new Error('refused');
      },
    });
    expect(down.ok).toBe(false);
    expect(down.error).toBe('refused');
  });
});
