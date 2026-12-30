import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { activeEndpointState } from './active-endpoint-state';

export function getActiveRemoteServer(): RemoteServerEntry | null {
  return activeEndpointState.active;
}
