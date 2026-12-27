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
