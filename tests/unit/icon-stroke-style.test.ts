import { describe, expect, test } from 'bun:test';
import { iconStrokeStyle } from '../../src/lib/icon-stroke-style';

describe('icon stroke style', () => {
  test('numeric and string widths carry through as the CSS variable', () => {
    expect(iconStrokeStyle(1.75)).toEqual({ '--icon-stroke-width': '1.75' });
    expect(iconStrokeStyle('1.5')).toEqual({ '--icon-stroke-width': '1.5' });
    expect(iconStrokeStyle(2)).toEqual({ '--icon-stroke-width': '2' });
    expect(iconStrokeStyle(0)).toEqual({ '--icon-stroke-width': '0' });
  });

  test('absent width keeps the pack default', () => {
    expect(iconStrokeStyle(undefined)).toBeUndefined();
  });

  test('unusable widths keep the pack default', () => {
    expect(iconStrokeStyle('wide')).toBeUndefined();
    expect(iconStrokeStyle('')).toBeUndefined();
    expect(iconStrokeStyle(-1)).toBeUndefined();
    expect(iconStrokeStyle(Number.NaN)).toBeUndefined();
  });
});
