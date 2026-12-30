import path from 'node:path';

export function userWorkspaceBase(env: Record<string, string | undefined> = process.env): string {
  const configured = env.DOCKFLOW_USER_WORKSPACE_DIR?.trim();
  if (configured) {
    if (!path.isAbsolute(configured)) {
      throw new Error(`DOCKFLOW_USER_WORKSPACE_DIR must be absolute, got: ${configured}`);
    }
    return path.normalize(configured);
  }
  return path.join(process.cwd(), 'data', 'users');
}
