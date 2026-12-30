import { describe, expect, test } from 'bun:test';
import {
  profileSheetColumn,
  profileSheetTable,
  sheetDataValueType,
} from '../../../plugins/sheet/functions/sheet-data-profile';

describe('sheet data profiling', () => {
  test('value types: errors and empties are named, whitespace is text', () => {
    expect(sheetDataValueType(3.5)).toBe('number');
    expect(sheetDataValueType('3.5')).toBe('text');
    expect(sheetDataValueType(true)).toBe('logical');
    expect(sheetDataValueType('#DIV/0!')).toBe('error');
    expect(sheetDataValueType(' #n/a ')).toBe('error');
    expect(sheetDataValueType(Number.NaN)).toBe('error');
    expect(sheetDataValueType(Number.POSITIVE_INFINITY)).toBe('error');
    expect(sheetDataValueType('')).toBe('empty');
    expect(sheetDataValueType(null)).toBe('empty');
    expect(sheetDataValueType(undefined)).toBe('empty');
    expect(sheetDataValueType(' ')).toBe('text');
  });

  test('column quality counts and shares sum over the whole column', () => {
    const profile = profileSheetColumn('Region', [
      'North',
      'South',
      'North',
      null,
      '#REF!',
      '',
      'East',
      undefined,
    ]);
    expect(profile).toMatchObject({
      name: 'Region',
      rowCount: 8,
      validCount: 4,
      errorCount: 1,
      emptyCount: 3,
      validShare: 0.5,
      errorShare: 0.125,
      emptyShare: 0.375,
      distinctCount: 3,
      uniqueCount: 2,
      typeCounts: { number: 0, text: 4, logical: 0, error: 1, empty: 3 },
      distributionOtherCount: 0,
      numeric: null,
    });
    expect(profile.validCount + profile.errorCount + profile.emptyCount).toBe(profile.rowCount);
    expect(profile.validShare + profile.errorShare + profile.emptyShare).toBe(1);
  });

  test('distribution ranks by frequency with a deterministic tie-break', () => {
    const profile = profileSheetColumn('Code', [10, 2, 10, '2', 2, true, true]);
    expect(profile.distribution).toEqual([
      { value: 2, count: 2, share: 2 / 7 },
      { value: 10, count: 2, share: 2 / 7 },
      { value: true, count: 2, share: 2 / 7 },
      { value: '2', count: 1, share: 1 / 7 },
    ]);
    expect(profile.distinctCount).toBe(4);
    expect(profile.uniqueCount).toBe(1);
  });

  test('distribution limit totals the rows beyond the cap as other', () => {
    const profile = profileSheetColumn('Code', ['a', 'a', 'a', 'b', 'b', 'c'], {
      distributionLimit: 2,
    });
    expect(profile.distribution).toEqual([
      { value: 'a', count: 3, share: 0.5 },
      { value: 'b', count: 2, share: 1 / 3 },
    ]);
    expect(profile.distributionOtherCount).toBe(1);
    expect(profile.distinctCount).toBe(3);
  });

  test('numeric profile: sum, range, average, median, sample deviation', () => {
    const profile = profileSheetColumn('Amount', [4, 1, 7, 2, 'x', null]);
    expect(profile.numeric).toEqual({
      count: 4,
      sum: 14,
      min: 1,
      max: 7,
      average: 3.5,
      median: 3,
      standardDeviation: Math.sqrt(7),
    });
    expect(profileSheetColumn('One', [5]).numeric).toMatchObject({
      count: 1,
      median: 5,
      standardDeviation: null,
    });
    expect(profileSheetColumn('Odd', [9, 1, 5]).numeric?.median).toBe(5);
  });

  test('text profile measures lengths of valid text only', () => {
    const profile = profileSheetColumn('Name', ['ab', 'abcd', '#VALUE!', null, 7]);
    expect(profile.text).toEqual({
      count: 2,
      minLength: 2,
      maxLength: 4,
      averageLength: 3,
    });
  });

  test('an empty column profiles as all-zero shares, not NaN', () => {
    const profile = profileSheetColumn('Blank', []);
    expect(profile).toMatchObject({
      rowCount: 0,
      validCount: 0,
      validShare: 0,
      errorShare: 0,
      emptyShare: 0,
      distinctCount: 0,
      distribution: [],
      numeric: null,
      text: null,
    });
  });

  test('table profiling follows header order and pads ragged rows', () => {
    const profiles = profileSheetTable(
      ['City', 'Sales'],
      [['Praha', 10], ['Brno'], ['Praha', 30, 'beyond the header']],
    );
    expect(profiles.map((profile) => profile.name)).toEqual(['City', 'Sales']);
    expect(profiles[0]).toMatchObject({ rowCount: 3, validCount: 3, distinctCount: 2 });
    expect(profiles[1]).toMatchObject({ rowCount: 3, validCount: 2, emptyCount: 1 });
    expect(profiles[1]?.numeric).toMatchObject({ sum: 40, average: 20 });
  });

  test('quality invariant holds for generated columns (seeded)', () => {
    let seed = 54;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pool = [1, 2, 2, 'a', 'b', true, null, '', '#NUM!'] as const;
    for (let trial = 0; trial < 12; trial += 1) {
      const values = Array.from(
        { length: Math.floor(next() * 40) },
        () => pool[Math.floor(next() * pool.length)],
      );
      const profile = profileSheetColumn('Generated', values, { distributionLimit: 3 });
      expect(profile.validCount + profile.errorCount + profile.emptyCount).toBe(profile.rowCount);
      const distributed =
        profile.distribution.reduce((total, entry) => total + entry.count, 0) +
        profile.distributionOtherCount;
      expect(distributed).toBe(profile.validCount);
      expect(profile.distinctCount).toBeLessThanOrEqual(profile.validCount);
    }
  });
});
