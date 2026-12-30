import {
  EMPTY_REMOTE_SERVER_REGISTRY,
  MAX_REMOTE_SERVERS,
  type RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { normalizeRemoteServerEntry } from './normalize-remote-server-entry';

/**
 * Junk-tolerant boundary parse for the persisted client registry.
 * No default or built-in server is ever injected: an empty or
 * unreadable registry stays empty and the client asks the user to
 * add a server.
 */
export function normalizeRemoteServerRegistry(value: unknown): RemoteServerRegistry {
  if (!value || typeof value !== 'object') return EMPTY_REMOTE_SERVER_REGISTRY;
  const record = value as Record<string, unknown>;
  const rawServers = Array.isArray(record.servers) ? record.servers : [];
  const seenIds = new Set<string>();
  const servers = [];
  for (const raw of rawServers) {
    const entry = normalizeRemoteServerEntry(raw);
    if (!entry || seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    servers.push(entry);
    if (servers.length >= MAX_REMOTE_SERVERS) break;
  }
  const activeServerId =
    typeof record.activeServerId === 'string' && seenIds.has(record.activeServerId)
      ? record.activeServerId
      : null;
  return { servers, activeServerId };
}
