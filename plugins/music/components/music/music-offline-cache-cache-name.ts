import { getActiveRemoteServerId } from '@/lib/remote-servers/get-active-remote-server-id';

// surface under another. Same-origin keeps the legacy names.
export function cacheName(): string {
  const serverId = getActiveRemoteServerId();
  return serverId ? `dockflow-music-offline-v1:${serverId}` : 'dockflow-music-offline-v1';
}
