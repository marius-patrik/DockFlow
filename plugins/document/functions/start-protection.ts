import { protectionGate } from './protection-gate';
import type { ProtectionSession } from './review-session';

export function startProtection(session: ProtectionSession, password: string): ProtectionSession {
  return {
    ...session,
    enforcing: true,
    hasPassword: password.length > 0,
    passwordGate: password ? protectionGate(password) : '',
  };
}
