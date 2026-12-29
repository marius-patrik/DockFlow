import { describe, expect, test } from 'bun:test';
import { clampDockDelay } from '../../../packages/client/src/lib/dock-rail/clamp-dock-delay';
import { magnificationScaleAt } from '../../../packages/client/src/lib/dock-rail/magnification-scale-at';
import { partitionRailOverflow } from '../../../packages/client/src/lib/dock-rail/partition-rail-overflow';
import { resolveRailOverflow } from '../../../packages/client/src/lib/dock-rail/resolve-rail-overflow';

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
  test('rail overflow resolves shrink/menu only when set', () => {
    expect(resolveRailOverflow('shrink')).toBe('shrink');
    expect(resolveRailOverflow('menu')).toBe('menu');
    expect(resolveRailOverflow('scroll')).toBe('scroll');
    expect(resolveRailOverflow('junk')).toBe('scroll');
    expect(resolveRailOverflow(undefined)).toBe('scroll');
  });
  test('overflow partition: all fit means no menu slot reserved', () => {
    const ids = ['a', 'b', 'c'];
    expect(
      partitionRailOverflow({ ids, activeId: 'a', available: 132, itemExtent: 40, gap: 6 }),
    ).toEqual({ visible: ids, overflow: [] });
    expect(
      partitionRailOverflow({ ids: [], activeId: null, available: 0, itemExtent: 40, gap: 0 }),
    ).toEqual({ visible: [], overflow: [] });
  });
  test('overflow partition: tail moves behind a reserved menu slot', () => {
    // 4*40 + 3*6 = 178 > 132, so 2 visible + menu button fit exactly.
    expect(
      partitionRailOverflow({
        ids: ['a', 'b', 'c', 'd'],
        activeId: 'a',
        available: 132,
        itemExtent: 40,
        gap: 6,
      }),
    ).toEqual({ visible: ['a', 'b'], overflow: ['c', 'd'] });
  });
  test('overflow partition: active panel swaps into the visible set', () => {
    expect(
      partitionRailOverflow({
        ids: ['a', 'b', 'c', 'd'],
        activeId: 'd',
        available: 132,
        itemExtent: 40,
        gap: 6,
      }),
    ).toEqual({ visible: ['a', 'd'], overflow: ['c', 'b'] });
  });
  test('overflow partition: reserved extent and junk inputs stay safe', () => {
    expect(
      partitionRailOverflow({
        ids: ['a', 'b', 'c'],
        activeId: null,
        available: 200,
        itemExtent: 40,
        gap: 0,
        reserved: 90,
      }),
    ).toEqual({ visible: ['a'], overflow: ['b', 'c'] });
    const junk = partitionRailOverflow({
      ids: ['a', 'b'],
      activeId: 'b',
      available: Number.NaN,
      itemExtent: 0,
      gap: -4,
    });
    expect(junk.visible).toEqual([]);
    expect(junk.overflow).toEqual(['a', 'b']);
  });
});
