import { describe, expect, test } from 'bun:test';
import { commitNumericInput } from '../../src/lib/numeric-input/commit-numeric-input';
import { formatNumericInput } from '../../src/lib/numeric-input/format-numeric-input';
import { parseNumericInput } from '../../src/lib/numeric-input/parse-numeric-input';

describe('parseNumericInput', () => {
  test('plain, signed and grouped values', () => {
    expect(parseNumericInput('42')).toBe(42);
    expect(parseNumericInput(' -3.5 ')).toBe(-3.5);
    expect(parseNumericInput('100 000')).toBe(100000);
    expect(parseNumericInput('100 000')).toBe(100000);
    expect(parseNumericInput('.5')).toBe(0.5);
  });

  test('decimal comma and mixed separators', () => {
    expect(parseNumericInput('1,5')).toBe(1.5);
    expect(parseNumericInput('1.234,5')).toBe(1234.5);
    expect(parseNumericInput('1,234.5')).toBe(1234.5);
    expect(parseNumericInput('1,2,3')).toBeNull();
  });

  test('magnitude suffixes', () => {
    expect(parseNumericInput('20k')).toBe(20000);
    expect(parseNumericInput('1.5k')).toBe(1500);
    expect(parseNumericInput('2M')).toBe(2000000);
  });

  test('unit suffix converts into the field unit', () => {
    expect(parseNumericInput('2s', 'ms')).toBe(2000);
    expect(parseNumericInput('500ms', 's')).toBe(0.5);
    expect(parseNumericInput('1,5min', 's')).toBe(90);
    expect(parseNumericInput('2h', 'min')).toBe(120);
    expect(parseNumericInput('1GB', 'MB')).toBe(1000);
    expect(parseNumericInput('250MB', 'MB')).toBe(250);
    expect(parseNumericInput('16px', 'px')).toBe(16);
    expect(parseNumericInput('50%', '%')).toBe(50);
  });

  test('junk and wrong units are null, never a guess', () => {
    expect(parseNumericInput('')).toBeNull();
    expect(parseNumericInput('abc')).toBeNull();
    expect(parseNumericInput('12px')).toBeNull();
    expect(parseNumericInput('12em', 'px')).toBeNull();
    expect(parseNumericInput('1.2.3')).toBeNull();
    expect(parseNumericInput('--5')).toBeNull();
  });
});

describe('formatNumericInput', () => {
  test('locale grouping and decimal separator', () => {
    expect(formatNumericInput(100000, { locale: 'en' })).toBe('100,000');
    expect(formatNumericInput(1.5, { locale: 'sk', step: 0.5 })).toBe('1,5');
    expect(formatNumericInput(1.5, { locale: 'cs', step: 0.05 })).toBe('1,5');
  });

  test('step controls decimal places', () => {
    expect(formatNumericInput(2, { step: 1 })).toBe('2');
    expect(formatNumericInput(1.25, { step: 0.25 })).toBe('1.25');
    expect(formatNumericInput(1.2, { step: 0.25 })).toBe('1.2');
  });
});

describe('commitNumericInput', () => {
  test('clamps to min/max', () => {
    expect(commitNumericInput('99999', { min: 100, max: 60000, step: 100 })).toBe(60000);
    expect(commitNumericInput('1', { min: 100, max: 60000, step: 100 })).toBe(100);
  });

  test('snaps to step anchored at min', () => {
    expect(commitNumericInput('257', { min: 180, max: 480, step: 4 })).toBe(256);
    expect(commitNumericInput('259', { min: 180, max: 480, step: 4 })).toBe(260);
    expect(commitNumericInput('1,53', { min: 1, max: 2.5, step: 0.05 })).toBe(1.55);
  });

  test('unit conversion then clamp', () => {
    expect(commitNumericInput('2s', { unit: 'ms', min: 100, max: 60000, step: 100 })).toBe(2000);
    expect(commitNumericInput('5min', { unit: 's', min: 0, max: 3600, step: 1 })).toBe(300);
  });

  test('float noise rounded, invalid is null', () => {
    expect(commitNumericInput('0.30000000004', { step: 0.1 })).toBe(0.3);
    expect(commitNumericInput('nope', { step: 1 })).toBeNull();
    expect(commitNumericInput('', { step: 1 })).toBeNull();
  });
});
