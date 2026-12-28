import { describe, expect, test } from 'bun:test';
import { resolveLocationSwitcherIconPosition } from '@/lib/location-switcher-icon-position';

describe('resolveLocationSwitcherIconPosition', () => {
  test('defaults to left (items icon left of the label, no pin)', () => {
    expect(resolveLocationSwitcherIconPosition(undefined)).toBe('left');
    expect(resolveLocationSwitcherIconPosition(null)).toBe('left');
    expect(resolveLocationSwitcherIconPosition('left')).toBe('left');
  });

  test('explicit right is honoured, junk falls back to left', () => {
    expect(resolveLocationSwitcherIconPosition('right')).toBe('right');
    expect(resolveLocationSwitcherIconPosition('RIGHT')).toBe('left');
    expect(resolveLocationSwitcherIconPosition(42)).toBe('left');
    expect(resolveLocationSwitcherIconPosition({})).toBe('left');
  });
});
