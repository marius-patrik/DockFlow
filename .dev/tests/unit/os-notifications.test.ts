import { describe, expect, test } from 'bun:test';
import { osNotificationPayload } from '../../../packages/client/src/lib/os-notifications/os-notification-payload';
import {
  DEFAULT_OS_NOTIFICATION_PREFERENCES,
  type OsNotificationPreferences,
  type OsNotificationWindowState,
} from '../../../packages/client/src/lib/os-notifications/os-notification-preferences';
import { resolveOsNotificationPreferences } from '../../../packages/client/src/lib/os-notifications/resolve-os-notification-preferences';
import { shouldShowOsNotification } from '../../../packages/client/src/lib/os-notifications/should-show-os-notification';

const at = (hour: number) => new Date(2026, 11, 27, hour, 30);
const on: OsNotificationPreferences = { ...DEFAULT_OS_NOTIFICATION_PREFERENCES, enabled: true };
const away: OsNotificationWindowState = { permission: 'granted', visible: false, focused: false };
const here: OsNotificationWindowState = { permission: 'granted', visible: true, focused: true };
const done = { id: 't1', type: 'success', title: 'Import finished' };

describe('os notifications', () => {
  test('stock defaults are silent and junk resolves to stock', () => {
    expect(DEFAULT_OS_NOTIFICATION_PREFERENCES.enabled).toBe(false);
    expect(shouldShowOsNotification(done, away, DEFAULT_OS_NOTIFICATION_PREFERENCES, at(12))).toBe(
      false,
    );
    expect(resolveOsNotificationPreferences({})).toEqual(DEFAULT_OS_NOTIFICATION_PREFERENCES);
    expect(
      resolveOsNotificationPreferences({
        'general.osNotificationsEnabled': 'yes',
        'general.osNotificationsOnlyWhenAway': 0,
        'general.quietHoursStart': 'late',
      }),
    ).toEqual(DEFAULT_OS_NOTIFICATION_PREFERENCES);
    expect(
      resolveOsNotificationPreferences({
        'general.osNotificationsEnabled': true,
        'general.osNotificationsOnlyWhenAway': false,
        'general.quietHours': true,
        'general.quietHoursStart': 23,
        'general.quietHoursEnd': 6,
      }),
    ).toEqual({
      enabled: true,
      onlyWhenAway: false,
      quietHours: true,
      quietHoursStart: 23,
      quietHoursEnd: 6,
    });
  });

  test('permission must be granted; loading and titleless toasts never banner', () => {
    expect(shouldShowOsNotification(done, away, on, at(12))).toBe(true);
    for (const permission of ['denied', 'default', 'unsupported']) {
      expect(shouldShowOsNotification(done, { ...away, permission }, on, at(12))).toBe(false);
    }
    expect(shouldShowOsNotification({ ...done, type: 'loading' }, away, on, at(12))).toBe(false);
    expect(shouldShowOsNotification({ ...done, title: '' }, away, on, at(12))).toBe(false);
    expect(shouldShowOsNotification({ ...done, title: '   ' }, away, on, at(12))).toBe(false);
    expect(shouldShowOsNotification({ ...done, title: 42 }, away, on, at(12))).toBe(false);
    expect(
      shouldShowOsNotification({ type: 'error', title: 'Build failed' }, away, on, at(12)),
    ).toBe(true);
  });

  test('only-when-away: visible+focused stays silent, either alone banners', () => {
    expect(shouldShowOsNotification(done, here, on, at(12))).toBe(false);
    expect(shouldShowOsNotification(done, { ...here, focused: false }, on, at(12))).toBe(true);
    expect(shouldShowOsNotification(done, { ...here, visible: false }, on, at(12))).toBe(true);
    const always = { ...on, onlyWhenAway: false };
    expect(shouldShowOsNotification(done, here, always, at(12))).toBe(true);
  });

  test('quiet hours silence every category, wrap-aware', () => {
    const quiet = { ...on, quietHours: true, quietHoursStart: 22, quietHoursEnd: 7 };
    for (const type of ['success', 'info', 'warning', 'error']) {
      expect(shouldShowOsNotification({ ...done, type }, away, quiet, at(23))).toBe(false);
      expect(shouldShowOsNotification({ ...done, type }, away, quiet, at(3))).toBe(false);
      expect(shouldShowOsNotification({ ...done, type }, away, quiet, at(12))).toBe(true);
    }
    const emptyWindow = { ...quiet, quietHoursStart: 22, quietHoursEnd: 22 };
    expect(shouldShowOsNotification(done, away, emptyWindow, at(23))).toBe(true);
  });

  test('payload collapses, caps, tags stably and stays silent', () => {
    const payload = osNotificationPayload({
      id: 'abc',
      type: 'success',
      title: '  Import\n finished  ',
      description: '1,204 rows\timported',
    });
    expect(payload).toEqual({
      title: 'Import finished',
      body: '1,204 rows imported',
      tag: 'dockflow-toast-abc',
      silent: true,
    });
    const long = osNotificationPayload({
      type: 'error',
      title: 'x'.repeat(200),
      description: 'y'.repeat(400),
    });
    expect(long.title.length).toBe(120);
    expect(long.title.endsWith('…')).toBe(true);
    expect(long.body.length).toBe(240);
    expect(long.tag.startsWith('dockflow-toast-error-')).toBe(true);
    expect(osNotificationPayload({ title: 'Hi' }).body).toBe('');
    expect(osNotificationPayload({ title: 'Hi', description: 7 }).body).toBe('');
  });
});
