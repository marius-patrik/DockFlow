import { TRPCError } from '@trpc/server';

/**
 * Optimistic-concurrency precondition for whole-record saves
 * (.agents/notes/requirements/async-ownership.md): when the client names the
 * `updatedAt` its write is based on and the stored row has moved past
 * it, the write is refused with CONFLICT so the stale writer
 * reconciles instead of clobbering. Omitting the base keeps
 * last-write-wins for older clients.
 */
export function assertWriteBaseCurrent(
  baseUpdatedAt: string | undefined,
  currentUpdatedAt: Date | null | undefined,
): void {
  if (!baseUpdatedAt || !currentUpdatedAt) return;
  if (currentUpdatedAt.getTime() > new Date(baseUpdatedAt).getTime()) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Record changed since ${baseUpdatedAt}; current updatedAt is ${currentUpdatedAt.toISOString()}`,
    });
  }
}
