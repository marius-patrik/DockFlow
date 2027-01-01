import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerRegistry } from './normalize-remote-server-registry';
import { REMOTE_SERVER_REGISTRY_KEY, type RemoteServerStorage } from './remote-server-registry-key';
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

/** True when a saved registry stored the native asset origin as a server. */
function wasPoisonedByNativeSeed(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== 'object') return false;
  const servers = (parsed as { servers?: unknown }).servers;
  if (!Array.isArray(servers)) return false;
  return servers.some(
    (server) =>
      server !== null &&
      typeof server === 'object' &&
      isNativeClientOrigin((server as { origin?: unknown }).origin as string | undefined),
  );
}

export function loadRemoteServerRegistry(
  storage: RemoteServerStorage | null = defaultStorage(),
  origin: string | null = currentOrigin(),
): RemoteServerRegistry {
  if (!storage) return seedCurrentOriginServer(emptyRegistry(), origin);
  try {
    const raw = storage.getItem(REMOTE_SERVER_REGISTRY_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const normalized = normalizeRemoteServerRegistry(parsed);
      // A registry poisoned by the old native seeding (asset origin
      // stored as the only server, #1899) normalises to empty; that
      // is not the user removing every server, so reseed the local
      // server and persist the repair. A genuinely saved empty
      // registry stays empty and the startup picker opens.
      if (
        normalized.servers.length === 0 &&
        isNativeClientOrigin(origin) &&
        wasPoisonedByNativeSeed(parsed)
      ) {
        const seeded = seedCurrentOriginServer(normalized, origin);
        storage.setItem(REMOTE_SERVER_REGISTRY_KEY, JSON.stringify(seeded));
        return seeded;
      }
      return normalized;
    }
    // Seed only on first run (nothing saved yet).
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
