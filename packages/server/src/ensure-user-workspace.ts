import { mkdir } from 'node:fs/promises';
import type { UserWorkspaceRoot } from './user-workspace-data';
import { userWorkspaceRoot } from './user-workspace-root';

/** Create the account's root + subdirs (0700); idempotent. */
export async function ensureUserWorkspace(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<UserWorkspaceRoot> {
  const dirs = userWorkspaceRoot(userId, env);
  for (const dir of [dirs.root, dirs.files, dirs.data, dirs.cache]) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
  }
  return dirs;
}
