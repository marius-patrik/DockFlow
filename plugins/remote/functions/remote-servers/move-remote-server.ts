import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';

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
