import { clampHour } from '../notification-preferences/is-quiet-hour';
import {
  DEFAULT_OS_NOTIFICATION_PREFERENCES,
  type OsNotificationPreferences,
} from './os-notification-preferences';

/**
 * Settings record → typed OS notification preferences. Anything that
 * is not an explicit boolean/hour falls back to the stock default,
 * so a junk or partial record can never opt the user in by accident.
 */
export function resolveOsNotificationPreferences(
  values: Record<string, unknown>,
): OsNotificationPreferences {
  const toggle = (key: string, fallback: boolean): boolean =>
    typeof values[key] === 'boolean' ? values[key] : fallback;
  const stock = DEFAULT_OS_NOTIFICATION_PREFERENCES;
  return {
    enabled: toggle('general.osNotificationsEnabled', stock.enabled),
    onlyWhenAway: toggle('general.osNotificationsOnlyWhenAway', stock.onlyWhenAway),
    quietHours: toggle('general.quietHours', stock.quietHours),
    quietHoursStart: clampHour(values['general.quietHoursStart'], stock.quietHoursStart),
    quietHoursEnd: clampHour(values['general.quietHoursEnd'], stock.quietHoursEnd),
  };
}
