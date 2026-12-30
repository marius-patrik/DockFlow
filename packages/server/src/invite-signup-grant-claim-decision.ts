import type { InviteSignupGrant } from './invite-signup-grant';

/**
 * First-claim-wins for signup grants (PLAN row 92, issue #275): a
 * live grant for an email may be refreshed by re-presenting the same
 * invite token, but a different invite must not overwrite it. Both
 * presenters are unauthenticated (token + email only), so allowing
 * overwrite would let anyone holding any valid invite hijack a
 * pending sign-up into their workspace, or silently replace the
 * invite the person is about to register with. The grant TTL bounds
 * the wait for the legitimate claim.
 */
export function inviteSignupGrantClaimDecision(
  existing: Pick<InviteSignupGrant, 'tokenHash'> | null,
  tokenHash: string,
): 'record' | 'refresh' | 'conflict' {
  if (!existing) return 'record';
  return existing.tokenHash === tokenHash ? 'refresh' : 'conflict';
}
