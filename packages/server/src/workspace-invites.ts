import type { WorkspaceInviteRole } from '@dockflow/client/db/workspace-schema';

export const WORKSPACE_INVITE_TOKEN_PREFIX = 'dfinv_';

export const WORKSPACE_INVITE_DEFAULT_DAYS = 7;

export const WORKSPACE_INVITE_MAX_DAYS = 30;

export interface WorkspaceInviteInput {
  email: string | null;
  role: WorkspaceInviteRole;
  expiresAt: Date;
}

export interface WorkspaceInviteState {
  email: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
}

export type WorkspaceInviteRejection = 'revoked' | 'accepted' | 'expired' | 'email-mismatch';
