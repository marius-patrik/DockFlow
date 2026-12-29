import type { RemoteServerEntry } from './remote-server-types';

export interface RemoteServerEndpoints {
  origin: string;
  authUrl: string;
  trpcUrl: string;
  healthUrl: string;
  agentUrl: string;
  acpEventsUrl: string;
  terminalWsUrl: string;
  watchWsUrl: string;
  lspWsUrl: string;
  /** Absolute HTTP URL for any `/api/...` path on this server. */
  apiUrl: (path: string) => string;
  /** Absolute ws/wss URL for any path on this server. */
  wsUrl: (path: string) => string;
}

/**
 * Every client endpoint derives from the selected server's origin.
 * Nothing here knows about any particular deployment: switching
 * server re-points auth, tRPC, health, SSE and the WebSockets
 * together. Generic `apiUrl`/`wsUrl` cover the long tail of
 * relative `/api/...` call sites so none can drift to same-origin.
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
    agentUrl: http('/api/agent'),
    acpEventsUrl: http('/api/acp/events'),
    terminalWsUrl: ws('/api/terminal'),
    watchWsUrl: ws('/api/watch'),
    lspWsUrl: ws('/api/lsp/ws'),
    apiUrl: http,
    wsUrl: ws,
  };
}
