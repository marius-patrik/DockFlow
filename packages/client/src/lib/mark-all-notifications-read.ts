import type { NotificationRecord } from './notifications';

export function markAllNotificationsRead(
  list: readonly NotificationRecord[],
): NotificationRecord[] {
  // Opening the centre reads history; a pending decision stays
  // unread until its action runs.
  return list.map((entry) => (entry.read || entry.decision ? entry : { ...entry, read: true }));
}
