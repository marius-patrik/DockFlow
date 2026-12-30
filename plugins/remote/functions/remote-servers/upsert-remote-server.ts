import {
  MAX_REMOTE_SERVERS,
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
