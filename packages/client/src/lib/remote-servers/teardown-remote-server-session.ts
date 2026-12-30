import type { RemoteServerSession } from './remote-server-session';

/**
 * Teardown on switch/logout: idempotent from every status, clears
 * the verified username and error. The caller kills the ssh-forward
 * process, drops sockets and resets per-server caches; the next
 * server always starts from `newRemoteServerSession`, never from
 * this session's state.
 */
export function teardownRemoteServerSession(
  session: RemoteServerSession,
  now: number,
): RemoteServerSession {
  return {
    ...session,
    status: 'disconnected',
    verifiedUsername: null,
    error: null,
    updatedAt: now,
  };
}
