import { describe, expect, test } from 'bun:test';
import { countBranches } from '../../scripts/count-branches';
import { formatHotspots } from '../../scripts/format-hotspots';
import { parseNumstat } from '../../scripts/hotspot-rank-parse-numstat';
import { isRankable } from '../../scripts/is-rankable';
import { scoreHotspots } from '../../scripts/score-hotspots';

describe('hotspot-rank', () => {
  test('parseNumstat counts commits once per file and sums lines', () => {
    const churn = parseNumstat(
      [
        'commit',
        '10\t2\tsrc/a.ts',
        '-\t-\tsrc/bin.ts',
        'commit',
        '3\t4\tsrc/a.ts',
        '1\t0\tsrc/{old => new}.ts',
        '2\t2\told.ts => src/b.ts',
      ].join('\n'),
    );
    expect(churn.get('src/a.ts')).toEqual({ commits: 2, changedLines: 19 });
    expect(churn.get('src/bin.ts')).toEqual({ commits: 1, changedLines: 0 });
    expect(churn.get('src/new.ts')?.commits).toBe(1);
    expect(churn.get('src/b.ts')?.changedLines).toBe(4);
  });

  test('isRankable excludes vendor, tests, smoke and declarations', () => {
    expect(isRankable('packages/client/src/lib/x.ts')).toBe(true);
    expect(isRankable('packages/client/src/components/hairline/x.ts')).toBe(false);
    expect(isRankable('packages/client/src/components/react-bits/X.tsx')).toBe(false);
    expect(isRankable('.dev/tests/unit/x.test.ts')).toBe(false);
    expect(isRankable('.dev/scripts/x-smoke.ts')).toBe(false);
    expect(isRankable('packages/client/src/x.d.ts')).toBe(false);
    expect(isRankable('docs/x.md')).toBe(false);
  });

  test('countBranches counts branch tokens', () => {
    expect(countBranches('if (a && b) { for (;;) {} } else if (c ?? d) {}')).toBe(5);
    expect(countBranches('const x = 1;')).toBe(0);
  });

  test('scoreHotspots ranks churny branchy untested first, drops zero churn', () => {
    const ranked = scoreHotspots([
      {
        path: 'packages/client/src/calm.ts',
        lines: 500,
        branches: 100,
        churn: { commits: 1, changedLines: 10 },
        testReferenced: false,
      },
      {
        path: 'packages/client/src/hot.ts',
        lines: 500,
        branches: 100,
        churn: { commits: 20, changedLines: 2000 },
        testReferenced: false,
      },
      {
        path: 'packages/client/src/hot-tested.ts',
        lines: 500,
        branches: 100,
        churn: { commits: 20, changedLines: 2000 },
        testReferenced: true,
      },
      {
        path: 'packages/client/src/untouched.ts',
        lines: 500,
        branches: 100,
        churn: { commits: 0, changedLines: 0 },
        testReferenced: false,
      },
    ]);
    expect(ranked.map((h) => h.path)).toEqual([
      'packages/client/src/hot.ts',
      'packages/client/src/hot-tested.ts',
      'packages/client/src/calm.ts',
    ]);
    expect(ranked[0]!.coverageGap).toBe(1);
    expect(ranked[1]!.coverageGap).toBe(0.35);
  });

  test('formatHotspots names the gap plainly', () => {
    const hot = scoreHotspots([
      {
        path: 'packages/client/src/hot.ts',
        lines: 100,
        branches: 20,
        churn: { commits: 5, changedLines: 100 },
        testReferenced: false,
      },
    ])[0]!;
    const text = formatHotspots([hot], 30);
    expect(text).toContain('NO test reference');
    expect(text).toContain('packages/client/src/hot.ts');
  });
});
