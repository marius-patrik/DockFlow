import { TRPCError } from '@trpc/server';
import { isEnvFile } from '../workspace-path';

export function validateRemoteRel(input: string): string {
  const rel = input.replace(/^\.\//, '').replace(/\/$/, '');
  if (
    rel.includes('\0') ||
    rel.startsWith('/') ||
    /^[a-zA-Z]:[\\/]/.test(rel) ||
    rel.split('/').includes('..')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid path: ${input}` });
  }
  if (rel && isEnvFile(rel)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Environment files are not accessible' });
  }
  const first = rel.split('/')[0];
  if (first === '.git' || first === '.postgres-data') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible',
    });
  }
  return rel === '.' ? '' : rel;
}
