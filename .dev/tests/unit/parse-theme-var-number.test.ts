import { describe, expect, test } from 'bun:test';
import { parseThemeVarNumber } from '@dockflow/lib/parse-theme-var-number';

describe('parseThemeVarNumber', () => {
  test('parses unitless and px values', () => {
    expect(parseThemeVarNumber('1.55', 1, 0, 2.5)).toBe(1.55);
    expect(parseThemeVarNumber('10px', 10, 0, 40)).toBe(10);
    expect(parseThemeVarNumber(' 0.75 ', 1, 0, 1)).toBe(0.75);
    expect(parseThemeVarNumber('0', 1.55, 0, 2.5)).toBe(0);
  });

  test('falls back on unparseable values', () => {
    expect(parseThemeVarNumber('', 10, 0, 40)).toBe(10);
    expect(parseThemeVarNumber('var(--main-gap)', 4, 0, 32)).toBe(4);
    expect(parseThemeVarNumber('auto', 1, 0, 2)).toBe(1);
  });

  test('clamps into range', () => {
    expect(parseThemeVarNumber('99px', 10, 0, 40)).toBe(40);
    expect(parseThemeVarNumber('-3', 1, 0, 2)).toBe(0);
  });
});
