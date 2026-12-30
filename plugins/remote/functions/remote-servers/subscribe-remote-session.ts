import { remoteSessionState } from './remote-session-state';

export function subscribeRemoteSession(listener: () => void): () => void {
  remoteSessionState.listeners.add(listener);
  return () => remoteSessionState.listeners.delete(listener);
}
