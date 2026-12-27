import type { AcpEvent } from './acp-types';
import { requireAcpSession } from './require-acp-session';

/** Subscribe to a session's events (buffered replay first). For tests/SSE. */
export function subscribeAcpEvents(
  sessionId: string,
  listener: (event: AcpEvent) => void,
  userId?: string,
): () => void {
  const session = requireAcpSession(sessionId, userId);
  for (const event of session.events) listener(event);
  session.listeners.add(listener);
  return () => session.listeners.delete(listener);
}
