import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import type { RemoteServerRegistry } from './remote-server-types';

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
  } catch {
    return null;
  }
}

function emptyRegistry(): RemoteServerRegistry {
  // Fresh copy: callers must never mutate the shared constant.
  return { servers: [], activeServerId: null };
}

export function loadRemoteServerRegistry(
  storage: RemoteServerStorage | null = defaultStorage(),
): RemoteServerRegistry {
  if (!storage) return emptyRegistry();
  try {
    const raw = storage.getItem(REMOTE_SERVER_REGISTRY_KEY);
    return raw ? normalizeRemoteServerRegistry(JSON.parse(raw)) : emptyRegistry();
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
  } catch {
    return false;
  }
}
import { EMPTY_REMOTE_SERVER_REGISTRY, type RemoteServerRegistry } from './remote-server-types';
  if (!storage) return EMPTY_REMOTE_SERVER_REGISTRY;
    return raw ? normalizeRemoteServerRegistry(JSON.parse(raw)) : EMPTY_REMOTE_SERVER_REGISTRY;
    return EMPTY_REMOTE_SERVER_REGISTRY;
    storage.setItem(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(registry));
