import type { RemoteSessionState, RemoteSessionUser } from './connect-remote-server';
import { defaultFetchSession } from './connect-remote-server-default-fetch-session';
import { setState } from './connect-remote-server-set-state';
import { remoteSessionState } from './remote-session-state';

/**
 * Needs-auth recheck: after signing in on the active server, ask it
 * again for a session. Stays in needs-auth (tunnel and endpoint
 * untouched) while still signed out; flips to connected once the
 * server reports a session.
 */
export async function recheckRemoteSession(): Promise<RemoteSessionState> {
  if (remoteSessionState.state.status !== 'needs-auth' || !remoteSessionState.lastSwitch)
    return remoteSessionState.state;
  const { entry, effective, deps, verifiedUsername, challengeIdentity, version } =
    remoteSessionState.lastSwitch;
  let user: RemoteSessionUser | null;
  try {
    user = await (deps.fetchSession ?? defaultFetchSession)(effective);
  } catch {
    return remoteSessionState.state;
  }
  if (
    !user ||
    remoteSessionState.state.status !== 'needs-auth' ||
    remoteSessionState.state.serverId !== entry.id
  )
    return remoteSessionState.state;
  return setState({
    status: 'connected',
    serverId: entry.id,
    name: entry.name,
    userId: user.userId,
    username: user.username,
    verifiedUsername,
    challengeIdentity,
    version,
  });
}
