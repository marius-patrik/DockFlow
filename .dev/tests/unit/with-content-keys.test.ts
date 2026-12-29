import { describe, expect, test } from 'bun:test';
import { withContentKeys } from '../../../packages/client/src/lib/with-content-keys';

describe('withContentKeys', () => {
  test('distinct content keys are the content itself', () => {
    expect(withContentKeys(['a', 'b'], (item) => item)).toEqual([
      { key: 'a', item: 'a' },
      { key: 'b', item: 'b' },
    ]);
  });

  test('duplicates get occurrence suffixes, keys stay unique', () => {
    const keyed = withContentKeys(['x', 'y', 'x', 'x'], (item) => item);
    expect(keyed.map(({ key }) => key)).toEqual(['x', 'y', 'x#1', 'x#2']);
    expect(new Set(keyed.map(({ key }) => key)).size).toBe(keyed.length);
  });

  test('identity follows content across reorder', () => {
    const before = withContentKeys([{ id: 'a' }, { id: 'b' }], (item) => item.id);
    const after = withContentKeys([{ id: 'b' }, { id: 'a' }], (item) => item.id);
    expect(after.map(({ key }) => key)).toEqual([before[1]!.key, before[0]!.key]);
  });

  test('empty list stays empty', () => {
    expect(withContentKeys([], (item: string) => item)).toEqual([]);
  });
});
