import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import { EMPTY_REMOTE_SERVER_REGISTRY, type RemoteServerRegistry } from './remote-server-types';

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

export function loadRemoteServerRegistry(
  storage: RemoteServerStorage | null = defaultStorage(),
): RemoteServerRegistry {
  if (!storage) return EMPTY_REMOTE_SERVER_REGISTRY;
  try {
    const raw = storage.getItem(REMOTE_SERVER_REGISTRY_KEY);
    return raw ? normalizeRemoteServerRegistry(JSON.parse(raw)) : EMPTY_REMOTE_SERVER_REGISTRY;
  } catch {
    return EMPTY_REMOTE_SERVER_REGISTRY;
  }
}

export function saveRemoteServerRegistry(
  registry: RemoteServerRegistry,
  storage: RemoteServerStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(registry));
    return true;
  } catch {
    return false;
  }
}
