import type { NotificationRecord } from './notifications';

export function unreadNotificationCount(list: readonly NotificationRecord[]): number {
  return list.reduce((count, entry) => count + (entry.read ? 0 : 1), 0);
}
