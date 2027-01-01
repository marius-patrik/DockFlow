import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { activeRemoteServer } from './active-remote-server';
import {
  type ConnectRemoteServerDeps,
  connectRemoteServer,
  type RemoteSessionState,
} from './connect-remote-server';
import { loadRemoteServerRegistry } from './load-remote-server-registry';
import { remoteSessionState } from './remote-session-state';

/**
 * Startup restore: reconnect the persisted selection once, so the
 * health/session outcome (connected, needs-auth, honest error)
 * reaches the one session store the dialogs read. This runs even
 * when `initializePersistedRemoteEndpoint` already pointed the
 * endpoints at the persisted server before first render (native
 * first run seeds the local server active): endpoint placement is
 * not pairing proof, and skipping the connect left a signed-out or
 * unreachable local server with no sign-in/error surface (#1915).
 * A failed restore keeps the persisted selection and endpoint
 * (retry/switch stays possible; the native shell has no same-origin
 * server to fall back to) with the error state visible.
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
  if (!entry) return remoteSessionState.state;
  // The seeded current-origin entry IS this deployment: same-origin
  // session handling already covers it. Connecting to it as a remote
  // server would park a needs-auth dialog over the normal sign-in.
  const currentOrigin =
    deps.currentOrigin ?? (typeof location === 'undefined' ? null : location.origin);
  if (currentOrigin && entry.origin === currentOrigin) return remoteSessionState.state;
  return connectRemoteServer(entry, deps);
}
