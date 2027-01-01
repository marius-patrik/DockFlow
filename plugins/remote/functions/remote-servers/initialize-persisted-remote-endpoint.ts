import { setActiveRemoteServer } from '@dockflow/lib/remote-servers/active-endpoint';
import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { activeRemoteServer } from './active-remote-server';
import { loadRemoteServerRegistry } from './load-remote-server-registry';

/**
 * Point every endpoint at the persisted direct/tailscale server
 * before plugins or React render. The native shell is served from
 * tauri.localhost, which is not an API server: waiting for the
 * startup gate's async restore lets auth, tRPC and plugin enable
 * state call that dead same-origin endpoint first and crash the
 * shell black. SSH-forward entries are excluded because their
 * origin is only valid after the tunnel exists; async restore
 * owns those. A current-origin entry stays same-origin.
 */
export function initializePersistedRemoteEndpoint(
  registry: RemoteServerRegistry = loadRemoteServerRegistry(),
  currentOrigin: string | null = typeof location === 'undefined' ? null : location.origin,
): RemoteServerEntry | null {
  const entry = activeRemoteServer(registry);
  if (!entry || entry.transport === 'ssh-forward' || isNativeClientOrigin(entry.origin))
    return null;
  if (currentOrigin && entry.origin === currentOrigin) return null;
  setActiveRemoteServer(entry);
  return entry;
}
