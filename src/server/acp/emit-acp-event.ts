import { EVENT_BUFFER_CAP } from './acp-constants';
import type { AcpEvent, AcpSession } from './acp-types';

export function emitAcpEvent(session: AcpSession, event: AcpEvent): void {
  session.events.push(event);
  if (session.events.length > EVENT_BUFFER_CAP) {
    session.events.splice(0, session.events.length - EVENT_BUFFER_CAP);
  }
  for (const listener of session.listeners) {
    try {
      listener(event);
    } catch {
      session.listeners.delete(listener);
    }
  }
}
