import { TRPCError } from '@trpc/server';

const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/~^-]*$/;

export function validateGitRef(ref: string): string {
  if (ref === 'index') return ref;
  if (!REF_PATTERN.test(ref) || ref.includes('..') || ref.includes('@{')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid git ref: ${ref}` });
  }
  return ref;
}
