import { TRPCError } from '@trpc/server';

/**
 * Optimistic-concurrency precondition on the `version` counter
 * (database.md §10), the exact counterpart of the base-`updated_at`
 * check in `assert-write-base-current.ts`: when the client names the
 * `baseVersion` its write is based on and the stored row is at any
 * other version (or gone), the write is refused with CONFLICT so the
 * stale writer reconciles instead of clobbering. Omitting the base
 * keeps last-write-wins for older clients. Writers pair this fast
 * pre-check with an atomic `setWhere version = baseVersion` upsert,
 * so a save landing between the read and the write still conflicts.
 */
export function assertRecordVersionCurrent(
  baseVersion: number | undefined,
  currentVersion: number | null | undefined,
): void {
  if (baseVersion === undefined) return;
  if (currentVersion !== baseVersion) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Record changed since version ${baseVersion}; current version is ${
        currentVersion ?? 'none (row deleted)'
      }`,
    });
  }
}
