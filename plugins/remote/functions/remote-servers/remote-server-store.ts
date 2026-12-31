import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import { seedCurrentOriginServer } from './seed-current-origin-server';

/**
 * Client-side persistence for the server registry. The registry is
 * client-owned (it must exist before any server is reachable), so it
 * lives in local storage, never on a server. Storage is injectable
 * for tests and for the Tauri shell's own store later. No credential
 * is ever persisted: entries carry no password/passphrase by type.
 */
export const REMOTE_SERVER_REGISTRY_KEY = 'dockflow.remote-servers.v1';

export interface RemoteServerStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): RemoteServerStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open remote server storage',
      error,
      'private-mode storage refusal leaves the registry in-memory only',
    );
    return null;
  }
}

function emptyRegistry(): RemoteServerRegistry {
  // Fresh copy: callers must never mutate the shared constant.
  return { servers: [], activeServerId: null };
}

function currentOrigin(): string | null {
  try {
    return typeof location === 'undefined' ? null : location.origin;
  } catch (error) {
    ignoreCaughtError(
      'read current origin',
      error,
      'an unavailable location reads as no current origin',
    );
    return null;
  }
}

export function loadRemoteServerRegistry(
  storage: RemoteServerStorage | null = defaultStorage(),
  origin: string | null = currentOrigin(),
): RemoteServerRegistry {
  if (!storage) return seedCurrentOriginServer(emptyRegistry(), origin);
  try {
    const raw = storage.getItem(REMOTE_SERVER_REGISTRY_KEY);
    // Seed only on first run (nothing saved yet): a saved empty
    // registry means the user removed every server on purpose.
    if (raw) return normalizeRemoteServerRegistry(JSON.parse(raw));
    const seeded = seedCurrentOriginServer(emptyRegistry(), origin);
    // Persist the first-run seed: pairing is configurable registry
    // data, and a native local-server seed must survive relaunch
    // instead of being re-derived (or lost) every load.
    if (seeded.servers.length > 0) {
      storage.setItem(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(seeded));
    }
    return seeded;
  } catch {
    return emptyRegistry();
  }
}

export function saveRemoteServerRegistry(
  registry: RemoteServerRegistry,
  storage: RemoteServerStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    // Normalise on the way out too: unknown keys (above all any
    // credential a caller attached by cast) never reach storage.
    storage.setItem(
      REMOTE_SERVER_REGISTRY_KEY,
      JSON.stringify(normalizeRemoteServerRegistry(registry)),
    );
    return true;
  } catch (error) {
    ignoreCaughtError(
      'save remote server registry',
      error,
      'the caller receives false and the registry stays in memory',
    );
    return false;
  }
}
