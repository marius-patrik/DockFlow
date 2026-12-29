import { sessions } from './acp-state';

export function listAcpSessions(userId?: string) {
  return [...sessions.values()]
    .filter((session) => userId === undefined || session.userId === userId)
    .map((session) => ({
      sessionId: session.id,
      agentId: session.agentId,
      conversationId: session.conversationId,
      status: session.status,
      prompting: session.prompting,
      createdAt: session.createdAt.toISOString(),
      error: session.error ?? null,
    }));
}
