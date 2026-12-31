import { grants, type InviteSignupGrant } from './invite-signup-grant';
import { keyOf } from './invite-signup-grant-key-of';

/** The live grant for an email, or null; expired grants are dropped. */
export function peekInviteSignupGrant(
  email: string,
  now: number = Date.now(),
): InviteSignupGrant | null {
  const grant = grants.get(keyOf(email));
  if (!grant) return null;
  if (grant.expiresAt <= now) {
    grants.delete(grant.email);
    return null;
  }
  return grant;
}
