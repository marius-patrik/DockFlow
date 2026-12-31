import path from 'node:path';

/** Workspace-relative POSIX path for an absolute path inside root. */
export function relativeToRoot(root: string, absPath: string): string | null {
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  if (!rel || rel.startsWith('../') || rel === '..') return null;
  return rel;
}
