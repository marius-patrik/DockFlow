import { describe, expect, test } from 'bun:test';
import { activeRemoteServer } from '../../../packages/client/src/lib/remote-servers/active-remote-server';
import { buildSshLoginTarget } from '../../../packages/client/src/lib/remote-servers/build-ssh-login-target';
import { loadRemoteServerRegistry } from '../../../packages/client/src/lib/remote-servers/load-remote-server-registry';
import { moveRemoteServer } from '../../../packages/client/src/lib/remote-servers/move-remote-server';
import { newRemoteServerSession } from '../../../packages/client/src/lib/remote-servers/new-remote-server-session';
import { normalizeRemoteServerEntry } from '../../../packages/client/src/lib/remote-servers/normalize-remote-server-entry';
import { normalizeRemoteServerRegistry } from '../../../packages/client/src/lib/remote-servers/normalize-remote-server-registry';
import { planRemoteServerLogin } from '../../../packages/client/src/lib/remote-servers/plan-remote-server-login';
import { probeRemoteServer } from '../../../packages/client/src/lib/remote-servers/probe-remote-server';
import { removeRemoteServer } from '../../../packages/client/src/lib/remote-servers/remove-remote-server';
import { resolveRemoteServerEndpoints } from '../../../packages/client/src/lib/remote-servers/resolve-remote-server-endpoints';
import { saveRemoteServerRegistry } from '../../../packages/client/src/lib/remote-servers/save-remote-server-registry';
import { selectRemoteServer } from '../../../packages/client/src/lib/remote-servers/select-remote-server';
import { teardownRemoteServerSession } from '../../../packages/client/src/lib/remote-servers/teardown-remote-server-session';
import { transitionRemoteServerSession } from '../../../packages/client/src/lib/remote-servers/transition-remote-server-session';
import { upsertRemoteServer } from '../../../packages/client/src/lib/remote-servers/upsert-remote-server';

const entry = {
  id: 'mac',
  name: 'Mac',
  origin: 'https://host.example.ts.net:8443/some/path?x=1',
  authMethod: 'ssh-key',
  transport: 'tailscale',
  ssh: { hostname: 'host.example.ts.net', username: 'user', port: 22 },
};

