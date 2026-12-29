import { TRPCError } from '@trpc/server';

export function engineError(error: unknown): TRPCError {
  if (error instanceof TRPCError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new TRPCError({ code: 'BAD_REQUEST', message });
}
