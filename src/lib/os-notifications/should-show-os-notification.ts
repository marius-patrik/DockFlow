import { isQuietHour } from '../notification-preferences/is-quiet-hour';
import type {
  OsNotificationInput,
  OsNotificationPreferences,
  OsNotificationWindowState,
} from './os-notification-preferences';

/**
 * The one decision every OS banner passes through (UX phase 25).
 * Category toggles already happened at the phase-23 toast gate;
 * this adds the OS-specific silence rules: opt-in off, permission
 * not granted, loading toasts (their success/error resolution
 * banners instead — the long-task case), no string title to show,
 * quiet hours for every category (a warning breaks through
 * visually, it does not banner at 3am — same rule as sound cues),
 * and, while only-when-away is on, a visible focused window where
 * the toast itself is already in front of the user.
 */
export function shouldShowOsNotification(
  input: OsNotificationInput,
  windowState: OsNotificationWindowState,
  preferences: OsNotificationPreferences,
  date: Date,
): boolean {
  if (!preferences.enabled) return false;
  if (windowState.permission !== 'granted') return false;
  if (input.type === 'loading') return false;
  if (typeof input.title !== 'string' || input.title.trim() === '') return false;
  if (
    preferences.quietHours &&
    isQuietHour(date.getHours(), preferences.quietHoursStart, preferences.quietHoursEnd)
  ) {
    return false;
  }
  if (preferences.onlyWhenAway && windowState.visible && windowState.focused) return false;
  return true;
}
