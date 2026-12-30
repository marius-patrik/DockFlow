import { activeEndpointState } from './active-endpoint-state';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';

export function getActiveRemoteServer(): RemoteServerEntry | null {
  return activeEndpointState.active;
}
