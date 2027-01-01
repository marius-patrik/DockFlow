import { describe, expect, test } from 'bun:test';
import {
  loadRemoteServerRegistry,
  REMOTE_SERVER_REGISTRY_KEY,
} from '../../../plugins/remote/functions/remote-servers/remote-server-store';
import { seedCurrentOriginServer } from '../../../plugins/remote/functions/remote-servers/seed-current-origin-server';

const empty = { servers: [], activeServerId: null };

describe('seedCurrentOriginServer', () => {
  test('seeds the serving origin, tailscale transport for ts.net', () => {
    const seeded = seedCurrentOriginServer(empty, 'https://desktop.example.ts.net:8443');
    expect(seeded.activeServerId).toBeNull(); // seeded, not activated: no needs-auth trap
    expect(seeded.servers[0]).toMatchObject({
      name: 'desktop.example.ts.net',
      origin: 'https://desktop.example.ts.net:8443',
      transport: 'tailscale',
    });
  });

  test('direct transport elsewhere, junk origins ignored', () => {
    expect(seedCurrentOriginServer(empty, 'http://127.0.0.1:5173').servers[0]?.transport).toBe(
      'direct',
    );
    expect(seedCurrentOriginServer(empty, 'not a url')).toEqual(empty);
    expect(seedCurrentOriginServer(empty, 'file:///tmp/x')).toEqual(empty);
    expect(seedCurrentOriginServer(empty, null)).toEqual(empty);
  });

  test('native shell seeds local server active, never tauri.localhost', () => {
    const seeded = seedCurrentOriginServer(empty, 'http://tauri.localhost');
    expect(seeded.activeServerId).toBe('local-server');
    expect(seeded.servers[0]).toMatchObject({
      name: 'Local server',
      origin: 'http://127.0.0.1:3001',
      transport: 'direct',
    });
    expect(shouldAutoOpenServerPicker(seeded, 'http://tauri.localhost')).toBe(false);
  });

  test('every native asset origin seeds local active, never itself (#1899)', () => {
    for (const origin of [
      'http://tauri.localhost',
      'https://tauri.localhost',
      'tauri://localhost',
    ]) {
      const seeded = seedCurrentOriginServer(empty, origin);
      expect(seeded.activeServerId).toBe('local-server');
      expect(seeded.servers.map((server) => server.origin)).toEqual(['http://127.0.0.1:3001']);
      expect(currentOriginServer(seeded, origin)).toBeNull();
    }
    // No paired server in the native shell: picker auto-opens.
    expect(shouldAutoOpenServerPicker(empty, 'http://tauri.localhost')).toBe(true);
    expect(shouldAutoOpenServerPicker(empty, 'tauri://localhost')).toBe(true);
  });

  test('poisoned registry (asset origin stored as server) recovers to local seed', () => {
    const poisoned = {
      servers: [
        {
          id: 'current-origin',
          name: 'tauri.localhost',
          origin: 'http://tauri.localhost',
          authMethod: 'system-login' as const,
          transport: 'direct' as const,
          ssh: null,
          color: null,
          icon: null,
        },
      ],
      activeServerId: null,
    };
    const recovered = seedCurrentOriginServer(poisoned, 'http://tauri.localhost');
    expect(recovered.activeServerId).toBe('local-server');
    expect(recovered.servers.map((server) => server.origin)).toEqual(['http://127.0.0.1:3001']);
    expect(shouldAutoOpenServerPicker(poisoned, 'http://tauri.localhost')).toBe(true);
    expect(currentOriginServer(poisoned, 'http://tauri.localhost')).toBeNull();
    expect(
      initializePersistedRemoteEndpoint(
        { ...poisoned, activeServerId: 'current-origin' },
        'http://tauri.localhost',
      ),
    ).toBeNull();
    // Persisted poisoned registry: load reseeds + persists the repair,
    // while a genuinely saved empty registry stays empty (picker).
    const store = new Map<string, string>([[REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(poisoned)]]);
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const loaded = loadRemoteServerRegistry(storage, 'http://tauri.localhost');
    expect(loaded.activeServerId).toBe('local-server');
    expect(loaded.servers.map((server) => server.origin)).toEqual(['http://127.0.0.1:3001']);
    expect(JSON.parse(store.get(REMOTE_SERVER_REGISTRY_KEY) ?? 'null')).toEqual(loaded);
    store.set(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(empty));
    expect(loadRemoteServerRegistry(storage, 'http://tauri.localhost')).toEqual(empty);
  });

  test('never seeds over an existing registry', () => {
    const existing = seedCurrentOriginServer(empty, 'https://a.example');
    expect(seedCurrentOriginServer(existing, 'https://b.example')).toBe(existing);
  });

  test('load seeds first run only, saved empty stays empty', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(loadRemoteServerRegistry(storage, 'https://host.example').servers).toHaveLength(1);
    expect(store.get(REMOTE_SERVER_REGISTRY_KEY)).toContain('host.example');
    store.set(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(empty));
    expect(loadRemoteServerRegistry(storage, 'https://host.example')).toEqual(empty);
  });
});

