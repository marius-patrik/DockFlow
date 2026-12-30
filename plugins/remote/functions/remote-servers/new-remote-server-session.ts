import type { RemoteServerSession } from './remote-server-session';

export function newRemoteServerSession(serverId: string, now: number): RemoteServerSession {
  return { serverId, status: 'disconnected', verifiedUsername: null, error: null, updatedAt: now };
}
