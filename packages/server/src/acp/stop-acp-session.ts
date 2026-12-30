import { methods } from '@agentclientprotocol/sdk';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { sessions } from './acp-state';
import { emitAcpEvent } from './emit-acp-event';
import { requireAcpSession } from './require-acp-session';

export function stopAcpSession(sessionId: string, userId?: string): void {
  const session = requireAcpSession(sessionId, userId);
  session.status = 'stopped';
  sessions.delete(sessionId);
  for (const pending of session.permissions.values()) {
    clearTimeout(pending.timer);
    pending.resolve({ outcome: { outcome: 'cancelled' } });
  }
  session.permissions.clear();
  for (const terminal of session.terminals.values()) {
    clearTimeout(terminal.timer);
    try {
      terminal.proc.kill();
    } catch {
      // Already gone.
    }
  }
  session.terminals.clear();
  // Best-effort cancel, then close the connection and kill the process.
  session.connection.agent
    .notify(methods.agent.session.cancel, { sessionId: session.acpSessionId })
    .catch((error: unknown) => {
      ignoreCaughtError(
        'stop acp session',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  try {
    session.connection.close();
  } catch {
    // Already closed.
  }
  try {
    session.proc.kill();
  } catch {
    // Already gone.
  }
  emitAcpEvent(session, { type: 'done', stopReason: 'cancelled' });
  session.listeners.clear();
}
