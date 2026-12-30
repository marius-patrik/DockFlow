import path from 'node:path';
import { userWorkspaceBase } from './user-workspace-base';
import type { UserWorkspaceRoot } from './user-workspace-data';
import { userWorkspaceDirName } from './user-workspace-dir-name';

export function userWorkspaceRoot(
  userId: string,
  env: Record<string, string | undefined> = process.env,
): UserWorkspaceRoot {
  const root = path.join(userWorkspaceBase(env), userWorkspaceDirName(userId));
  return {
    root,
    files: path.join(root, 'files'),
    data: path.join(root, 'data'),
    cache: path.join(root, 'cache'),
  };
}
