import { describe, expect, test } from 'bun:test';
import { formatCount } from '../../../packages/client/src/lib/number-format/format-count';
import { formatPercentPoints } from '../../../packages/client/src/lib/number-format/format-percent-points';

describe('formatCount', () => {
  test('grouping follows the app locale, not the browser locale', () => {
    expect(formatCount(1_234_567, 'en')).toBe('1,234,567');
    expect(formatCount(1_234_567, 'cs')).toBe('1 234 567');
    expect(formatCount(1_234_567, 'sk')).toBe('1 234 567');
  });
  test('small, zero and negative counts', () => {
    expect(formatCount(0, 'en')).toBe('0');
    expect(formatCount(42, 'cs')).toBe('42');
    expect(formatCount(-1_234, 'en')).toBe('-1,234');
  });
  test('fractional counts round to whole units', () => {
    expect(formatCount(1_234.6, 'en')).toBe('1,235');
    expect(formatCount(1_234.4, 'en')).toBe('1,234');
  });
  test('non-finite input renders an em dash, never NaN', () => {
    expect(formatCount(Number.NaN, 'en')).toBe('—');
    expect(formatCount(Number.POSITIVE_INFINITY, 'cs')).toBe('—');
    expect(formatCount(Number.NEGATIVE_INFINITY, 'sk')).toBe('—');
  });
});

describe('formatPercentPoints', () => {
  test('decimal separator and pre-% space follow the locale', () => {
    expect(formatPercentPoints(42.5, 'en')).toBe('42.5%');
    expect(formatPercentPoints(42.5, 'cs')).toBe('42,5 %');
    expect(formatPercentPoints(42.5, 'sk')).toBe('42,5 %');
  });
  test('fraction digit control', () => {
    expect(formatPercentPoints(100, 'en', 0)).toBe('100%');
    expect(formatPercentPoints(100, 'cs', 0)).toBe('100 %');
    expect(formatPercentPoints(33.333, 'en', 2)).toBe('33.33%');
    expect(formatPercentPoints(33.333, 'en', 99)).toBe('33.3330%');
  });
  test('zero and negative percents', () => {
    expect(formatPercentPoints(0, 'en')).toBe('0.0%');
    expect(formatPercentPoints(-2.5, 'en')).toBe('-2.5%');
  });
  test('non-finite input renders an em dash, never NaN%', () => {
    expect(formatPercentPoints(Number.NaN, 'en')).toBe('—');
    expect(formatPercentPoints(Number.POSITIVE_INFINITY, 'cs')).toBe('—');
  });
});
