import { describe, expect, test } from 'bun:test';
import { orderQuickOpenFiles } from '../../../packages/client/src/lib/palette/order-quick-open-files';

interface FileItem {
  id: string;
  path: string;
}

const file = (id: string, path: string): FileItem => ({ id, path });
const ids = (entries: { item: FileItem }[]): string[] => entries.map((entry) => entry.item.id);
const order = (
  items: FileItem[],
  query: string,
  recent: string[],
  options?: { activeId?: string | null; limit?: number },
) =>
  orderQuickOpenFiles(
    items,
    query,
    recent,
    (item) => item.id,
    (item) => item.path,
    options,
  );

describe('orderQuickOpenFiles empty query', () => {
  const items = [
    file('a', 'src/a.ts'),
    file('b', 'src/b.ts'),
    file('c', 'src/c.ts'),
    file('d', 'docs/d.md'),
  ];

  test('recent editors first in MRU order, rest in caller order', () => {
    const result = order(items, '  ', ['c', 'a', 'gone', 'c']);
    expect(ids(result)).toEqual(['c', 'a', 'b', 'd']);
    expect(result.map((entry) => entry.recent)).toEqual([true, true, false, false]);
    expect(result.map((entry) => entry.recentRank)).toEqual([0, 1, null, null]);
    expect(result.map((entry) => entry.score)).toEqual([48, 24, 0, 0]);
  });

  test('active editor is left out of the resting list', () => {
    expect(ids(order(items, '', ['a', 'c'], { activeId: 'a' }))).toEqual(['c', 'b', 'd']);
    expect(ids(order(items, '', [], { activeId: 'a' }))).toEqual(['b', 'c', 'd']);
  });

  test('duplicate and empty candidate ids keep the first occurrence only', () => {
    const result = order(
      [
        file('a', 'src/first.ts'),
        file('a', 'src/second.ts'),
        file('', 'src/empty.ts'),
        file('b', 'src/b.ts'),
      ],
      '',
      ['b', 'b'],
    );
    expect(result.map((entry) => entry.item.path)).toEqual(['src/b.ts', 'src/first.ts']);
  });
});

describe('orderQuickOpenFiles typed query', () => {
  test('recency boost lifts a comparable recent match ahead', () => {
    const items = [file('parser', 'src/parser.ts'), file('partial', 'src/partial.ts')];
    expect(ids(order(items, 'par', []))).toEqual(['parser', 'partial']);
    const boosted = order(items, 'par', ['partial']);
    expect(ids(boosted)).toEqual(['partial', 'parser']);
    expect(boosted[0]?.recent).toBe(true);
    expect(boosted[0]?.recentRank).toBe(0);
  });

  test('exact name match beats a weak recent subsequence', () => {
    const items = [file('recent', 'src/index.test.ts'), file('exact', 'src/index.ts')];
    expect(ids(order(items, 'index.ts', ['recent']))).toEqual(['exact', 'recent']);
  });

  test('basename scores on its own, including windows separators', () => {
    const items = [file('bak', 'index.ts.bak'), file('nested', 'deep/nested/index.ts')];
    expect(ids(order(items, 'index.ts', []))).toEqual(['nested', 'bak']);
    expect(
      ids(order([file('win', 'src\\main.ts'), file('other', 'src/domain.ts')], 'main.ts', [])),
    ).toEqual(['win', 'other']);
  });

  test('non-matches drop out and an explicitly typed active editor stays', () => {
    const items = [file('active', 'src/active.ts'), file('other', 'src/other.ts')];
    expect(ids(order(items, 'active', ['active'], { activeId: 'active' }))).toEqual(['active']);
    expect(order(items, 'zzzz', ['active'])).toEqual([]);
  });

  test('equal matches order by path regardless of caller order', () => {
    const items = [file('b', 'b/same.ts'), file('a', 'a/same.ts')];
    expect(ids(order(items, 'same.ts', []))).toEqual(['a', 'b']);
    expect(ids(order([...items].reverse(), 'same.ts', []))).toEqual(['a', 'b']);
  });
});

describe('orderQuickOpenFiles limits and invariants', () => {
  const items = [file('a', 'src/a.ts'), file('b', 'src/b.ts'), file('c', 'src/c.ts')];

  test('limit caps entries, zero means none, non-finite means no cap', () => {
    expect(ids(order(items, '', ['c', 'b'], { limit: 2 }))).toEqual(['c', 'b']);
    expect(order(items, '', [], { limit: 0 })).toEqual([]);
    expect(ids(order(items, '', [], { limit: Number.NaN }))).toEqual(['a', 'b', 'c']);
  });

  test('inputs are not mutated', () => {
    const recent = ['c', 'a'];
    order(items, 'src', recent);
    expect(ids(items.map((item) => ({ item })))).toEqual(['a', 'b', 'c']);
    expect(recent).toEqual(['c', 'a']);
  });

  test('property: resting recents are the MRU prefix, typed order is shuffle-invariant', () => {
    let seed = 46;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pool = Array.from({ length: 12 }, (_, index) => file(`f${index}`, `src/mod-${index}.ts`));
    for (let round = 0; round < 40; round++) {
      const shuffled = [...pool].sort(() => next() - 0.5);
      const recent = [...pool]
        .sort(() => next() - 0.5)
        .slice(0, 5)
        .map((item) => item.id);
      const resting = order(shuffled, '', recent);
      expect(ids(resting).slice(0, recent.length)).toEqual(recent);
      expect(new Set(ids(resting)).size).toBe(pool.length);
      const typed = ids(order(shuffled, 'mod', recent));
      const reshuffled = [...pool].sort(() => next() - 0.5);
      expect(ids(order(reshuffled, 'mod', recent))).toEqual(typed);
    }
  });
});
