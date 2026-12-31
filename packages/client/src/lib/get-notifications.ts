import { type NotificationRecord, notificationsState } from './notifications';

export function getNotifications(): NotificationRecord[] {
  return notificationsState.records;
}
