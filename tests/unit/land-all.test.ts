import { describe, expect, test } from 'bun:test';
import {
  classifyBatchPoll,
  defaultBatches,
  mergeJsonValues,
  mergeThreeWay,
  partitionBatches,
  REQUIRED_CHECKS,
  resolveConflict,
  splitTips,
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

  test('defaultBatches: adaptive 1-4, mega-batch >24, explicit override, serial opt-out', () => {
    // Adaptive default: ~10 tips/batch (1-2 typical), capped at 4.
    expect(defaultBatches(2, null, false)).toBe(1);
    expect(defaultBatches(10, null, false)).toBe(1);
    expect(defaultBatches(12, null, false)).toBe(2);
    expect(defaultBatches(21, null, false)).toBe(3);
    expect(defaultBatches(24, null, false)).toBe(3);
    // Pile >24: one mega-batch (bisect bounds it), not 4 serial waits.
    expect(defaultBatches(25, null, false)).toBe(1);
    expect(defaultBatches(90, null, false)).toBe(1);
    expect(defaultBatches(1, null, false)).toBe(0);
    expect(defaultBatches(12, 8, false)).toBe(8);
    expect(defaultBatches(3, 8, false)).toBe(3);
    expect(defaultBatches(12, 0, false)).toBe(0);
    expect(defaultBatches(12, null, true)).toBe(0);
  });

  test('splitTips halves a failed batch for bisect', () => {
    expect(splitTips(['a', 'b', 'c', 'd'])).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(splitTips(['a', 'b', 'c'])).toEqual([['a', 'b'], ['c']]);
    expect(splitTips(['a', 'b'])).toEqual([['a'], ['b']]);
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

describe('landBatch fail-fast poll', () => {
  const rollup = (over: Record<string, string> = {}) =>
    REQUIRED_CHECKS.map((name) => ({
      __typename: 'CheckRun',
      name,
      status: 'COMPLETED',
      conclusion: over[name] ?? 'SUCCESS',
    }));

  test('all required green (skipped counts) is ready; merged is merged', () => {
    expect(classifyBatchPoll({ statusCheckRollup: rollup() }).kind).toBe('ready');
    expect(classifyBatchPoll({ statusCheckRollup: rollup({ Typecheck: 'SKIPPED' }) }).kind).toBe(
      'ready',
    );
    expect(classifyBatchPoll({ state: 'MERGED', statusCheckRollup: [] }).kind).toBe('merged');
  });

  test('required failure aborts immediately, naming the check', () => {
    expect(classifyBatchPoll({ statusCheckRollup: rollup({ Verify: 'FAILURE' }) })).toEqual({
      kind: 'failed',
      checks: ['Verify'],
    });
    expect(
      classifyBatchPoll({ statusCheckRollup: rollup({ Lint: 'TIMED_OUT', Format: 'CANCELLED' }) }),
    ).toEqual({ kind: 'failed', checks: ['Lint', 'Format'] });
  });

  test('up-to-date failure / BEHIND / DIRTY re-updates, never hard-fails', () => {
    expect(
      classifyBatchPoll({ statusCheckRollup: rollup({ 'Up to date with base': 'FAILURE' }) }).kind,
    ).toBe('behind');
    expect(
      classifyBatchPoll({ mergeStateStatus: 'BEHIND', statusCheckRollup: rollup() }).kind,
    ).toBe('behind');
    expect(classifyBatchPoll({ mergeStateStatus: 'DIRTY', statusCheckRollup: rollup() }).kind).toBe(
      'behind',
    );
    // Hard failure wins over behind: re-updating cannot fix red code.
    expect(
      classifyBatchPoll({
        mergeStateStatus: 'BEHIND',
        statusCheckRollup: rollup({ Verify: 'FAILURE' }),
      }).kind,
    ).toBe('failed');
  });

  test('missing/in-progress required checks are pending, never ready', () => {
    expect(classifyBatchPoll({ statusCheckRollup: [] }).kind).toBe('pending');
    expect(classifyBatchPoll({}).kind).toBe('pending');
    const inProgress = rollup().map((e) =>
      e.name === 'Verify' ? { ...e, status: 'IN_PROGRESS', conclusion: '' } : e,
    );
    expect(classifyBatchPoll({ statusCheckRollup: inProgress })).toEqual({
      kind: 'pending',
      waiting: ['Verify'],
    });
  });
});
