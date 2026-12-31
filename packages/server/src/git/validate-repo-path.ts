import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { isEnvFile } from '../is-env-file';
import { isInternalWorkspacePath } from '../is-internal-workspace-path';
import { workspaceRoot } from './workspace-root';

export function validateRepoPath(input: string, root: string = workspaceRoot): string {
  if (
    input.startsWith('-') ||
    path.isAbsolute(input) ||
    input.split('/').includes('..') ||
    input.includes('\0')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid path: ${input}` });
  }
  if (isEnvFile(input)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Environment files are not accessible through the git client',
    });
  }
  if (isInternalWorkspacePath(input, root)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible through the git client',
    });
  }
  return input;
}
