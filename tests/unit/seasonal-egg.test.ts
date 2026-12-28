import { describe, expect, test } from 'bun:test';
import { resolveSeasonalEgg } from '@/lib/delight/resolve-seasonal-egg';

describe('seasonal Easter eggs (UX §14)', () => {
  test('each seasonal day resolves to its egg', () => {
    expect(resolveSeasonalEgg(new Date(2026, 11, 31))).toBe('new-year');
    expect(resolveSeasonalEgg(new Date(2027, 0, 1))).toBe('new-year');
    expect(resolveSeasonalEgg(new Date(2027, 2, 20))).toBe('spring-equinox');
    expect(resolveSeasonalEgg(new Date(2027, 5, 21))).toBe('midsummer');
    expect(resolveSeasonalEgg(new Date(2027, 9, 31))).toBe('halloween');
    expect(resolveSeasonalEgg(new Date(2027, 11, 21))).toBe('winter-solstice');
  });

  test('ordinary days resolve to no egg, surface unchanged', () => {
    expect(resolveSeasonalEgg(new Date(2026, 11, 28))).toBeNull();
    expect(resolveSeasonalEgg(new Date(2027, 0, 2))).toBeNull();
    expect(resolveSeasonalEgg(new Date(2027, 6, 15))).toBeNull();
  });

  test('invalid dates resolve to no egg', () => {
    expect(resolveSeasonalEgg(new Date(Number.NaN))).toBeNull();
  });
});
