import { describe, expect, test } from 'bun:test';
import { clampDockDelay } from '../../src/lib/dock-rail/clamp-dock-delay';
import { magnificationScaleAt } from '../../src/lib/dock-rail/magnification-scale-at';
import { resolveRailOverflow } from '../../src/lib/dock-rail/resolve-rail-overflow';

describe('dock rail styling', () => {
  test('magnification falloff spreads lift over falloff icon widths', () => {
    expect(magnificationScaleAt(0, 44, 2.2, 1.55)).toBeCloseTo(1.55);
    expect(magnificationScaleAt(44 * 2.2, 44, 2.2, 1.55)).toBe(1);
    expect(magnificationScaleAt(44, 44, 1, 2)).toBe(1);
    expect(magnificationScaleAt(44, 44, 4, 2)).toBeCloseTo(1.75);
    expect(magnificationScaleAt(9999, 44, 99, 2)).toBe(1);
  });
  test('delays clamp to schema range, junk is immediate', () => {
    expect(clampDockDelay(250)).toBe(250);
    expect(clampDockDelay(-5)).toBe(0);
    expect(clampDockDelay(99999)).toBe(2000);
    expect(clampDockDelay('x')).toBe(0);
    expect(clampDockDelay(undefined)).toBe(0);
  });
  test('rail overflow resolves shrink only when set', () => {
    expect(resolveRailOverflow('shrink')).toBe('shrink');
    expect(resolveRailOverflow('scroll')).toBe('scroll');
    expect(resolveRailOverflow(undefined)).toBe('scroll');
  });
});
