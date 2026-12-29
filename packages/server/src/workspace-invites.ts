import { createHash, randomBytes } from 'node:crypto';
import {
  WORKSPACE_INVITE_ROLES,
  type WorkspaceInviteRole,
  type WorkspaceRole,
} from '@dockflow/client/db/workspace-schema';
import { workspaceRoleAtLeast } from './workspace-rls';

/**
 * Workspace invite rules (TODO row 102 anyone programme).
 *
 * Pure, fail-closed logic shared by the workspaces router and its
 * tests: token generation/hashing, who may invite whom at which
 * role, and whether an invite is still usable. The plaintext token
 * exists only in the create response; storage and lookup use its
 * SHA-256 hash, so a database leak does not leak usable invites.
 */

export const WORKSPACE_INVITE_TOKEN_PREFIX = 'dfinv_';
export const WORKSPACE_INVITE_DEFAULT_DAYS = 7;
export const WORKSPACE_INVITE_MAX_DAYS = 30;

export function generateWorkspaceInviteToken(): string {
  return `${WORKSPACE_INVITE_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
}

export function hashWorkspaceInviteToken(token: string): string {
  return createHash('sha256').update(token.trim()).digest('hex');
}

export interface WorkspaceInviteInput {
  email: string | null;
  role: WorkspaceInviteRole;
  expiresAt: Date;
}

export function validateWorkspaceInviteInput(
  input: { email?: string | null | undefined; role: string; expiresInDays?: number | undefined },
  now: Date = new Date(),
): WorkspaceInviteInput {
  if (!(WORKSPACE_INVITE_ROLES as readonly string[]).includes(input.role)) {
    throw new Error(
      `Invite role must be one of ${WORKSPACE_INVITE_ROLES.join('/')}, got: ${JSON.stringify(input.role)}`,
    );
  }
  const email = input.email?.trim().toLowerCase() || null;
  if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`Invite email is not a valid address: ${JSON.stringify(email)}`);
  }
  const days = input.expiresInDays ?? WORKSPACE_INVITE_DEFAULT_DAYS;
  if (!Number.isInteger(days) || days < 1 || days > WORKSPACE_INVITE_MAX_DAYS) {
    throw new Error(
      `Invite expiry must be 1-${WORKSPACE_INVITE_MAX_DAYS} days, got: ${JSON.stringify(days)}`,
    );
  }
  return {
    email,
    role: input.role as WorkspaceInviteRole,
    expiresAt: new Date(now.getTime() + days * 24 * 60 * 60 * 1000),
  };
}

/**
 * Owners may invite at admin or member; admins may invite members
 * only (no privilege escalation through invites); members may not
 * invite. Nobody can invite as owner.
 */
export function canInviteAtRole(
  inviterRole: WorkspaceRole,
  inviteRole: WorkspaceInviteRole,
): boolean {
  if (!workspaceRoleAtLeast(inviterRole, 'admin')) return false;
  if (inviteRole === 'admin') return inviterRole === 'owner';
  return true;
}

export interface WorkspaceInviteState {
  email: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
}

export type WorkspaceInviteRejection = 'revoked' | 'accepted' | 'expired' | 'email-mismatch';

/** Null when usable; otherwise the exact reason it is not. */
export function workspaceInviteRejection(
  invite: WorkspaceInviteState,
  candidateEmail: string,
  now: Date = new Date(),
): WorkspaceInviteRejection | null {
  if (invite.revokedAt) return 'revoked';
  if (invite.acceptedAt) return 'accepted';
  if (invite.expiresAt.getTime() <= now.getTime()) return 'expired';
  if (invite.email !== null && invite.email !== candidateEmail.trim().toLowerCase()) {
    return 'email-mismatch';
  }
  return null;
}
