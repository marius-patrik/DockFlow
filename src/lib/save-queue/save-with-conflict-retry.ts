/**
 * Optimistic-concurrency recovery for whole-record saves
 * (docs/plans/async-ownership.md): when the server refuses a save with
 * CONFLICT because the stored row moved past our base (another tab,
 * device, or an earlier save from this client), re-read the current
 * base and retry the same write against it, silently. The local state
 * being saved is the user's current intent, so it wins; only a
 * non-conflict failure — or conflicts that keep coming after bounded
 * retries — surfaces to the caller (sync-status element).
 */

function isConflictError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const data = (error as { data?: { code?: unknown; httpStatus?: unknown } }).data;
  return data?.code === 'CONFLICT' || data?.httpStatus === 409;
}

export async function saveWithConflictRetry<T>(
  save: (baseUpdatedAt: string | undefined) => Promise<T>,
  fetchCurrentBase: () => Promise<string | undefined>,
  initialBase: string | undefined,
  maxRetries = 2,
): Promise<T> {
  let base = initialBase;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await save(base);
    } catch (error) {
      if (!isConflictError(error) || attempt >= maxRetries) throw error;
      base = await fetchCurrentBase();
    }
  }
}
