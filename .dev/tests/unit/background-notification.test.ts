import { describe, expect, test } from 'bun:test';
import { resolveAgentNotification } from '@dockflow/plugin-agent/functions/agent-notifications/resolve-agent-notification';
import { resolveBackgroundNotification } from '@/lib/background-notifications/resolve-background-notification';
import { resolveNotificationPreferences } from '@/lib/notification-preferences/resolve-notification-preferences';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';

/**
 * Long terminal commands notify when away (UX §13, salvaged from
 * PR #884): the threshold setting filters quick runs, the enable
 * setting silences every background surface, and agent turns keep
 * notifying regardless of duration.
 */
describe('resolveBackgroundNotification', () => {
  const away = { enabled: true, documentHidden: false, panelActive: false };

  test('a long command finishing away notifies transiently', () => {
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'complete',
        durationMs: 30_000,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
  });

  test('a long command failing away notifies as an error that stays longer', () => {
    expect(
      resolveBackgroundNotification({
        ...away,
        outcome: 'failed',
        durationMs: 30_000,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'error', timeoutMs: 12000 });
  });

  test('a command under the threshold finishes silently, zero threshold notifies every run', () => {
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
        durationMs: 200,
        minDurationMs: 0,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
  });

  test('watching the panel is its own notification; a hidden window notifies', () => {
    expect(
      resolveBackgroundNotification({
        enabled: true,
        documentHidden: false,
        panelActive: true,
        outcome: 'complete',
        durationMs: 30_000,
        minDurationMs: 10_000,
      }),
    ).toBeNull();
    expect(
      resolveBackgroundNotification({
        enabled: true,
        documentHidden: true,
        panelActive: true,
        outcome: 'complete',
        durationMs: 30_000,
        minDurationMs: 10_000,
      }),
    ).toEqual({ type: 'success', timeoutMs: 8000 });
  });

  test('the enable setting silences terminal and agent notifications alike', () => {
    expect(
      resolveBackgroundNotification({
        ...away,
        enabled: false,
        outcome: 'complete',
        durationMs: 30_000,
        minDurationMs: 0,
      }),
    ).toBeNull();
    expect(
      resolveAgentNotification({
        kind: 'complete',
        documentHidden: true,
        panelActive: false,
        enabled: false,
      }),
    ).toBeNull();
    expect(
      resolveAgentNotification({ kind: 'permission', documentHidden: true, panelActive: false }),
    ).toEqual({ type: 'warning', timeoutMs: undefined });
  });

  test('settings resolve to stock defaults and clamp the threshold', () => {
    expect(SETTING_DEFAULTS['general.backgroundTaskNotifications']).toBe(true);
    expect(SETTING_DEFAULTS['general.backgroundTaskMinSeconds']).toBe(10);
    const stock = resolveNotificationPreferences({});
    expect(stock.backgroundTasks).toBe(true);
    expect(stock.backgroundTaskMinSeconds).toBe(10);
    expect(
      resolveNotificationPreferences({ 'general.backgroundTaskMinSeconds': 9999 })
        .backgroundTaskMinSeconds,
    ).toBe(300);
    expect(
      resolveNotificationPreferences({ 'general.backgroundTaskNotifications': false })
        .backgroundTasks,
    ).toBe(false);
  });
});
