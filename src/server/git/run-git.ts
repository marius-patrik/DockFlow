import { TRPCError } from '@trpc/server';

/** Surface git's stderr (carried in the error message) to the client. */
export async function runGit<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    const message = error instanceof Error ? error.message.trim() : 'Git operation failed';
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  }
}
