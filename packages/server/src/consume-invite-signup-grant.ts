import { grants, type InviteSignupGrant } from './invite-signup-grant';
import { peekInviteSignupGrant } from './peek-invite-signup-grant';

/** Single-use: returns the grant and removes it. */
export function consumeInviteSignupGrant(
  email: string,
  now: number = Date.now(),
): InviteSignupGrant | null {
  const grant = peekInviteSignupGrant(email, now);
  if (grant) grants.delete(grant.email);
  return grant;
}
