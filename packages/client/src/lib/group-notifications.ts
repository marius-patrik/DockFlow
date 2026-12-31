import {
  DATE_BUCKET_ORDER,
  type NotificationGroupBy,
  type NotificationLike,
} from '@dockflow/lib/github-search';

function dateBucket(iso: string, now: Date): string {
  const date = new Date(iso);
  const startOfDay = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  if (days < 30) return 'This month';
  return 'Older';
}

export function groupNotifications<T extends NotificationLike>(
  items: T[],
  groupBy: NotificationGroupBy,
  now = new Date(),
): Array<{ label: string; items: T[] }> {
  if (groupBy === 'none') return items.length ? [{ label: '', items }] : [];
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const label = groupBy === 'repo' ? item.repoFullName : dateBucket(item.updatedAt, now);
    const bucket = groups.get(label);
    if (bucket) bucket.push(item);
    else groups.set(label, [item]);
  }
  const entries = [...groups.entries()].map(([label, groupItems]) => ({
    label,
    items: groupItems,
  }));
  if (groupBy === 'date')
    entries.sort((a, b) => DATE_BUCKET_ORDER.indexOf(a.label) - DATE_BUCKET_ORDER.indexOf(b.label));
  else
    entries.sort((a, b) =>
      (b.items[0]?.updatedAt ?? '').localeCompare(a.items[0]?.updatedAt ?? ''),
    );
  return entries;
}
