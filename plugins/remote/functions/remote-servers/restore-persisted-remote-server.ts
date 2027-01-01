import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { activeRemoteServer } from './active-remote-server';
import {
  type ConnectRemoteServerDeps,
  connectRemoteServer,
  type RemoteSessionState,
} from './connect-remote-server';
import { getActiveRemoteServer } from './get-active-remote-server';
import { loadRemoteServerRegistry } from './load-remote-server-registry';
import { remoteSessionState } from './remote-session-state';

/**
 * Startup restore: reconnect the persisted selection once. A failed
 * restore keeps the persisted selection (retry stays possible) and
 * leaves the endpoint on same-origin with an honest error state.
 */
export async function restorePersistedRemoteServer(
  deps: ConnectRemoteServerDeps = {},
  registry: RemoteServerRegistry = loadRemoteServerRegistry(),
): Promise<RemoteSessionState> {
  if (remoteSessionState.restoreAttempted) return remoteSessionState.state;
  remoteSessionState.restoreAttempted = true;
  const entry = activeRemoteServer(registry);
  // A poisoned native asset-origin entry is never connected to.
  if (entry && isNativeClientOrigin(entry.origin)) return remoteSessionState.state;
  if (!entry || getActiveRemoteServer()?.id === entry.id) return remoteSessionState.state;
  // The seeded current-origin entry IS this deployment: same-origin
  // session handling already covers it. Connecting to it as a remote
  // server would park a needs-auth dialog over the normal sign-in.
  const currentOrigin =
    deps.currentOrigin ?? (typeof location === 'undefined' ? null : location.origin);
  if (currentOrigin && entry.origin === currentOrigin) return remoteSessionState.state;
  return connectRemoteServer(entry, deps);
}
