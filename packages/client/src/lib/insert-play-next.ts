/** Insert items to play next (right after the current entry),
 * distinct from appending to the queue end. Duplicates of queued
 * targets are allowed here — play-next means play it again next. */
export function insertPlayNext<T>(queue: T[], currentIndex: number, items: T[]): T[] {
  const at = Math.max(0, Math.min(currentIndex + 1, queue.length));
  return [...queue.slice(0, at), ...items, ...queue.slice(at)];
}
