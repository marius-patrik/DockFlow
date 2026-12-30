import type { RemoteSessionState } from './connect-remote-server';
import { remoteSessionState } from './remote-session-state';

export function getRemoteSessionState(): RemoteSessionState {
  return remoteSessionState.state;
}
