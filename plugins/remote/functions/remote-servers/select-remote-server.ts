import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';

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
