import type { RemoteSessionState } from './connect-remote-server';
import { failure } from './connect-remote-server-failure';
import { remoteSessionState } from './remote-session-state';

export function cancelPendingHostKey(): RemoteSessionState {
  const pending = remoteSessionState.pendingHostKey;
  remoteSessionState.pendingHostKey = null;
  if (!pending) return remoteSessionState.state;
  return failure(pending.entry, 'host-key-rejected', 'Host key not trusted', false);
}
