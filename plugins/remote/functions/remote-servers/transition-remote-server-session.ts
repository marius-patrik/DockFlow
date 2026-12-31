import {
  type RemoteServerSession,
  type RemoteServerSessionStatus,
  TRANSITIONS,
} from './remote-server-session';

/** Guarded transition: illegal moves return the session unchanged. */
export function transitionRemoteServerSession(
  session: RemoteServerSession,
  status: RemoteServerSessionStatus,
  now: number,
  patch: Partial<Pick<RemoteServerSession, 'verifiedUsername' | 'error'>> = {},
): RemoteServerSession {
  if (!TRANSITIONS[session.status].includes(status)) return session;
  return {
    ...session,
    status,
    updatedAt: now,
    verifiedUsername:
      status === 'disconnected' ? null : (patch.verifiedUsername ?? session.verifiedUsername),
    error: status === 'error' ? (patch.error ?? 'Connection failed') : null,
  };
}
