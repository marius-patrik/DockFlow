import {
  DEFAULT_OS_NOTIFICATION_PREFERENCES,
  type OsNotificationPreferences,
} from './os-notification-preferences';

/**
 * Live registry for OS notifications (UX phase 25). `applySettings`
 * pushes resolved preferences in; the toast manager calls
 * `announceOsNotification` only for toasts that pass the phase-23
 * gate, so a banner can never announce a suppressed notification.
 * The in-app mirror is the notification-centre record every toast
 * already writes. Where the Notification API is absent (or
 * permission is denied) everything is a silent no-op.
 */
export let current: OsNotificationPreferences = DEFAULT_OS_NOTIFICATION_PREFERENCES;

export function setCurrent(next: OsNotificationPreferences): void {
  current = next;
}
