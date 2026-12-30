import { getActiveRemoteServerId } from '@/lib/remote-servers/get-active-remote-server-id';

export function indexKey(): string {
  const serverId = getActiveRemoteServerId();
  return serverId ? `dockflow.music.offline-index:${serverId}` : 'dockflow.music.offline-index';
}
