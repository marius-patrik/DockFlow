import { randomBytes } from 'node:crypto';
import { WORKSPACE_INVITE_TOKEN_PREFIX } from './workspace-invites';

export function generateWorkspaceInviteToken(): string {
  return `${WORKSPACE_INVITE_TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`;
}
