import { describe, expect, test } from 'bun:test';
import { isQuietHour } from '../../../packages/client/src/lib/notification-preferences/is-quiet-hour';
import { notificationCategory } from '../../../packages/client/src/lib/notification-preferences/notification-category';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../../../packages/client/src/lib/notification-preferences/notification-preferences';
import { resolveNotificationPreferences } from '../../../packages/client/src/lib/notification-preferences/resolve-notification-preferences';
import { shouldShowNotification } from '../../../packages/client/src/lib/notification-preferences/should-show-notification';

const at = (hour: number) => new Date(2026, 11, 27, hour, 30);
const stock = DEFAULT_NOTIFICATION_PREFERENCES;

describe('notification preferences', () => {
  test('toast types map to categories, untyped and loading count as info', () => {
    expect(notificationCategory('success')).toBe('success');
    expect(notificationCategory('warning')).toBe('warning');
    expect(notificationCategory('error')).toBe('error');
    expect(notificationCategory('info')).toBe('info');
    expect(notificationCategory('loading')).toBe('info');
    expect(notificationCategory(undefined)).toBe('info');
    expect(notificationCategory('something-else')).toBe('info');
  });

  test('quiet window wraps midnight and end is exclusive', () => {
    expect(isQuietHour(22, 22, 7)).toBe(true);
    expect(isQuietHour(23, 22, 7)).toBe(true);
    expect(isQuietHour(0, 22, 7)).toBe(true);
    expect(isQuietHour(6, 22, 7)).toBe(true);
    expect(isQuietHour(7, 22, 7)).toBe(false);
    expect(isQuietHour(21, 22, 7)).toBe(false);
    expect(isQuietHour(12, 9, 17)).toBe(true);
    expect(isQuietHour(17, 9, 17)).toBe(false);
  });

  test('start equal to end is never quiet, junk hours clamp', () => {
    expect(isQuietHour(22, 22, 22)).toBe(false);
    expect(isQuietHour(0, 0, 0)).toBe(false);
    expect(isQuietHour(23, 99, -5)).toBe(true);
    expect(isQuietHour(Number.NaN, 22, 7)).toBe(true);
  });

  test('junk settings resolve to stock defaults', () => {
    expect(resolveNotificationPreferences({})).toEqual(stock);
    expect(
      resolveNotificationPreferences({
        'general.notifySuccess': 'no',
        'general.quietHours': 1,
        'general.quietHoursStart': 'late',
        'general.quietHoursEnd': 99,
      }),
    ).toEqual({ ...stock, quietHoursEnd: 23 });
    expect(
      resolveNotificationPreferences({
        'general.notifyInfo': false,
        'general.quietHours': true,
        'general.quietHoursStart': 23,
        'general.quietHoursEnd': 6,
      }),
    ).toEqual({ ...stock, info: false, quietHours: true, quietHoursStart: 23, quietHoursEnd: 6 });
  });

  test('stock preferences show everything at any hour', () => {
    for (const type of ['success', 'info', 'warning', 'error', 'loading', undefined]) {
      expect(shouldShowNotification(type, stock, at(3))).toBe(true);
    }
  });

  test('a disabled category never shows, others are unaffected', () => {
    const prefs = { ...stock, success: false, info: false };
    expect(shouldShowNotification('success', prefs, at(12))).toBe(false);
    expect(shouldShowNotification(undefined, prefs, at(12))).toBe(false);
    expect(shouldShowNotification('loading', prefs, at(12))).toBe(false);
    expect(shouldShowNotification('warning', prefs, at(12))).toBe(true);
    expect(shouldShowNotification('error', prefs, at(12))).toBe(true);
  });

  test('quiet hours hide success and info, warning and error break through', () => {
    const prefs = { ...stock, quietHours: true };
    expect(shouldShowNotification('success', prefs, at(23))).toBe(false);
    expect(shouldShowNotification('info', prefs, at(2))).toBe(false);
    expect(shouldShowNotification(undefined, prefs, at(2))).toBe(false);
    expect(shouldShowNotification('warning', prefs, at(2))).toBe(true);
    expect(shouldShowNotification('error', prefs, at(2))).toBe(true);
    expect(shouldShowNotification('success', prefs, at(12))).toBe(true);
  });

  test('explicitly disabling error is honoured even in quiet hours', () => {
    const prefs = { ...stock, error: false, quietHours: true };
    expect(shouldShowNotification('error', prefs, at(12))).toBe(false);
    expect(shouldShowNotification('error', prefs, at(2))).toBe(false);
  });
});
