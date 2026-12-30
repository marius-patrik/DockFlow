import { grants, type InviteSignupGrant } from './invite-signup-grant';
import { peekInviteSignupGrant } from './peek-invite-signup-grant';

/**
 * Put a consumed grant back after the accept transaction failed for
 * a transient reason (PLAN row 92): the invite was not claimed, so
 * the grant must not be burned either. Restores with the original
 * expiry (never extends the window), refuses an already-expired
 * grant, and never overwrites a newer live claim for the email.
 */
export function restoreInviteSignupGrant(
  grant: InviteSignupGrant,
  now: number = Date.now(),
): boolean {
  if (grant.expiresAt <= now) return false;
  if (peekInviteSignupGrant(grant.email, now)) return false;
  grants.set(grant.email, grant);
  return true;
}
