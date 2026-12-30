/**
 * Invite signup grants (.agents/notes/plans/anyone-ssh-and-invites.md,
 * PLAN row 61): host login is the gate, and a valid workspace invite
 * link also admits registration. The client presents the invite
 * token + the email it will register with (`workspaces.
 * claimInviteForSignup`); the server validates the invite and records
 * a short-lived, single-use grant keyed by email. The Better Auth
 * user-create hooks consult the grant to admit sign-up in
 * closed/bootstrap mode and to accept the invite into the workspace
 * once the account exists. In-memory only, like host credential
 * sessions and port forwards: a restart drops grants, and the invite
 * itself stays valid for a fresh claim. The token plaintext is never
 * stored — only its SHA-256 hash, matching `workspace_invites`.
 */

export const INVITE_SIGNUP_GRANT_TTL_MS = 10 * 60 * 1000;

export interface InviteSignupGrant {
  email: string;
  tokenHash: string;
  expiresAt: number;
}

const grants = new Map<string, InviteSignupGrant>();

const keyOf = (email: string) => email.trim().toLowerCase();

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

/** Single-use: returns the grant and removes it. */
export function consumeInviteSignupGrant(
  email: string,
  now: number = Date.now(),
): InviteSignupGrant | null {
  const grant = peekInviteSignupGrant(email, now);
  if (grant) grants.delete(grant.email);
  return grant;
}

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
