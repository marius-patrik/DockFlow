import { describe, expect, test } from 'bun:test';
import { layoutShiftVerdict } from '../../src/lib/perf/layout-shift-verdict';

const shift = (value: number, hadRecentInput = false) => ({ value, hadRecentInput });

describe('layoutShiftVerdict', () => {
  test('a stable shell with no shifts passes', () => {
    expect(layoutShiftVerdict([], 0.1)).toBe('pass');
    expect(layoutShiftVerdict([shift(0.02), shift(0.03)], 0.1)).toBe('pass');
  });

  test('shifts the user just caused by input do not count', () => {
    expect(layoutShiftVerdict([shift(0.5, true), shift(0.04)], 0.1)).toBe('pass');
  });

  test('content jumping past budget warns', () => {
    expect(layoutShiftVerdict([shift(0.08), shift(0.08)], 0.1)).toBe('warn');
  });

  test('a shift storm past 4x budget fails', () => {
    expect(layoutShiftVerdict([shift(0.2), shift(0.25)], 0.1)).toBe('fail');
  });

  test('an unobserved client fails instead of reading stable', () => {
    expect(layoutShiftVerdict(null, 0.1)).toBe('fail');
  });
});
