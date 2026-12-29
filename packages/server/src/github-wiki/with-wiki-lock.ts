/** Serialise operations per clone directory. */
const locks = new Map<string, Promise<unknown>>();
export function withWikiLock<T>(key: string, run: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const next = previous.then(run, run);
  locks.set(
    key,
    next.catch(() => undefined),
  );
  return next;
}
