import type { WorkspaceInviteRejection, WorkspaceInviteState } from './workspace-invites';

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
