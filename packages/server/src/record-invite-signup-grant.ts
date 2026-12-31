import { grants, INVITE_SIGNUP_GRANT_TTL_MS, type InviteSignupGrant } from './invite-signup-grant';
import { keyOf } from './invite-signup-grant-key-of';

export function recordInviteSignupGrant(
  input: { email: string; tokenHash: string },
  now: number = Date.now(),
): InviteSignupGrant {
  const grant: InviteSignupGrant = {
    email: keyOf(input.email),
    tokenHash: input.tokenHash,
    expiresAt: now + INVITE_SIGNUP_GRANT_TTL_MS,
  };
  grants.set(grant.email, grant);
  return grant;
}
