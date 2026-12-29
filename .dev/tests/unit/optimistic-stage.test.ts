import { describe, expect, test } from 'bun:test';
import { applyOptimisticStage } from '../../../packages/client/src/lib/git-status/apply-optimistic-stage';

const base = {
  branch: 'dev',
  staged: [{ path: 'staged.ts', status: 'M' }],
  unstaged: [
    { path: 'changed.ts', status: 'M' },
    { path: 'deleted.ts', status: 'D' },
  ],
  untracked: ['new.ts'],
};

describe('applyOptimisticStage', () => {
  test('staging moves changed and untracked files into staged immediately', () => {
    const next = applyOptimisticStage(base, ['changed.ts', 'new.ts'], 'stage');
    expect(next.staged).toEqual([
      { path: 'staged.ts', status: 'M' },
      { path: 'changed.ts', status: 'M' },
      { path: 'new.ts', status: 'A' },
    ]);
    expect(next.unstaged).toEqual([{ path: 'deleted.ts', status: 'D' }]);
    expect(next.untracked).toEqual([]);
    expect(next.branch).toBe('dev');
  });

  test('unstaging returns staged files to changes, added files to untracked', () => {
    const withAdded = applyOptimisticStage(base, ['new.ts'], 'stage');
    const next = applyOptimisticStage(withAdded, ['staged.ts', 'new.ts'], 'unstage');
    expect(next.staged).toEqual([]);
    expect(next.unstaged).toEqual([
      { path: 'changed.ts', status: 'M' },
      { path: 'deleted.ts', status: 'D' },
      { path: 'staged.ts', status: 'M' },
    ]);
    expect(next.untracked).toEqual(['new.ts']);
  });

  test('a partially staged file collapses to the side it was moved to', () => {
    const partial = {
      ...base,
      staged: [{ path: 'both.ts', status: 'M' }],
      unstaged: [{ path: 'both.ts', status: 'M' }],
      untracked: [],
    };
    const stagedAll = applyOptimisticStage(partial, ['both.ts'], 'stage');
    expect(stagedAll.staged).toEqual([{ path: 'both.ts', status: 'M' }]);
    expect(stagedAll.unstaged).toEqual([]);

    const unstagedAll = applyOptimisticStage(partial, ['both.ts'], 'unstage');
    expect(unstagedAll.staged).toEqual([]);
    expect(unstagedAll.unstaged).toEqual([{ path: 'both.ts', status: 'M' }]);
  });

  test('stage then unstage round-trips the original lists', () => {
    const staged = applyOptimisticStage(base, ['changed.ts', 'new.ts'], 'stage');
    const back = applyOptimisticStage(staged, ['changed.ts', 'new.ts'], 'unstage');
    expect(back.staged).toEqual(base.staged);
    expect(back.unstaged).toContainEqual({ path: 'changed.ts', status: 'M' });
    expect(back.untracked).toEqual(['new.ts']);
  });

  test('unknown paths and empty selections leave the lists as they were', () => {
    expect(applyOptimisticStage(base, [], 'stage')).toBe(base);
    const next = applyOptimisticStage(base, ['missing.ts'], 'stage');
    expect(next.staged).toEqual(base.staged);
    expect(next.unstaged).toEqual(base.unstaged);
    expect(next.untracked).toEqual(base.untracked);
  });
});
