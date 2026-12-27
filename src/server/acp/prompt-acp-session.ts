import { methods } from '@agentclientprotocol/sdk';
import { emitAcpEvent } from './emit-acp-event';
import { requireAcpSession } from './require-acp-session';

/**
 * Fire a prompt turn. Returns immediately; updates/done/error arrive as
 * events (SSE). Throws if a turn is already in progress.
 */
export function promptAcpSession(sessionId: string, text: string, userId?: string): void {
  const session = requireAcpSession(sessionId, userId);
  if (session.status !== 'running') {
    throw new Error(session.error ?? `ACP session is ${session.status}`);
  }
  if (session.prompting) throw new Error('A prompt is already in progress for this session');
  session.prompting = true;
  session.connection.agent
    .request(methods.agent.session.prompt, {
      sessionId: session.acpSessionId,
      prompt: [{ type: 'text', text }],
    })
    .then((response) => {
      emitAcpEvent(session, { type: 'done', stopReason: response.stopReason });
    })
    .catch((error: unknown) => {
      // A crash already emitted its own error event via the exit handler.
      if (session.status === 'running') {
        emitAcpEvent(session, {
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    })
    .finally(() => {
      session.prompting = false;
    });
}
