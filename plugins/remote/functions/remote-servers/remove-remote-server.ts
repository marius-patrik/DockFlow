import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';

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
