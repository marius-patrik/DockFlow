import { connectRemoteServer, type RemoteSessionState } from './connect-remote-server';
import { remoteSessionState } from './remote-session-state';

/** TOFU prompt accepted: rerun the bootstrap trusting that fingerprint. */
export async function confirmPendingHostKey(): Promise<RemoteSessionState> {
  const pending = remoteSessionState.pendingHostKey;
  if (!pending) return remoteSessionState.state;
  remoteSessionState.pendingHostKey = null;
  return connectRemoteServer(pending.entry, pending.deps, {
    userConfirmedFingerprint: pending.fingerprint,
  });
}
