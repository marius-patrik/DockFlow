import { markAllNotificationsRead } from './mark-all-notifications-read';
import { notificationsState } from './notifications';
import { emit } from './notifications-emit';
import { unreadNotificationCount } from './unread-notification-count';

export function markNotificationsRead(): void {
  if (unreadNotificationCount(notificationsState.records) === 0) return;
  notificationsState.records = markAllNotificationsRead(notificationsState.records);
  emit();
}
