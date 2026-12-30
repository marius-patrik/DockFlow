/**
 * Optimistic-concurrency recovery for whole-record saves
 * (.agents/notes/requirements/async-ownership.md): when the server refuses a save with
 * CONFLICT because the stored row moved past our base (another tab,
 * device, or an earlier save from this client), re-read the current
 * base and retry the same write against it, silently. The local state
 * being saved is the user's current intent, so it wins; only a
 * non-conflict failure — or conflicts that keep coming after bounded
 * retries — surfaces to the caller (sync-status element).
 */

export function isConflictError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const shaped = error as {
    data?: { code?: unknown; httpStatus?: unknown };
    shape?: { data?: { code?: unknown; httpStatus?: unknown } };
    message?: unknown;
  };
  const data = shaped.data ?? shaped.shape?.data;
  return (
    data?.code === 'CONFLICT' ||
    data?.httpStatus === 409 ||
    (typeof shaped.message === 'string' && shaped.message.includes('Record changed since'))
  );
}

/** Current row version named in the server's conflict message. */
function conflictCurrentBase(error: unknown): string | undefined {
  const message = (error as { message?: unknown })?.message;
  if (typeof message !== 'string') return undefined;
  return /current updatedAt is (\S+)/.exec(message)?.[1];
}

export async function saveWithConflictRetry<T>(
  save: (baseUpdatedAt: string | undefined) => Promise<T>,
  fetchCurrentBase: () => Promise<string | undefined>,
  initialBase: string | undefined,
  maxRetries = 4,
): Promise<T> {
  let base = initialBase;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await save(base);
    } catch (error) {
      if (!isConflictError(error) || attempt >= maxRetries) throw error;
      // Re-read, but never regress below the version the server just
      // named in the conflict (a racing read can still be stale).
      const fetched = await fetchCurrentBase().catch(() => undefined);
      const named = conflictCurrentBase(error);
      base =
        fetched && named
          ? new Date(named).getTime() > new Date(fetched).getTime()
            ? named
            : fetched
          : (fetched ?? named ?? base);
    }
  }
}
