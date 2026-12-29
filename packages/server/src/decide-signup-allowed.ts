import type { SignupMode } from './resolve-server-config';

/**
 * Sign-up guard (remote-server-login slice 2B). The first registered
 * account is the machine owner, so open registration on a reachable
 * server hands ownership to whoever registers first. Default
 * `bootstrap`: sign-up is open only while no account exists (and, when
 * an owner email is configured, only for that email). `closed` refuses
 * every new account; `open` restores legacy open registration.
 *
 * Host login is the gate, and a valid workspace invite also admits
 * registration (PLAN row 61): `hasInviteGrant` is a live, single-use
 * grant recorded after the server validated an invite token for this
 * exact email (`invite-signup-grant.ts`). A grant admits sign-up in
 * `closed` mode and in `bootstrap` after the owner exists; it never
 * grants owner role or host access — the account joins the inviting
 * workspace at the invited role and nothing more.
 */
export function decideSignupAllowed(input: {
  mode: SignupMode;
  existingUserCount: number;
  email: string;
  ownerEmail: string | null;
  hasInviteGrant?: boolean;
}): boolean {
  if (input.mode === 'open') return true;
  if (input.hasInviteGrant) return true;
  if (input.mode === 'closed') return false;
  if (input.existingUserCount > 0) return false;
  if (input.ownerEmail && input.email.trim().toLowerCase() !== input.ownerEmail) return false;
  return true;
}
