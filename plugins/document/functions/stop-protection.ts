import { protectionGate } from './protection-gate';
import type { ProtectionSession } from './review-session';

export function stopProtection(
  session: ProtectionSession,
  password: string,
): { session: ProtectionSession; stopped: boolean } {
  if (session.passwordGate && protectionGate(password) !== session.passwordGate)
    return { session, stopped: false };
  return { session: { ...session, enforcing: false, passwordGate: '' }, stopped: true };
}
