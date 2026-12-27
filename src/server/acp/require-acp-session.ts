import { sessions } from './acp-state';
import type { AcpSession } from './acp-types';

export function requireAcpSession(sessionId: string, userId?: string): AcpSession {
  const session = sessions.get(sessionId);
  if (!session || (userId !== undefined && session.userId !== userId)) {
    throw new Error(`Unknown ACP session: ${sessionId}`);
  }
  return session;
}
