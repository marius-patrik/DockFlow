import { describe, expect, test } from 'bun:test';
import { closableTabIds, popClosedFile, pushClosedFile } from '../../src/lib/pinned-tabs';

describe('pinned tabs', () => {
  test('bulk close spares the kept tab and pinned tabs', () => {
    expect(closableTabIds(['a', 'b', 'c', 'd'], new Set(['b']), 'c')).toEqual(['a', 'd']);
  });

  test('bulk close with no pins closes everything else', () => {
    expect(closableTabIds(['a', 'b'], new Set(), 'a')).toEqual(['b']);
  });
});

describe('recently closed editors', () => {
  test('push is most-recent-first, deduped and capped', () => {
    expect(pushClosedFile(['b', 'a'], 'a')).toEqual(['a', 'b']);
    expect(pushClosedFile(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });

  test('pop returns the newest closed path and the rest', () => {
    expect(popClosedFile(['a', 'b'], new Set())).toEqual({ path: 'a', rest: ['b'] });
  });

  test('pop skips already-open paths', () => {
    expect(popClosedFile(['a', 'b', 'c'], new Set(['a', 'b']))).toEqual({
      path: 'c',
      rest: [],
    });
  });

  test('pop on an empty or all-open stack reopens nothing', () => {
    expect(popClosedFile([], new Set())).toEqual({ path: null, rest: [] });
    expect(popClosedFile(['a'], new Set(['a']))).toEqual({ path: null, rest: [] });
  });
});
