import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import { REMOTE_SERVER_REGISTRY_KEY, type RemoteServerStorage } from './remote-server-store';
import { defaultStorage } from './remote-server-store-default-storage';
import { seedCurrentOriginServer } from './seed-current-origin-server';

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
    return raw
      ? normalizeRemoteServerRegistry(JSON.parse(raw))
      : seedCurrentOriginServer(emptyRegistry(), origin);
  } catch {
    return emptyRegistry();
  }
}
