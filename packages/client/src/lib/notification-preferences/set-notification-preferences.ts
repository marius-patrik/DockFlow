import { notificationGateState } from './notification-gate';
import type { NotificationPreferences } from './notification-preferences';

export function setNotificationPreferences(preferences: NotificationPreferences): void {
  notificationGateState.current = preferences;
}
