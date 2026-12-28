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
