import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isEnvFile } from './is-env-file';
import { isInternalWorkspacePath } from './is-internal-workspace-path';
import { lexicallyResolveSymlinks } from './lexically-resolve-symlinks';
import { WORKSPACE_ROOT } from './workspace-path';
import { getRootRealPath } from './workspace-path-get-root-real-path';

/**
 * True when `abs` symlink-resolves (lexically when dangling) to a forbidden target
 * (env file, internal directory, or outside the project root). Listings
 * hide such entries entirely.
 */
export async function resolvesToForbiddenWorkspacePath(
  abs: string,
  rootDir: string = WORKSPACE_ROOT,
): Promise<boolean> {
  try {
    const root = await getRootRealPath(rootDir);
    // Dangling links resolve lexically, so a link into an absent `.git/`
    // or onto an absent `.env` is hidden exactly like a live one.
    const real = (await realpath(abs).catch(() => null)) ?? (await lexicallyResolveSymlinks(abs));
    const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
    if (real !== root && !real.startsWith(rootPrefix)) return true;
    const realRel = path.relative(root, real).split(path.sep).join('/');
    return (
      realRel.split('/').some((segment) => isEnvFile(segment)) ||
      isInternalWorkspacePath(realRel, rootDir)
    );
  } catch (error) {
    ignoreCaughtError(
      'real in workspace path',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return true;
  }
}
