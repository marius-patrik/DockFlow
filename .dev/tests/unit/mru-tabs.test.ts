import { describe, expect, test } from 'bun:test';
import { cycleMruIndex } from '../../../packages/client/src/lib/cycle-mru-index';
import { mruCandidates } from '../../../packages/client/src/lib/mru-candidates';
import { pushMru } from '../../../packages/client/src/lib/push-mru';

describe('pushMru', () => {
  test('most recent first, deduped', () => {
    expect(pushMru(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(pushMru([], 'a')).toEqual(['a']);
  });
  test('null activation is a no-op and cap applies', () => {
    expect(pushMru(['a'], null)).toEqual(['a']);
    expect(pushMru(['a', 'b'], 'c', 2)).toEqual(['c', 'a']);
  });
});

describe('mruCandidates', () => {
  test('MRU order first, active and closed excluded, rest in tab order', () => {
    expect(mruCandidates(['a', 'b', 'c', 'd'], ['c', 'a', 'gone', 'b'], 'a')).toEqual([
      'c',
      'b',
      'd',
    ]);
  });
  test('no MRU history falls back to tab order', () => {
    expect(mruCandidates(['a', 'b'], [], 'a')).toEqual(['b']);
    expect(mruCandidates(['a'], ['a'], 'a')).toEqual([]);
  });
});

describe('cycleMruIndex', () => {
  test('wraps both directions', () => {
    expect(cycleMruIndex(0, 1, 3)).toBe(1);
    expect(cycleMruIndex(2, 1, 3)).toBe(0);
    expect(cycleMruIndex(0, -1, 3)).toBe(2);
    expect(cycleMruIndex(0, 1, 0)).toBe(0);
  });
});
