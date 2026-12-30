import {
  WORKSPACE_INVITE_ROLES,
  type WorkspaceInviteRole,
} from '@dockflow/client/db/workspace-schema';
import {
  WORKSPACE_INVITE_DEFAULT_DAYS,
  WORKSPACE_INVITE_MAX_DAYS,
  type WorkspaceInviteInput,
} from './workspace-invites';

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
