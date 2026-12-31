import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import {
  type ConnectRemoteServerDeps,
  type RemoteSessionState,
  restorePersistedRemoteServer as restorePersisted,
} from './connect-remote-server';

/**
 * Startup restore: reconnect the persisted selection once. Delegates
 * to the canonical session wiring in connect-remote-server.ts so
 * every caller shares one restore attempt and one session state; a
 * native (Tauri) asset origin is never reconnected as a server, and
 * a persisted real server reconnects from the native shell exactly
 * as from the web client.
 */
export function restorePersistedRemoteServer(
  deps: ConnectRemoteServerDeps = {},
  registry?: RemoteServerRegistry,
): Promise<RemoteSessionState> {
  return registry ? restorePersisted(deps, registry) : restorePersisted(deps);
}
