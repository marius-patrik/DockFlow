import { RECENT_CAP, type RecentMedia } from './video-open';

/** Add/reopen a recent entry: deduped by target, pinned entries keep
 * their pin and sort first, list capped (pinned never evicted). */
export function addRecentMedia(
  list: RecentMedia[],
  entry: Omit<RecentMedia, 'pinned'> & { pinned?: boolean },
): RecentMedia[] {
  const prior = list.find((item) => item.target === entry.target);
  const merged: RecentMedia = {
    ...entry,
    pinned: entry.pinned ?? prior?.pinned ?? false,
  };
  const rest = list.filter((item) => item.target !== entry.target);
  const sorted = [merged, ...rest].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastOpenedAt - a.lastOpenedAt,
  );
  const pinned = sorted.filter((item) => item.pinned);
  const unpinned = sorted.filter((item) => !item.pinned);
  return [...pinned, ...unpinned.slice(0, Math.max(0, RECENT_CAP - pinned.length))];
}
