import { describe, expect, test } from 'bun:test';
import { labelDiff } from '../../../packages/client/src/lib/label-diff';
import { pollPercent } from '../../../packages/client/src/lib/poll-percent';
import { normalizeReactionGroups } from '../../../packages/lib/src/github-discussion';

describe('github discussion helpers', () => {
  test('reactions canonical order, junk dropped, counts clamped', () => {
    const groups = normalizeReactionGroups([
      { content: 'HEART', count: 3, viewerHasReacted: true },
      { content: 'BOGUS', count: 9, viewerHasReacted: true },
      { content: 'THUMBS_UP', count: -2, viewerHasReacted: false },
    ]);
    expect(groups).toHaveLength(8);
    expect(groups[0]).toMatchObject({ content: 'THUMBS_UP', count: 0 });
    expect(groups.find((g) => g.content === 'HEART')).toMatchObject({
      count: 3,
      viewerHasReacted: true,
    });
    expect(normalizeReactionGroups(null).every((g) => g.count === 0)).toBe(true);
  });
  test('poll percent bounds', () => {
    expect(pollPercent(1, 4)).toBe(25);
    expect(pollPercent(5, 0)).toBe(0);
    expect(pollPercent(9, 4)).toBe(100);
    expect(pollPercent(Number.NaN, 4)).toBe(0);
  });
  test('label diff dedupes', () => {
    expect(labelDiff(['a', 'b', 'b'], ['b', 'c', 'c'])).toEqual({ add: ['c'], remove: ['a'] });
    expect(labelDiff([], [])).toEqual({ add: [], remove: [] });
  });
});
