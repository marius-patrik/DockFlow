import { describe, expect, test } from 'bun:test';
import { resolveUiScale } from '../../src/lib/ui-scale/resolve-ui-scale';
import { stepUiScale } from '../../src/lib/ui-scale/step-ui-scale';

describe('ui scale', () => {
  test('resolve clamps and defaults junk to 100', () => {
    expect(resolveUiScale(110)).toBe(110);
    expect(resolveUiScale(79)).toBe(80);
    expect(resolveUiScale(999)).toBe(150);
    expect(resolveUiScale(112.6)).toBe(113);
    expect(resolveUiScale('110')).toBe(100);
    expect(resolveUiScale(undefined)).toBe(100);
    expect(resolveUiScale(Number.NaN)).toBe(100);
  });
  test('step walks the zoom levels and sticks at the ends', () => {
    expect(stepUiScale(100, 1)).toBe(110);
    expect(stepUiScale(110, 1)).toBe(125);
    expect(stepUiScale(150, 1)).toBe(150);
    expect(stepUiScale(100, -1)).toBe(90);
    expect(stepUiScale(80, -1)).toBe(80);
    expect(stepUiScale(113, 1)).toBe(125);
    expect(stepUiScale(113, -1)).toBe(110);
    expect(stepUiScale(undefined, 1)).toBe(110);
  });
});
