import { existsSync } from 'node:fs';
import path from 'node:path';
import { WORKSPACE_ROOT } from './workspace-root';

/**
 * Asset deps are declared by the client package, so a workspace
 * install may place them under packages/client/node_modules instead
 * of hoisting to the root. Resolve whichever location exists.
 */
export function resolveAssetPath(file: string): string {
  const candidates = [
    path.join(WORKSPACE_ROOT, file),
    path.join(WORKSPACE_ROOT, 'packages/client', file),
    path.join(WORKSPACE_ROOT, 'packages/server', file),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? file;
}
