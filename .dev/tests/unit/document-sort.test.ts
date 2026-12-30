import { describe, expect, test } from 'bun:test';
import { compareSortKeys } from '../../../packages/client/src/lib/document/compare-sort-keys';
import { sortDateValue } from '../../../packages/client/src/lib/document/sort-date-value';
import { sortIndices } from '../../../packages/client/src/lib/document/sort-indices';
import { sortNumberValue } from '../../../packages/client/src/lib/document/sort-number-value';

describe('sort paragraphs', () => {
  test('text sort is numeric-aware and diacritics-insensitive', () => {
    const keys = ['item 10', 'Ábel', 'item 2', 'abel'];
    expect(sortIndices(keys, { type: 'text', direction: 'ascending' })).toEqual([1, 3, 2, 0]);
    expect(sortIndices(keys, { type: 'text', direction: 'descending' })).toEqual([0, 2, 1, 3]);
  });

  test('number sort parses grouped and decimal values, junk last', () => {
    expect(sortNumberValue('1,234.5 kg')).toBe(1234.5);
    expect(sortNumberValue('1 234,5')).toBe(1234.5);
    expect(sortNumberValue('-3')).toBe(-3);
    expect(sortNumberValue('none')).toBeNull();
    const keys = ['20', 'no number', '3.5', '-1'];
    expect(sortIndices(keys, { type: 'number', direction: 'ascending' })).toEqual([3, 2, 0, 1]);
    expect(sortIndices(keys, { type: 'number', direction: 'descending' })).toEqual([1, 0, 2, 3]);
  });

  test('date sort accepts ISO, dotted and slashed dates', () => {
    expect(sortDateValue('2026-12-27')).toBe(Date.UTC(2026, 11, 27));
    expect(sortDateValue('27.12.2026')).toBe(Date.UTC(2026, 11, 27));
    expect(sortDateValue('12/27/2026')).toBe(Date.UTC(2026, 11, 27));
    const keys = ['2027-01-01', '31.12.2025', 'not a date', '2026-06-15'];
    expect(sortIndices(keys, { type: 'date', direction: 'ascending' })).toEqual([1, 3, 0, 2]);
  });

  test('header row stays put and equal keys keep order', () => {
    const keys = ['Name', 'b', 'a', 'a'];
    expect(sortIndices(keys, { type: 'text', direction: 'ascending', headerRow: true })).toEqual([
      0, 2, 3, 1,
    ]);
    expect(compareSortKeys('a', 'a', 'text')).toBe(0);
  });
});
