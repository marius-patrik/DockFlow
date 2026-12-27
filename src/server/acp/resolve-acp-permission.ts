import { requireAcpSession } from './require-acp-session';

export function resolveAcpPermission(
  sessionId: string,
  requestId: string,
  optionId: string | null,
  userId?: string,
): void {
  const session = requireAcpSession(sessionId, userId);
  const pending = session.permissions.get(requestId);
  if (!pending) throw new Error(`Unknown permission request: ${requestId}`);
  session.permissions.delete(requestId);
  clearTimeout(pending.timer);
  pending.resolve(
    optionId
      ? { outcome: { outcome: 'selected', optionId } }
      : { outcome: { outcome: 'cancelled' } },
  );
}
