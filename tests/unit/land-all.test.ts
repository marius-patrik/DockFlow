import { describe, expect, test } from 'bun:test';
import {
  defaultBatches,
  mergeJsonValues,
  mergeThreeWay,
  partitionBatches,
  resolveConflict,
  unionLines,
  unionMarkdown,
} from '../../scripts/land-all';

describe('land-all union resolvers', () => {
  test('json deep three-way merge keeps both sides (i18n shape)', () => {
    const merged = mergeJsonValues(
      { a: { x: '1' }, keep: true },
      { a: { x: '1', y: 'ours' }, keep: true },
      { a: { x: '1', z: 'theirs' }, keep: true, extra: 1 },
    );
    expect(merged).toEqual({ a: { x: '1', y: 'ours', z: 'theirs' }, keep: true, extra: 1 });
  });

  test('json arrays union without duplicates', () => {
    expect(mergeJsonValues([1], [1, 2], [1, 3])).toEqual([1, 2, 3]);
  });

  test('resolveConflict parses and merges json files', () => {
    const out = resolveConflict('en.json', '{"a":1}', '{"a":1,"b":2}', '{"a":1,"c":3}');
    expect(JSON.parse(out)).toEqual({ a: 1, b: 2, c: 3 });
  });

  test('markdown table rows union by row number, no duplicates', () => {
    const ours = '| # | Item |\n| 1 | a |\n| 2 | ours |\n';
    const theirs = '| # | Item |\n| 1 | a |\n| 3 | theirs |\n';
    const out = unionMarkdown(ours, theirs);
    expect(out).toContain('| 2 | ours |');
    expect(out).toContain('| 3 | theirs |');
    expect(out.match(/\| 1 \|/g)).toHaveLength(1);
  });

  test('defaultBatches: batched by default, serial opt-out', () => {
    expect(defaultBatches(12, null, false)).toBe(4);
    expect(defaultBatches(2, null, false)).toBe(2);
    expect(defaultBatches(1, null, false)).toBe(0);
    expect(defaultBatches(12, 8, false)).toBe(8);
    expect(defaultBatches(12, 0, false)).toBe(0);
    expect(defaultBatches(12, null, true)).toBe(0);
  });

  test('partitionBatches balances total size across batches', () => {
    const items = [61, 44, 31, 30, 23, 15, 12, 10].map((size) => ({ size }));
    const groups = partitionBatches(items, 4);
    expect(groups).toHaveLength(4);
    expect(groups.flat()).toHaveLength(items.length);
    const totals = groups.map((g) => g.reduce((a, b) => a + b.size, 0));
    expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(31);
  });

  test('mergeThreeWay keeps repeated structural lines', () => {
    const base = 'if (a) {\n  f();\n}\nif (b) {\n  g();\n}\n';
    const ours = base.replace('f()', 'f(1)');
    const theirs = base.replace('g()', 'g(2)');
    const merged = mergeThreeWay(ours, base, theirs);
    expect(merged).toContain('f(1)');
    expect(merged).toContain('g(2)');
    expect(merged.match(/^}$/gm)).toHaveLength(2);
    expect(merged).not.toContain('<<<<<<<');
  });

  test('line union dedupes append-only entries', () => {
    expect(unionLines('a\nb\n', 'a\nc\n')).toBe('a\nb\nc\n');
  });
});
