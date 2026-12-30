import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** Serialise operations per clone directory. */
const locks = new Map<string, Promise<unknown>>();
export function withWikiLock<T>(key: string, run: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const next = previous.then(run, run);
  locks.set(
    key,
    next.catch((error: unknown) => {
      ignoreCaughtError(
        'with wiki lock',
        error,
        'the original caller owns this failure; this only waits for settlement',
      );
    }),
  );
  return next;
}
