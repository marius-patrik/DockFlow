import { resolveWorkspacePath } from '../../workspace-path';

export function checkedPath(relPath: string): string {
  // Rejects absolute/escaping/env/internal paths before any LSP use.
  return resolveWorkspacePath(relPath).rel;
}