import { currentOriginServer } from '../../../plugins/remote/functions/remote-servers/current-origin-server';
import { shouldAutoOpenServerPicker } from '../../../plugins/remote/functions/remote-servers/should-auto-open-server-picker';

describe('startup picker auto-open', () => {
  test('seeded current origin never auto-opens, status entry resolves', () => {
    const seeded = seedCurrentOriginServer(empty, 'https://desktop.example.ts.net:8443');
    expect(shouldAutoOpenServerPicker(seeded, 'https://desktop.example.ts.net:8443')).toBe(false);
    expect(currentOriginServer(seeded, 'https://desktop.example.ts.net:8443')?.name).toBe(
      'desktop.example.ts.net',
    );
  });

  test('selected current origin and any active server never auto-open', () => {
    const seeded = seedCurrentOriginServer(empty, 'https://host.example');
    const selected = { ...seeded, activeServerId: 'current-origin' };
    expect(shouldAutoOpenServerPicker(selected, 'https://host.example')).toBe(false);
    expect(shouldAutoOpenServerPicker(selected, 'https://other.example')).toBe(false);
  });

  test('saved servers with none selected and no current origin still auto-open', () => {
    const seeded = seedCurrentOriginServer(empty, 'https://elsewhere.example');
    expect(shouldAutoOpenServerPicker(seeded, 'https://host.example')).toBe(true);
    expect(shouldAutoOpenServerPicker(empty, 'https://host.example')).toBe(true);
    expect(currentOriginServer(seeded, 'not a url')).toBeNull();
  });
});

import {
  endpointUrl as libEndpointUrl,
  setActiveRemoteServer as libSetActive,
} from '../../../packages/lib/src/remote-servers/active-endpoint';
import { endpointUrl as pluginEndpointUrl } from '../../../plugins/remote/functions/remote-servers/endpoint-url';
import { getActiveRemoteServer as pluginGetActive } from '../../../plugins/remote/functions/remote-servers/get-active-remote-server';
import { initializePersistedRemoteEndpoint } from '../../../plugins/remote/functions/remote-servers/initialize-persisted-remote-endpoint';

describe('persisted endpoint initialization', () => {
  test('native local seed points lib and plugin endpoints at local server synchronously', () => {
    const seeded = seedCurrentOriginServer(empty, 'http://tauri.localhost');
    expect(initializePersistedRemoteEndpoint(seeded, 'http://tauri.localhost')?.id).toBe(
      'local-server',
    );
    expect(pluginGetActive()?.origin).toBe('http://127.0.0.1:3001');
    expect(libEndpointUrl('/api/trpc')).toBe('http://127.0.0.1:3001/api/trpc');
    expect(pluginEndpointUrl('/api/trpc')).toBe('http://127.0.0.1:3001/api/trpc');
    libSetActive(null);
  });

  test('current-origin and ssh-forward entries do not move endpoint synchronously', () => {
    const current = {
      ...seedCurrentOriginServer(empty, 'https://host.example'),
      activeServerId: 'current-origin',
    };
    expect(initializePersistedRemoteEndpoint(current, 'https://host.example')).toBeNull();
    const ssh = {
      servers: [
        {
          id: 'ssh',
          name: 'SSH',
          origin: 'http://127.0.0.1:41000',
          authMethod: 'ssh-key' as const,
          transport: 'ssh-forward' as const,
          ssh: null,
          color: null,
          icon: null,
        },
      ],
      activeServerId: 'ssh',
    };
    expect(initializePersistedRemoteEndpoint(ssh, 'http://tauri.localhost')).toBeNull();
    expect(pluginGetActive()).toBeNull();
  });
});
