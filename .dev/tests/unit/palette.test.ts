import { describe, expect, test } from 'bun:test';
import { frecencyBoost } from '../../../packages/client/src/lib/palette/frecency-boost';
import { fuzzyScore } from '../../../packages/client/src/lib/palette/fuzzy-score';
import { normalizeSearchText } from '../../../packages/client/src/lib/palette/normalize-search-text';

function topMatch(query: string, labels: string[]): string | null {
  let best: string | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const label of labels) {
    const score = fuzzyScore(query, label);
    if (score !== null && score > bestScore) {
      bestScore = score;
      best = label;
    }
  }
  return best;
}

describe('normalizeSearchText', () => {
  test('strips diacritics and lowercases', () => {
    expect(normalizeSearchText('Průzkumník')).toBe('pruzkumnik');
    expect(normalizeSearchText('Nastavenia')).toBe('nastavenia');
  });

  test('folds letters NFD cannot decompose', () => {
    expect(normalizeSearchText('Straße')).toBe('strasse');
    expect(normalizeSearchText('Łódź Æsop Œuvre Øya')).toBe('lodz aesop oeuvre oya');
    expect(fuzzyScore('strasse', 'Straße')).not.toBeNull();
    expect(fuzzyScore('lodz', 'Łódź')).not.toBeNull();
  });
});

describe('fuzzyScore', () => {
  const panels = ['Explorer', 'Source Control', 'Repository', 'Settings', 'Terminal', 'Agent'];

  test('exact and prefix matches dominate', () => {
    expect(topMatch('settings', panels)).toBe('Settings');
    expect(topMatch('set', ['Reset layout (close all)', 'Settings'])).toBe('Settings');
    expect(topMatch('term', panels)).toBe('Terminal');
  });

  test('subsequence and word-boundary matches', () => {
    expect(topMatch('sc', panels)).toBe('Source Control');
    expect(topMatch('repo', panels)).toBe('Repository');
    expect(fuzzyScore('xyz', 'Settings')).toBeNull();
  });

  test('diacritics-insensitive', () => {
    expect(fuzzyScore('pruzkumnik', 'Průzkumník')).not.toBeNull();
  });

  test('empty query scores zero for everything', () => {
    expect(fuzzyScore('', 'Settings')).toBe(0);
    expect(fuzzyScore('  ', 'Settings')).toBe(0);
  });
});

describe('frecencyBoost', () => {
  const now = 1_800_000_000_000;

  test('no usage, no boost', () => {
    expect(frecencyBoost(undefined, now)).toBe(0);
  });

  test('frequent and recent beats rare and old', () => {
    const frequentRecent = frecencyBoost({ count: 20, lastUsedAt: now }, now);
    const rareOld = frecencyBoost({ count: 1, lastUsedAt: now - 60 * 24 * 3600 * 1000 }, now);
    expect(frequentRecent).toBeGreaterThan(rareOld);
  });

  test('boost stays bounded below an exact-match gap', () => {
    const max = frecencyBoost({ count: 10_000, lastUsedAt: now }, now);
    expect(max).toBeLessThanOrEqual(48);
  });
});
