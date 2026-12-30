import { TRPCError } from '@trpc/server';
import { isValidOwnerRepo } from '../is-valid-owner-repo';

export function assertOwnerRepo(owner: string, repo: string): void {
  if (!isValidOwnerRepo(owner, repo)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid repository: ${owner}/${repo}` });
  }
}
