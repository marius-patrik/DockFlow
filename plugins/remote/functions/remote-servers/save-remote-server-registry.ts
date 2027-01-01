import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import { REMOTE_SERVER_REGISTRY_KEY, type RemoteServerStorage } from './remote-server-registry-key';
import { defaultStorage } from './remote-server-store-default-storage';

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
