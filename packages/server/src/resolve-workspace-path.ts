import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { isEnvFile } from './is-env-file';
import { isInternalWorkspacePath } from './is-internal-workspace-path';
import { WORKSPACE_ROOT, type WorkspacePath } from './workspace-path';

/**
 * Resolve a client-supplied relative path against the project root,
 * rejecting absolute paths, `..` escapes and requested `.env*` names.
 * Callers must still run assertWorkspacePathAllowed() for the
 * symlink-resolved target before touching the filesystem.
 */
export function resolveWorkspacePath(input: string, root: string = WORKSPACE_ROOT): WorkspacePath {
  if (input.includes('\0')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid path' });
  }
  if (path.isAbsolute(input) || /^[a-zA-Z]:[\\/]/.test(input)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Absolute paths are not allowed' });
  }
  const abs = path.resolve(root, input);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path escapes the project root' });
  }
  const rel = path.relative(root, abs).split(path.sep).join('/');
  if (isEnvFile(rel)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Secret files are not accessible through the file explorer',
    });
  }
  if (isInternalWorkspacePath(rel, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the file explorer',
    });
  }
  return { abs, rel };
}
