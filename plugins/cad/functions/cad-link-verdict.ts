import type { CadCollaborationState, CadLinkVerdict } from './collaboration';

/** Validate a presented link token hash (+ password hash when set). */
export function cadLinkVerdict(
  state: CadCollaborationState,
  tokenHash: string,
  passwordHash: ((salt: string) => string) | null,
  now = new Date(),
): CadLinkVerdict {
  const link = state.links.find((l) => l.tokenHash === tokenHash);
  if (!link) return { ok: false, reason: 'not-found' };
  if (link.revokedAt) return { ok: false, reason: 'revoked' };
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= now.getTime()) {
    return { ok: false, reason: 'expired' };
  }
  if (link.passwordHash) {
    if (
      !passwordHash ||
      !link.passwordSalt ||
      passwordHash(link.passwordSalt) !== link.passwordHash
    ) {
      return { ok: false, reason: 'password' };
    }
  }
  return { ok: true, link };
}
