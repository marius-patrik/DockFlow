import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { CLONES_DIR, LOCAL_NAME_PATTERN, PROJECTS_DIR } from './active-repo';
import { isValidOwnerRepo } from './is-valid-owner-repo';

/**
 * Resolve a repo id to its absolute root, or null when the id is
 * malformed, unknown, or resolves (through symlinks) outside its
 * allowlisted parent directory.
 */
export async function resolveRepoRoot(id: string): Promise<string | null> {
  let candidate: string;
  let parent: string;
  if (id.startsWith('local:')) {
    const name = id.slice('local:'.length);
    if (!LOCAL_NAME_PATTERN.test(name) || name === '.' || name === '..') return null;
    candidate = path.join(PROJECTS_DIR, name);
    parent = PROJECTS_DIR;
  } else if (id.startsWith('clone:')) {
    const [owner, repo, ...rest] = id.slice('clone:'.length).split('/');
    if (!owner || !repo || rest.length > 0 || !isValidOwnerRepo(owner, repo)) return null;
    candidate = path.join(CLONES_DIR, owner, repo);
    parent = CLONES_DIR;
  } else {
    return null;
  }
  try {
    const [realCandidate, realParent] = await Promise.all([realpath(candidate), realpath(parent)]);
    if (realCandidate === realParent) return null;
    // A parent at the filesystem root already ends with the separator;
    // appending another would reject every child (the app container's
    // workspace used to sit directly under `/`).
    const parentPrefix = realParent.endsWith(path.sep) ? realParent : realParent + path.sep;
    if (!realCandidate.startsWith(parentPrefix)) return null;
    const info = await stat(realCandidate);
    return info.isDirectory() ? realCandidate : null;
  } catch (error) {
    ignoreCaughtError(
      'resolve repo root in active repo',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}
