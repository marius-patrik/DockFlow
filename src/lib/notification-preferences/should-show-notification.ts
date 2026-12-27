import { isQuietHour } from './is-quiet-hour';
import { notificationCategory } from './notification-category';
import type { NotificationPreferences } from './notification-preferences';

/**
 * The one decision every toast passes through. A disabled category
 * never shows. Quiet hours hide success/info only — warning and
 * error always break through, because silence must never swallow a
 * problem; turning those categories off explicitly is honoured above.
 */
export function shouldShowNotification(
  type: string | undefined,
  preferences: NotificationPreferences,
  date: Date,
): boolean {
  const category = notificationCategory(type);
  if (!preferences[category]) return false;
  if (!preferences.quietHours) return true;
  if (category === 'warning' || category === 'error') return true;
  return !isQuietHour(date.getHours(), preferences.quietHoursStart, preferences.quietHoursEnd);
}
