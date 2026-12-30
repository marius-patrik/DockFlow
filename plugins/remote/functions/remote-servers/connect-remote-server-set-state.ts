import type { RemoteSessionState } from './connect-remote-server';
import { remoteSessionState } from './remote-session-state';

export function setState(next: RemoteSessionState): RemoteSessionState {
  remoteSessionState.state = next;
  for (const listener of remoteSessionState.listeners) listener();
  return remoteSessionState.state;
}
