import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';

export function activeRemoteServer(registry: RemoteServerRegistry): RemoteServerEntry | null {
  return registry.servers.find((server) => server.id === registry.activeServerId) ?? null;
}
