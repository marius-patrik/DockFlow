import { describe, expect, test } from 'bun:test';
import { migratePinnedPanels } from '../../../packages/client/src/lib/migrate-pinned-panels';

describe('migratePinnedPanels', () => {
  test('editor becomes code, deduped, order preserved', () => {
    expect(migratePinnedPanels(['files', 'editor', 'flow', 'code'])).toEqual([
      'files',
      'code',
      'flow',
    ]);
    expect(migratePinnedPanels(['code', 'editor'])).toEqual(['code']);
    expect(migratePinnedPanels(['document', 'editor'])).toEqual(['document', 'code']);
  });

  test('junk entries drop, non-arrays empty', () => {
    expect(migratePinnedPanels(['files', 3, null, 'files'])).toEqual(['files']);
    expect(migratePinnedPanels('editor')).toEqual([]);
    expect(migratePinnedPanels(undefined)).toEqual([]);
  });
});
