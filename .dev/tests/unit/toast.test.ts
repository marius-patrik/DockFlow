import { describe, expect, test } from 'bun:test';
import { applyToastRules } from '@/lib/toast/apply-toast-rules';
import { resolveToastDurationMs } from '@/lib/toast/resolve-toast-duration';
import { resolveToastPosition, TOAST_POSITIONS } from '@/lib/toast/resolve-toast-position';

describe('resolveToastPosition', () => {
  test('accepts every declared position', () => {
    for (const position of TOAST_POSITIONS) {
      expect(resolveToastPosition(position)).toBe(position);
    }
  });

  test('junk falls back to bottom-right (stock)', () => {
    expect(resolveToastPosition(undefined)).toBe('bottom-right');
    expect(resolveToastPosition('middle')).toBe('bottom-right');
    expect(resolveToastPosition(42)).toBe('bottom-right');
  });
});

describe('resolveToastDurationMs', () => {
  test('seconds convert to milliseconds', () => {
    expect(resolveToastDurationMs(6)).toBe(6000);
    expect(resolveToastDurationMs(2)).toBe(2000);
    expect(resolveToastDurationMs(30)).toBe(30000);
  });

  test('clamps outside 2-30 seconds', () => {
    expect(resolveToastDurationMs(0)).toBe(2000);
    expect(resolveToastDurationMs(120)).toBe(30000);
  });

  test('junk falls back to the stock 6 seconds', () => {
    expect(resolveToastDurationMs(undefined)).toBe(6000);
    expect(resolveToastDurationMs('6')).toBe(6000);
    expect(resolveToastDurationMs(Number.NaN)).toBe(6000);
  });
});

describe('applyToastRules', () => {
  test('errors and warnings announce urgently, the rest politely', () => {
    expect(applyToastRules({ type: 'error' }).priority).toBe('high');
    expect(applyToastRules({ type: 'warning' }).priority).toBe('high');
    expect(applyToastRules({ type: 'success' }).priority).toBe('low');
    expect(applyToastRules({}).priority).toBe('low');
  });

  test('an action toast stays until acted on or closed', () => {
    const ruled = applyToastRules({
      type: 'success',
      actionProps: { children: 'Undo' },
    });
    expect(ruled.timeout).toBe(0);
  });

  test('explicit caller priority and timeout win', () => {
    const ruled = applyToastRules({
      type: 'error',
      priority: 'low',
      timeout: 3000,
      actionProps: { children: 'Retry' },
    });
    expect(ruled.priority).toBe('low');
    expect(ruled.timeout).toBe(3000);
  });

  test('plain toasts keep the provider timeout and input is untouched', () => {
    const input = { type: 'info', title: 'Saved' };
    const ruled = applyToastRules(input);
    expect(ruled.timeout).toBeUndefined();
    expect(ruled.title).toBe('Saved');
    expect(input).toEqual({ type: 'info', title: 'Saved' });
  });
});

describe('decision toasts route to the inbox (§13)', () => {
  test('error/warning with an action is a decision; the rest is not', async () => {
    const { isDecisionToast } = await import('@/lib/toast/is-decision-toast');
    expect(isDecisionToast({ type: 'error', actionProps: { children: 'Retry' } })).toBe(true);
    expect(isDecisionToast({ type: 'warning', actionProps: { children: 'Open' } })).toBe(true);
    expect(isDecisionToast({ type: 'success', actionProps: { children: 'Undo' } })).toBe(false);
    expect(isDecisionToast({ type: 'error' })).toBe(false);
  });

  test('a decision survives read-all, clear-all and the cap until its action runs', async () => {
    const { appendNotification } = await import('@/lib/append-notification');
    const { clearNotifications } = await import('@/lib/clear-notifications');
    const { getNotifications } = await import('@/lib/get-notifications');
    const { markAllNotificationsRead } = await import('@/lib/mark-all-notifications-read');
    const { markNotificationsRead } = await import('@/lib/mark-notifications-read');
    const { recordNotification } = await import('@/lib/record-notification');
    const { runNotificationAction } = await import('@/lib/run-notification-action');
    let ran = 0;
    recordNotification({
      toastId: 'decision-test-1',
      title: 'Agent is waiting for permission',
      type: 'warning',
      decision: true,
      action: { label: 'Open conversation', onClick: () => ran++ },
    });
    recordNotification({ toastId: 'history-test-1', title: 'Saved', type: 'success' });
    markNotificationsRead();
    clearNotifications();
    const kept = getNotifications().filter((entry) => entry.toastId?.includes('-test-1'));
    expect(kept.map((entry) => entry.title)).toEqual(['Agent is waiting for permission']);
    expect(kept[0]?.read).toBe(false);
    expect(kept[0]?.actionLabel).toBe('Open conversation');
    // Cap trims history, never the pending decision.
    const capped = appendNotification(kept, { id: 999, title: 'Newer', at: 1, read: false }, 0);
    expect(capped.map((entry) => entry.title)).toEqual(['Agent is waiting for permission']);
    expect(markAllNotificationsRead(kept)[0]?.read).toBe(false);
    // Running the action from the inbox resolves the entry.
    const id = kept[0]?.id ?? -1;
    expect(runNotificationAction(id)).toBe(true);
    expect(ran).toBe(1);
    expect(getNotifications().some((entry) => entry.toastId === 'decision-test-1')).toBe(false);
  });
});
