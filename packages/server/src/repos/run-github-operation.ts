import { TRPCError } from '@trpc/server';

/** Map GitHub API failures onto tRPC errors, preserving the status. */
export async function runGithubOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const status = (error as { status?: number })?.status;
    const message = error instanceof Error ? error.message : 'GitHub API request failed';
    throw new TRPCError({
      code: status === 404 ? 'NOT_FOUND' : 'BAD_GATEWAY',
      message: status ? `GitHub API ${status}: ${message}` : message,
    });
  }
}
