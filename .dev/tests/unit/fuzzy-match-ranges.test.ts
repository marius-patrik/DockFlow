import { describe, expect, test } from 'bun:test';
import { fuzzyMatchRanges } from '../../../packages/client/src/lib/palette/fuzzy-match-ranges';
import { fuzzyScore } from '../../../packages/client/src/lib/palette/fuzzy-score';
import { normalizeSearchText } from '../../../packages/client/src/lib/palette/normalize-search-text';

/** The label text the ranges highlight, joined — what the row paints. */
function highlighted(query: string, label: string): string | null {
  const ranges = fuzzyMatchRanges(query, label);
  if (ranges === null) return null;
  return ranges.map((range) => label.slice(range.start, range.end)).join('');
}

describe('fuzzyMatchRanges', () => {
  test('exact and prefix matches highlight one merged range', () => {
    expect(fuzzyMatchRanges('settings', 'Settings')).toEqual([{ start: 0, end: 8 }]);
    expect(fuzzyMatchRanges('set', 'Settings')).toEqual([{ start: 0, end: 3 }]);
    expect(highlighted('SET', 'Settings')).toBe('Set');
  });

  test('word-boundary alignment beats the greedy scattered one', () => {
    // Greedy would take the "s…e…t" inside "Reset"; the highlight
    // belongs on the word the user meant.
    expect(fuzzyMatchRanges('set', 'Reset Settings')).toEqual([{ start: 6, end: 9 }]);
    expect(highlighted('sc', 'Source Control')).toBe('SC');
    expect(fuzzyMatchRanges('sc', 'Source Control')).toEqual([
      { start: 0, end: 1 },
      { start: 7, end: 8 },
    ]);
  });

  test('a tight substring beats an earlier scattered subsequence', () => {
    expect(fuzzyMatchRanges('ab', 'a---ab')).toEqual([{ start: 4, end: 6 }]);
    expect(highlighted('pal', 'Command Palette')).toBe('Pal');
  });

  test('path separators are word boundaries', () => {
    expect(highlighted('idx', 'src/index.ts')).toBe('idx');
    expect(fuzzyMatchRanges('its', 'src/index.ts')).toEqual([
      { start: 4, end: 5 },
      { start: 10, end: 12 },
    ]);
  });

  test('diacritics fold, ranges stay on the original characters', () => {
    expect(fuzzyMatchRanges('pruz', 'Průzkumník')).toEqual([{ start: 0, end: 4 }]);
    expect(highlighted('pruzkumnik', 'Průzkumník')).toBe('Průzkumník');
    expect(highlighted('lodz', 'Łódź')).toBe('Łódź');
  });

  test('a character folding to two search characters highlights once', () => {
    expect(fuzzyMatchRanges('strasse', 'Straße')).toEqual([{ start: 0, end: 6 }]);
    expect(highlighted('ss', 'Straße')).toBe('ß');
    expect(highlighted('ae', 'Æsop')).toBe('Æ');
  });

  test('a combining mark stays inside its base character range', () => {
    const label = 'Cafe\u0301 menu';
    expect(fuzzyMatchRanges('cafe', label)).toEqual([{ start: 0, end: 5 }]);
    expect(highlighted('cafe', label)).toBe('Cafe\u0301');
  });

  test('empty and whitespace queries highlight nothing', () => {
    expect(fuzzyMatchRanges('', 'Settings')).toEqual([]);
    expect(fuzzyMatchRanges('  ', 'Settings')).toEqual([]);
  });

  test('non-subsequence queries return null, like the ranker', () => {
    expect(fuzzyMatchRanges('xyz', 'Settings')).toBeNull();
    expect(fuzzyMatchRanges('settingsx', 'Settings')).toBeNull();
    expect(fuzzyMatchRanges('a', '')).toBeNull();
  });

  test('spaces inside the query match label spaces', () => {
    expect(highlighted('source c', 'Source Control')).toBe('Source C');
  });

  test('property: ranges are sorted, in bounds, and agree with fuzzyScore', () => {
    // Seeded LCG so a failure replays exactly.
    let seed = 0x46_74_20;
    const random = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const alphabet = 'abcseting -_/ůß';
    const pick = () => alphabet[Math.floor(random() * alphabet.length)] ?? 'a';
    for (let round = 0; round < 400; round++) {
      const label = Array.from({ length: Math.floor(random() * 18) }, pick).join('');
      const query = Array.from({ length: Math.floor(random() * 6) }, pick).join('');
      const ranges = fuzzyMatchRanges(query, label);
      if (normalizeSearchText(query.trim()) === '') {
        expect(ranges).toEqual([]);
        continue;
      }
      // Highlight iff ranked: the two engines share one folding.
      expect(ranges === null).toBe(fuzzyScore(query, label) === null);
      if (ranges === null) continue;
      let previousEnd = 0;
      for (const range of ranges) {
        expect(range.start).toBeGreaterThanOrEqual(previousEnd);
        expect(range.end).toBeGreaterThan(range.start);
        expect(range.end).toBeLessThanOrEqual(label.length);
        previousEnd = range.end;
      }
      // The highlighted text folds to a supersequence of the query:
      // every query character is accounted for, in order.
      const folded = normalizeSearchText(highlighted(query, label) ?? '');
      let at = 0;
      for (const character of normalizeSearchText(query.trim())) {
        const found = folded.indexOf(character, at);
        expect(found).toBeGreaterThanOrEqual(at);
        at = found + 1;
      }
    }
  });
});