describe('remote server registry', () => {
  test('normalises an entry and strips origin to scheme/host/port', () => {
    const parsed = normalizeRemoteServerEntry(entry);
    expect(parsed?.origin).toBe('https://host.example.ts.net:8443');
    expect(parsed?.authMethod).toBe('ssh-key');
    expect(parsed?.transport).toBe('tailscale');
    expect(parsed && buildSshLoginTarget(parsed)).toBe('user@host.example.ts.net');
  });

  test('rejects credential-bearing and non-http origins', () => {
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'https://u:p@host' })).toBeNull();
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'file:///etc/passwd' })).toBeNull();
    expect(normalizeRemoteServerEntry({ ...entry, origin: 'not a url' })).toBeNull();
  });

  test('rejects shell metacharacters in ssh targets', () => {
    const parsed = normalizeRemoteServerEntry({
      ...entry,
      ssh: { hostname: 'host; rm -rf /', username: 'user' },
    });
    expect(parsed?.ssh).toBeNull();
    const optionInjection = normalizeRemoteServerEntry({
      ...entry,
      ssh: { hostname: '-oProxyCommand=evil', username: 'user' },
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
    expect(endpoints.authUrl).toBe('https://host.example.ts.net:8443/api/auth');
    expect(endpoints.trpcUrl).toBe('https://host.example.ts.net:8443/api/trpc');
    expect(endpoints.healthUrl).toBe('https://host.example.ts.net:8443/api/health');
    expect(endpoints.terminalWsUrl).toBe('wss://host.example.ts.net:8443/api/terminal');
    expect(endpoints.watchWsUrl).toBe('wss://host.example.ts.net:8443/api/watch');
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
      { verifiedUsername: 'user' },
    );
    expect(connected.verifiedUsername).toBe('user');
    const out = transitionRemoteServerSession(connected, 'disconnected', 5);
    expect(out.verifiedUsername).toBeNull();
    expect(out.error).toBeNull();
  });

  test('login plan: direct origin vs ssh-forward argv, no stored secret', () => {
    const direct = normalizeRemoteServerEntry(entry);
    if (!direct) throw new Error('entry should parse');
    expect(planRemoteServerLogin(direct)).toEqual({
      kind: 'direct-origin',
      origin: 'https://host.example.ts.net:8443',
      sshArgv: null,
      interactive: false,
    });
    const forwarded = { ...direct, transport: 'ssh-forward' as const };
    const keyPlan = planRemoteServerLogin(forwarded, { localForwardPort: 16000 });
    expect(keyPlan?.origin).toBe('http://127.0.0.1:16000');
    expect(keyPlan?.sshArgv).toContain('BatchMode=yes');
    expect(keyPlan?.sshArgv).toContain('16000:127.0.0.1:8443');
    expect(keyPlan?.sshArgv?.at(-1)).toBe('user@host.example.ts.net');
    expect(keyPlan?.interactive).toBe(false);
    const systemPlan = planRemoteServerLogin({ ...forwarded, authMethod: 'system-login' });
    expect(systemPlan?.sshArgv?.filter((a) => a.startsWith('BatchMode'))).toEqual([]);
    expect(systemPlan?.interactive).toBe(true);
    expect(planRemoteServerLogin({ ...forwarded, ssh: null })).toBeNull();
    expect(planRemoteServerLogin(forwarded, { localForwardPort: 70000 })).toBeNull();
    const noPort = planRemoteServerLogin({ ...forwarded, origin: 'https://host.example.ts.net' });
    expect(noPort?.sshArgv).toContain('15173:127.0.0.1:443');
  });

  test('teardown is idempotent and clears identity from any status', () => {
    const errored = transitionRemoteServerSession(
      transitionRemoteServerSession(newRemoteServerSession('mac', 1), 'connecting', 2),
      'error',
      3,
      { error: 'refused' },
    );
    const down = teardownRemoteServerSession(errored, 4);
    expect(down).toEqual({
      serverId: 'mac',
      status: 'disconnected',
      verifiedUsername: null,
      error: null,
      updatedAt: 4,
    });
    expect(teardownRemoteServerSession(down, 5).status).toBe('disconnected');
  });

  test('save normalises: attached credentials never reach storage', () => {
    const backing = new Map<string, string>();
    const storage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => void backing.set(key, value),
    };
    const poisoned = {
      servers: [{ ...entry, password: 'hunter2' }],
      activeServerId: 'mac',
    } as never;
    expect(saveRemoteServerRegistry(poisoned, storage)).toBe(true);
    const stored = JSON.parse([...backing.values()][0] ?? '{}');
    expect(stored.activeServerId).toBe('mac');
    expect(stored.servers).toHaveLength(1);
    expect(Object.keys(stored.servers[0]).sort()).toEqual([
      'authMethod',
      'color',
      'icon',
      'id',
      'name',
      'origin',
      'ssh',
      'transport',
    ]);
    expect(stored.servers[0].origin).toBe('https://host.example.ts.net:8443');
  });

  test('health probe reports reachability honestly', async () => {
    const parsed = normalizeRemoteServerEntry(entry);
    if (!parsed) throw new Error('entry should parse');
    const ok = await probeRemoteServer(parsed, {
      fetchFn: async () => ({
        status: 200,
        json: async () => ({ ok: true, database: true, version: '1.2.3' }),
      }),
    });
    expect(ok).toEqual({ ok: true, status: 200, error: null, version: '1.2.3', database: true });
    const impostor = await probeRemoteServer(parsed, {
      fetchFn: async () => ({ status: 200, json: async () => ({ hello: 'world' }) }),
    });
    expect(impostor.ok).toBe(false);
    const down = await probeRemoteServer(parsed, {
      fetchFn: async () => {
        throw new Error('refused');
      },
    });
    expect(down.ok).toBe(false);
    expect(down.error).toBe('refused');
  });
});
