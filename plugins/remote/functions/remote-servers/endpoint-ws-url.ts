import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import { assertApiPath } from './active-endpoint-assert-api-path';
import { activeEndpointState } from './active-endpoint-state';

/** WebSocket URL for a path on the active server (ws/wss by scheme). */
export function endpointWsUrl(path: string, fallbackOrigin?: string): string {
  assertApiPath(path);
  if (activeEndpointState.active)
    return resolveRemoteServerEndpoints(activeEndpointState.active).wsUrl(path);
  const origin = fallbackOrigin ?? (typeof window === 'undefined' ? null : window.location.origin);
  if (!origin) throw new Error('endpointWsUrl needs a fallback origin outside the browser');
  const base = new URL(origin);
  return `${base.protocol === 'https:' ? 'wss:' : 'ws:'}//${base.host}${path}`;
}
