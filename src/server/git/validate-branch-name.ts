import { TRPCError } from '@trpc/server';

const BRANCH_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export function validateBranchName(name: string): string {
  if (
    !BRANCH_PATTERN.test(name) ||
    name.includes('..') ||
    name.includes('//') ||
    name.includes('@{') ||
    name.endsWith('/') ||
    name.endsWith('.') ||
    name.endsWith('.lock')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid branch name: ${name}` });
  }
  return name;
}
