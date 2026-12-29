import { describe, expect, test } from 'bun:test';
import { panelIdsForPrefetch } from '../../../packages/client/src/lib/prefetch-policy';

const ALL = ['files', 'git', 'browser', 'document', 'settings'];

describe('panelIdsForPrefetch', () => {
  test('pinned is the default selection, heavy last', () => {
    expect(panelIdsForPrefetch('pinned', ['browser', 'files'], ['git'], ALL)).toEqual([
      'files',
      'browser',
    ]);
  });
  test('recents uses layout panels', () => {
    expect(panelIdsForPrefetch('recents', ['files'], ['git', 'document'], ALL)).toEqual([
      'git',
      'document',
    ]);
  });
  test('all warms everything, heavy last', () => {
    expect(panelIdsForPrefetch('all', [], [], ALL)).toEqual([
      'files',
      'git',
      'settings',
      'browser',
      'document',
    ]);
  });
  test('off warms nothing; unknown ids drop', () => {
    expect(panelIdsForPrefetch('off', ['files'], [], ALL)).toEqual([]);
    expect(panelIdsForPrefetch('pinned', ['nope', 'files', 'files'], [], ALL)).toEqual(['files']);
  });
});
