import { describe, expect, test } from 'bun:test';
import {
  loadRemoteServerRegistry,
  REMOTE_SERVER_REGISTRY_KEY,
} from '../../src/lib/remote-servers/remote-server-store';
import { seedCurrentOriginServer } from '../../src/lib/remote-servers/seed-current-origin-server';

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
