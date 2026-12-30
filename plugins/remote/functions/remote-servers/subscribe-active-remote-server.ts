import { activeEndpointState } from './active-endpoint-state';

export function subscribeActiveRemoteServer(listener: () => void): () => void {
  activeEndpointState.listeners.add(listener);
  return () => activeEndpointState.listeners.delete(listener);
}
