import { describe, expect, test } from 'bun:test';
import { forecastBranch } from '../../scripts/forecast-branch';
import { isHotFile } from '../../scripts/is-hot-file';
import { landingOrder } from '../../scripts/landing-order';
import { pairwiseOverlap } from '../../scripts/pairwise-overlap';
import { summariseForecasts } from '../../scripts/summarise-forecasts';

describe('merge forecast', () => {
  test('hot files are the union-resolve set', () => {
    expect(isHotFile('packages/client/src/lib/help/whats-new.ts')).toBe(true);
    expect(isHotFile('.agents/PLAN.md')).toBe(true);
    expect(isHotFile('packages/client/src/i18n/cs.ts')).toBe(true);
    expect(isHotFile('.agents/notes/requirements/github.md')).toBe(true);
    expect(isHotFile('packages/client/src/panels/MusicPanel.tsx')).toBe(false);
    expect(isHotFile('packages/client/src/lib/help/other.ts')).toBe(false);
  });

  test('clean when nothing overlaps', () => {
    const f = forecastBranch({
      branch: 'agent/a',
      ahead: 2,
      behind: 10,
      branchFiles: ['packages/client/src/lib/a.ts'],
      baseFilesSinceBase: ['packages/client/src/lib/b.ts'],
    });
    expect(f.risk).toBe('clean');
    expect(f.overlap).toEqual([]);
  });

  test('low when overlap is hot-only', () => {
    const f = forecastBranch({
      branch: 'agent/a',
      ahead: 2,
      behind: 10,
      branchFiles: [
        'packages/client/src/lib/a.ts',
        '.agents/PLAN.md',
        'packages/client/src/lib/help/whats-new.ts',
      ],
      baseFilesSinceBase: [
        '.agents/PLAN.md',
        'packages/client/src/lib/help/whats-new.ts',
        'packages/client/src/lib/c.ts',
      ],
    });
    expect(f.risk).toBe('low');
    expect(f.codeOverlap).toEqual([]);
    expect(f.hotOverlap).toHaveLength(2);
  });

  test('medium for small code overlap, high for wide or stale overlap', () => {
    const medium = forecastBranch({
      branch: 'agent/a',
      ahead: 1,
      behind: 5,
      branchFiles: ['packages/client/src/lib/a.ts'],
      baseFilesSinceBase: ['packages/client/src/lib/a.ts'],
    });
    expect(medium.risk).toBe('medium');
    const wide = forecastBranch({
      branch: 'agent/b',
      ahead: 1,
      behind: 5,
      branchFiles: ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts'],
      baseFilesSinceBase: ['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts'],
    });
    expect(wide.risk).toBe('high');
    const stale = forecastBranch({
      branch: 'agent/c',
      ahead: 1,
      behind: 80,
      branchFiles: ['a.ts', 'b.ts'],
      baseFilesSinceBase: ['a.ts', 'b.ts'],
    });
    expect(stale.risk).toBe('high');
  });

  test('duplicate paths dedupe and changedFiles counts once', () => {
    const f = forecastBranch({
      branch: 'agent/a',
      ahead: 1,
      behind: 0,
      branchFiles: ['.agents/PLAN.md', '.agents/PLAN.md'],
      baseFilesSinceBase: ['.agents/PLAN.md', '.agents/PLAN.md'],
    });
    expect(f.changedFiles).toBe(1);
    expect(f.overlap).toEqual(['.agents/PLAN.md']);
  });

  test('pairwise overlap ignores hot files and sorts widest first', () => {
    const pairs = pairwiseOverlap([
      {
        branch: 'agent/a',
        files: ['packages/client/src/lib/x.ts', 'packages/client/src/lib/y.ts', '.agents/PLAN.md'],
      },
      {
        branch: 'agent/b',
        files: ['packages/client/src/lib/x.ts', 'packages/client/src/lib/y.ts', '.agents/PLAN.md'],
      },
      { branch: 'agent/c', files: ['packages/client/src/lib/x.ts', '.agents/PLAN.md'] },
      { branch: 'agent/d', files: ['.agents/PLAN.md'] },
    ]);
    expect(pairs[0]).toEqual({
      a: 'agent/a',
      b: 'agent/b',
      files: ['packages/client/src/lib/x.ts', 'packages/client/src/lib/y.ts'],
    });
    expect(pairs).toHaveLength(3);
    expect(pairs.some((p) => p.b === 'agent/d')).toBe(false);
  });

  test('landing order puts cleanest first and summary counts risks', () => {
    const clean = forecastBranch({
      branch: 'agent/clean',
      ahead: 1,
      behind: 100,
      branchFiles: ['a.ts'],
      baseFilesSinceBase: [],
    });
    const hot = forecastBranch({
      branch: 'agent/hot',
      ahead: 1,
      behind: 1,
      branchFiles: ['.agents/PLAN.md'],
      baseFilesSinceBase: ['.agents/PLAN.md'],
    });
    const code = forecastBranch({
      branch: 'agent/code',
      ahead: 1,
      behind: 1,
      branchFiles: ['a.ts'],
      baseFilesSinceBase: ['a.ts'],
    });
    expect(landingOrder([code, hot, clean]).map((f) => f.branch)).toEqual([
      'agent/clean',
      'agent/hot',
      'agent/code',
    ]);
    expect(summariseForecasts([clean, hot, code])).toEqual({
      clean: 1,
      low: 1,
      medium: 1,
      high: 0,
    });
  });
});
