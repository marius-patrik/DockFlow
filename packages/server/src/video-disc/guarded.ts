import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';

export async function guarded(input: string): Promise<{ abs: string; rel: string }> {
  const resolved = resolveWorkspacePath(input);
  await assertWorkspacePathAllowed(resolved.abs);
  return resolved;
}
