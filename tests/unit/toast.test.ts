import { describe, expect, test } from 'bun:test';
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
