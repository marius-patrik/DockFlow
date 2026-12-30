import { describe, expect, test } from 'bun:test';
import { closableTabIds } from '../../../packages/client/src/lib/closable-tab-ids';
import { popClosedFile } from '../../../packages/client/src/lib/pop-closed-file';
import { pushClosedFile } from '../../../packages/client/src/lib/push-closed-file';
import { savedClosableTabIds } from '../../../packages/client/src/lib/saved-closable-tab-ids';

describe('pinned tabs', () => {
  test('bulk close spares the kept tab and pinned tabs', () => {
    expect(closableTabIds(['a', 'b', 'c', 'd'], new Set(['b']), 'c')).toEqual(['a', 'd']);
  });

  test('bulk close with no pins closes everything else', () => {
    expect(closableTabIds(['a', 'b'], new Set(), 'a')).toEqual(['b']);
  });
});

describe('close saved', () => {
  test('closes clean editors, spares dirty, pinned and non-editor panels', () => {
    expect(
      savedClosableTabIds(
        ['editor:a.ts', 'editor:b.ts', 'editor:c.ts', 'files', 'terminal'],
        new Set(['editor:c.ts']),
        new Set(['b.ts']),
      ),
    ).toEqual(['editor:a.ts']);
  });

  test('clean preview tab closes; dirty preview is spared', () => {
    expect(savedClosableTabIds(['editor:preview.ts'], new Set(), new Set())).toEqual([
      'editor:preview.ts',
    ]);
    expect(savedClosableTabIds(['editor:preview.ts'], new Set(), new Set(['preview.ts']))).toEqual(
      [],
    );
  });

  test('empty group and all-dirty group close nothing', () => {
    expect(savedClosableTabIds([], new Set(), new Set())).toEqual([]);
    expect(
      savedClosableTabIds(['editor:a.ts', 'editor:b.ts'], new Set(), new Set(['a.ts', 'b.ts'])),
    ).toEqual([]);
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
