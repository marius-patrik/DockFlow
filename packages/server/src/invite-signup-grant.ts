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

export { restoreInviteSignupGrant } from './restore-invite-signup-grant';
