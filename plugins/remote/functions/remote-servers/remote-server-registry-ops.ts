import {
  MAX_REMOTE_SERVERS,
  type RemoteServerEntry,
  type RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerEntry } from './normalize-remote-server-entry';

/**
 * Pure registry mutations. Every op returns a new registry; the
 * input is never mutated, so the store/UI can diff and persist.
 * Entries are re-normalised at this boundary: junk never lands.
 */
export function upsertRemoteServer(
  registry: RemoteServerRegistry,
  candidate: unknown,
): RemoteServerRegistry {
  const entry = normalizeRemoteServerEntry(candidate);
  if (!entry) return registry;
  const existing = registry.servers.findIndex((server) => server.id === entry.id);
  if (existing >= 0) {
    const servers = registry.servers.slice();
    servers[existing] = entry;
    return { ...registry, servers };
  }
  if (registry.servers.length >= MAX_REMOTE_SERVERS) return registry;
  return { ...registry, servers: [...registry.servers, entry] };
}

export function removeRemoteServer(
  registry: RemoteServerRegistry,
  serverId: string,
): RemoteServerRegistry {
  const servers = registry.servers.filter((server) => server.id !== serverId);
  if (servers.length === registry.servers.length) return registry;
  return {
    servers,
    activeServerId: registry.activeServerId === serverId ? null : registry.activeServerId,
  };
}

/** Selecting an unknown id is a no-op; null deselects (logged out). */
export function selectRemoteServer(
  registry: RemoteServerRegistry,
  serverId: string | null,
): RemoteServerRegistry {
  if (serverId !== null && !registry.servers.some((server) => server.id === serverId)) {
    return registry;
  }
  return { ...registry, activeServerId: serverId };
}

export function moveRemoteServer(
  registry: RemoteServerRegistry,
  serverId: string,
  direction: -1 | 1,
): RemoteServerRegistry {
  const from = registry.servers.findIndex((server) => server.id === serverId);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= registry.servers.length) return registry;
  const servers = registry.servers.slice();
  const [moved] = servers.splice(from, 1) as [RemoteServerEntry];
  servers.splice(to, 0, moved);
  return { ...registry, servers };
}

export function activeRemoteServer(registry: RemoteServerRegistry): RemoteServerEntry | null {
  return registry.servers.find((server) => server.id === registry.activeServerId) ?? null;
}
