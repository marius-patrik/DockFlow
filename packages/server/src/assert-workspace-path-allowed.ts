import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { isEnvFile } from './is-env-file';
import { isInternalWorkspacePath } from './is-internal-workspace-path';
import { lexicallyResolveSymlinks } from './lexically-resolve-symlinks';
import { type AssertWorkspacePathOptions, WORKSPACE_ROOT } from './workspace-path';
import { getRootRealPath } from './workspace-path-get-root-real-path';

/**
 * Check the symlink-resolved target of `abs`: it must stay inside the
 * project root and must not be an env file (or, optionally, inside
 * VCS/database internals) — regardless of the name that was requested.
 * For not-yet-existing paths the deepest existing ancestor is checked,
 * which covers writes through a symlinked directory.
 */
export async function assertWorkspacePathAllowed(
  abs: string,
  options: AssertWorkspacePathOptions = {},
): Promise<void> {
  const root = await getRootRealPath(options.root ?? WORKSPACE_ROOT);
  let current = abs;
  if (options.allowFinalSymlink) {
    const info = await lstat(abs).catch((error: unknown) => {
      ignoreCaughtError(
        'assert workspace path allowed in workspace path',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (info?.isSymbolicLink()) current = path.dirname(abs);
  }
  // Existing paths resolve through the kernel; a path that does not
  // exist (yet) resolves lexically, following every symlink component
  // into its target even when that target is absent — a dangling link
  // into `.git/` or onto `.env` is refused exactly like a live one.
  const real =
    (await realpath(current).catch((error: unknown) => {
      ignoreCaughtError(
        'info in workspace path',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    })) ??
    (await lexicallyResolveSymlinks(current).catch(() => {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Path resolves through too many symbolic links',
      });
    }));
  const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
  if (real !== root && !real.startsWith(rootPrefix)) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Path resolves outside the project root',
    });
  }
  const realRel = path.relative(root, real).split(path.sep).join('/');
  if (realRel.split('/').some((segment) => isEnvFile(segment))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Secret files are not accessible through the file explorer',
    });
  }
  if (isInternalWorkspacePath(realRel, options.root ?? WORKSPACE_ROOT)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the file explorer',
    });
  }
}
