import type { WorkspaceInviteRole, WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import { workspaceRoleAtLeast } from './workspace-rls';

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
