import { activeEndpointState } from './active-endpoint-state';

export function getActiveRemoteServerId(): string | null {
  return activeEndpointState.active?.id ?? null;
}
