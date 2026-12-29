import { describe, expect, test } from 'bun:test';
import { resolveBackgroundNotification } from '@/lib/background-notifications/resolve-background-notification';
import { resolveNotificationPreferences } from '@/lib/notification-preferences/resolve-notification-preferences';

const away = { enabled: true, documentHidden: false, panelActive: false };

describe('resolveBackgroundNotification', () => {
  test('completion away from the panel notifies transiently', () => {
    expect(resolveBackgroundNotification({ ...away, outcome: 'complete' })).toEqual({
      type: 'success',
      timeoutMs: 8000,
    });
    expect(
      resolveBackgroundNotification({
        enabled: true,
        outcome: 'complete',
        documentHidden: true,
        panelActive: true,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
  });

  test('failure away from the panel notifies as an error that stays longer', () => {
    expect(resolveBackgroundNotification({ ...away, outcome: 'failed' })).toEqual({
      type: 'error',
      timeoutMs: 12000,
    });
  });

  test('permission away from the panel waits for the user', () => {
    expect(
      resolveBackgroundNotification({
        enabled: true,
        outcome: 'permission',
        documentHidden: true,
        panelActive: false,
      }),
    ).toEqual({ type: 'warning', timeoutMs: undefined });
  });

  test('watching the panel is its own notification', () => {
    for (const outcome of ['complete', 'failed', 'permission'] as const) {
      expect(
        resolveBackgroundNotification({
          enabled: true,
          outcome,
          documentHidden: false,
          panelActive: true,
        }),
      ).toBeNull();
    }
  });

  test('the background-task setting silences every outcome', () => {
    for (const outcome of ['complete', 'failed', 'permission'] as const) {
      expect(resolveBackgroundNotification({ ...away, enabled: false, outcome })).toBeNull();
    }
  });

  test('long-task threshold filters quick runs and admits long ones', () => {
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'complete',
        durationMs: 2_000,
        minDurationMs: 10_000,
      }),
    ).toBeNull();
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'complete',
        durationMs: 10_000,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'failed',
        durationMs: 45_000,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'error', timeoutMs: 12000 });
    // Zero threshold: every run notifies.
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'complete',
        durationMs: 1,
        minDurationMs: 0,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
    // Permission requests are never duration-filtered.
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'permission',
        durationMs: 1,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'warning', timeoutMs: undefined });
  });

  test('background settings resolve from the settings record, junk falls back', () => {
    const resolved = resolveNotificationPreferences({
      'general.backgroundTaskNotifications': false,
      'general.backgroundTaskMinSeconds': 30,
    });
    expect(resolved.backgroundTasks).toBe(false);
    expect(resolved.backgroundTaskMinSeconds).toBe(30);
    const junk = resolveNotificationPreferences({
      'general.backgroundTaskNotifications': 'yes',
      'general.backgroundTaskMinSeconds': 'long',
    });
    expect(junk.backgroundTasks).toBe(true);
    expect(junk.backgroundTaskMinSeconds).toBe(10);
    expect(
      resolveNotificationPreferences({ 'general.backgroundTaskMinSeconds': 9999 })
        .backgroundTaskMinSeconds,
    ).toBe(300);
    expect(
      resolveNotificationPreferences({ 'general.backgroundTaskMinSeconds': -5 })
        .backgroundTaskMinSeconds,
    ).toBe(0);
  });
});
