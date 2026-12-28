import type { RemoteServerEntry } from './remote-server-types';

export interface RemoteServerEndpoints {
  origin: string;
  authUrl: string;
  trpcUrl: string;
  healthUrl: string;
  terminalWsUrl: string;
  watchWsUrl: string;
}

/**
 * Every client endpoint derives from the selected server's origin.
 * Nothing here knows about any particular deployment: switching
 * server re-points auth, tRPC, health and the WebSockets together.
 */
export function resolveRemoteServerEndpoints(entry: RemoteServerEntry): RemoteServerEndpoints {
  const base = new URL(entry.origin);
  const wsProtocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  const http = (path: string) => new URL(path, base).href;
  const ws = (path: string) => `${wsProtocol}//${base.host}${path}`;
  return {
    origin: base.origin,
    authUrl: http('/api/auth'),
    trpcUrl: http('/api/trpc'),
    healthUrl: http('/api/health'),
    terminalWsUrl: ws('/api/terminal'),
    watchWsUrl: ws('/api/watch'),
  };
}
