import { realpath } from 'node:fs/promises';
import { rootRealPaths, WORKSPACE_ROOT } from './workspace-path';

export function getRootRealPath(root: string = WORKSPACE_ROOT): Promise<string> {
  let cached = rootRealPaths.get(root);
  if (!cached) {
    cached = realpath(root).catch(() => root);
    rootRealPaths.set(root, cached);
  }
  return cached;
}
