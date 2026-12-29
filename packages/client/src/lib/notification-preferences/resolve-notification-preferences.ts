import { clampHour } from './is-quiet-hour';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from './notification-preferences';

/**
 * Settings record → typed notification preferences. Anything that is
 * not an explicit boolean/hour falls back to the stock default, so a
 * junk or partial record can never silence notifications by accident.
 */
export function resolveNotificationPreferences(
  values: Record<string, unknown>,
): NotificationPreferences {
  const toggle = (key: string, fallback: boolean): boolean =>
    typeof values[key] === 'boolean' ? values[key] : fallback;
  const stock = DEFAULT_NOTIFICATION_PREFERENCES;
  return {
    success: toggle('general.notifySuccess', stock.success),
    info: toggle('general.notifyInfo', stock.info),
    warning: toggle('general.notifyWarning', stock.warning),
    error: toggle('general.notifyError', stock.error),
    quietHours: toggle('general.quietHours', stock.quietHours),
    quietHoursStart: clampHour(values['general.quietHoursStart'], stock.quietHoursStart),
    quietHoursEnd: clampHour(values['general.quietHoursEnd'], stock.quietHoursEnd),
    backgroundTasks: toggle('general.backgroundTaskNotifications', stock.backgroundTasks),
    backgroundTaskMinSeconds: clampBackgroundTaskMinSeconds(
      values['general.backgroundTaskMinSeconds'],
      stock.backgroundTaskMinSeconds,
    ),
  };
}

/** Long-task threshold in whole seconds, 0 (every run) to 300. */
function clampBackgroundTaskMinSeconds(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(300, Math.max(0, Math.round(value)));
}
