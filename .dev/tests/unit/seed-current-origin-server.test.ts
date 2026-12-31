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

  test('native Tauri asset origins are never seeded as a server', () => {
    for (const origin of [
      'http://tauri.localhost',
      'https://tauri.localhost',
      'tauri://localhost',
    ]) {
      expect(seedCurrentOriginServer(empty, origin)).toEqual(empty);
      expect(loadRemoteServerRegistry(null, origin)).toEqual(empty);
    }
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

  test('native first run always auto-opens, even with a poisoned tauri entry', () => {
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
    for (const origin of [
      'http://tauri.localhost',
      'https://tauri.localhost',
      'tauri://localhost',
    ]) {
      expect(shouldAutoOpenServerPicker(empty, origin)).toBe(true);
      expect(shouldAutoOpenServerPicker(poisoned, origin)).toBe(true);
      expect(currentOriginServer(poisoned, origin)).toBeNull();
    }
    // A persisted real server selected on native does not auto-open.
    const paired = {
      servers: [{ ...poisoned.servers[0], id: 'local', origin: 'http://127.0.0.1:3001' }],
      activeServerId: 'local',
    };
    expect(shouldAutoOpenServerPicker(paired, 'http://tauri.localhost')).toBe(false);
  });

  test('saved servers with none selected and no current origin still auto-open', () => {
    const seeded = seedCurrentOriginServer(empty, 'https://elsewhere.example');
    expect(shouldAutoOpenServerPicker(seeded, 'https://host.example')).toBe(true);
    expect(shouldAutoOpenServerPicker(empty, 'https://host.example')).toBe(true);
    expect(currentOriginServer(seeded, 'not a url')).toBeNull();
  });
});
