import { normalizeProtect } from './normalize-protect';
import type { ProtectionSession } from './review-session';
import { arr } from './review-session-arr';
import { str } from './review-session-str';

export function normalizeProtectionSession(raw: unknown): ProtectionSession {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    ...normalizeProtect(r),
    enforcing: r.enforcing === true,
    passwordGate: str(r.passwordGate, 64),
    blockedAuthors: arr(r.blockedAuthors)
      .map((v) => str(v, 120))
      .filter(Boolean)
      .slice(0, 64),
  };
}
