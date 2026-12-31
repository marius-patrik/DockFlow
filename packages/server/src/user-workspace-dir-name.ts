import { createHash } from 'node:crypto';

/** Deterministic, traversal-proof directory name for one account. */
export function userWorkspaceDirName(userId: string): string {
  const id = userId.trim();
  if (!id) throw new Error('userId must not be empty');
  return createHash('sha256').update(id).digest('hex').slice(0, 32);
}
