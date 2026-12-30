import { getActiveRemoteServerId } from '@dockflow/lib/remote-servers/active-endpoint';

export function indexKey(): string {
  const serverId = getActiveRemoteServerId();
  return serverId ? `dockflow.music.offline-index:${serverId}` : 'dockflow.music.offline-index';
}
