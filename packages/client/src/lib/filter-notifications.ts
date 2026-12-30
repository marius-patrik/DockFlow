import type { NotificationLike } from '@dockflow/lib/github-search';

export function filterNotifications<T extends NotificationLike>(items: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) =>
    [item.subjectTitle, item.repoFullName, item.reason, item.subjectType]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}
