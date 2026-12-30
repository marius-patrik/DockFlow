import { peekInviteSignupGrant } from './peek-invite-signup-grant';
/**
 * Invite signup grants (.agents/plans/anyone-ssh-and-invites.md,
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

export const grants = new Map<string, InviteSignupGrant>();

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
  grants.set(grant.email.trim().toLowerCase(), grant);
  return true;
}
