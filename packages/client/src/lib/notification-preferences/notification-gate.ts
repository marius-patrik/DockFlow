import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from './notification-preferences';
import { shouldShowNotification } from './should-show-notification';

/**
 * Live registry for the toast gate (UX phase 23). `applySettings` —
 * the single settings entry point — pushes resolved preferences in;
 * the toast manager in `ui/toast.tsx` consults them per toast. This
 * module imports nothing from settings or the UI, so neither side
 * cycles. Before settings load, stock defaults apply (all show).
 */
let current: NotificationPreferences = DEFAULT_NOTIFICATION_PREFERENCES;

export function setNotificationPreferences(preferences: NotificationPreferences): void {
  current = preferences;
}

/** Live background-task notification settings (UX §13). */
export function backgroundNotificationSettings(): { enabled: boolean; minDurationMs: number } {
  return {
    enabled: current.backgroundTasks,
    minDurationMs: current.backgroundTaskMinSeconds * 1000,
  };
}

export function notificationAllowed(type: string | undefined, date: Date = new Date()): boolean {
  return shouldShowNotification(type, current, date);
}
