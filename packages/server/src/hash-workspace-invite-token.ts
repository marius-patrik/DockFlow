import { createHash } from 'node:crypto';

export function hashWorkspaceInviteToken(token: string): string {
  return createHash('sha256').update(token.trim()).digest('hex');
}
