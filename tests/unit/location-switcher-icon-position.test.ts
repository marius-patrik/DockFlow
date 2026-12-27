import { describe, expect, test } from 'bun:test';
import { resolveLocationSwitcherIconPosition } from '@/lib/location-switcher-icon-position';

describe('resolveLocationSwitcherIconPosition', () => {
  test('defaults to right', () => {
    expect(resolveLocationSwitcherIconPosition(undefined)).toBe('right');
    expect(resolveLocationSwitcherIconPosition(null)).toBe('right');
    expect(resolveLocationSwitcherIconPosition('right')).toBe('right');
  });

  test('explicit left is honoured, junk falls back to right', () => {
    expect(resolveLocationSwitcherIconPosition('left')).toBe('left');
    expect(resolveLocationSwitcherIconPosition('LEFT')).toBe('right');
    expect(resolveLocationSwitcherIconPosition(42)).toBe('right');
    expect(resolveLocationSwitcherIconPosition({})).toBe('right');
  });
});
