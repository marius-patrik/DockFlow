import { isConflictError } from './is-conflict-error';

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
