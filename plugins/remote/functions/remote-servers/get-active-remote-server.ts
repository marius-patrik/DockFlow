import { activeEndpointState } from './active-endpoint-state';
import type { RemoteServerEntry } from './remote-server-types';

export function getActiveRemoteServer(): RemoteServerEntry | null {
  return activeEndpointState.active;
}
