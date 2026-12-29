import { describe, expect, test } from 'bun:test';
import { gitErrorGuidance } from '../../src/lib/git/git-error-guidance';
import { historyGraphLanes } from '../../src/lib/git/history-graph-lanes';

describe('gitErrorGuidance', () => {
  test('conflict guidance names resolve-stage-commit', () => {
    expect(gitErrorGuidance('CONFLICT (content): Automatic merge failed')).toContain(
      'stage them, then commit',
    );
  });

  test('rejected push guidance says pull first', () => {
    expect(gitErrorGuidance('! [rejected] main -> main (non-fast-forward)')).toContain(
      'Pull first',
    );
  });

  test('dirty-tree guidance offers commit, stash or discard', () => {
    expect(
      gitErrorGuidance('error: Your local changes would be overwritten by checkout'),
    ).toContain('stash them');
  });

  test('unmerged branch guidance offers merge or force-delete', () => {
    expect(gitErrorGuidance("error: The branch 'x' is not fully merged.")).toContain(
      'force-delete',
    );
  });

  test('network guidance reassures local commits are safe', () => {
    expect(gitErrorGuidance('fatal: Could not resolve host: github.com')).toContain(
      'local commits are safe',
    );
  });

  test('unknown errors keep the raw message alone', () => {
    expect(gitErrorGuidance('fatal: something entirely new')).toBeNull();
  });
});

describe('historyGraphLanes', () => {
  test('linear history stays in lane 0', () => {
    const rows = historyGraphLanes([
      { hash: 'c', parents: ['b'] },
      { hash: 'b', parents: ['a'] },
      { hash: 'a', parents: [] },
    ]);
    expect(rows.map((row) => row.lane)).toEqual([0, 0, 0]);
    expect(rows.map((row) => row.isMerge)).toEqual([false, false, false]);
  });

  test('merge opens a second lane that converges back', () => {
    const rows = historyGraphLanes([
      { hash: 'm', parents: ['a', 'b'] },
      { hash: 'b', parents: ['base'] },
      { hash: 'a', parents: ['base'] },
      { hash: 'base', parents: [] },
    ]);
    expect(rows[0]?.isMerge).toBe(true);
    expect(rows[0]?.throughLanes).toEqual([0, 1]);
    expect(rows[1]?.lane).toBe(1);
    expect(rows[2]?.lane).toBe(0);
    expect(rows[3]?.lane).toBe(0);
    expect(rows[3]?.throughLanes).toEqual([]);
  });

  test('commits without parents data still get rows', () => {
    const rows = historyGraphLanes([{ hash: 'only' }]);
    expect(rows).toEqual([
      { hash: 'only', lane: 0, throughLanes: [], parents: [], isMerge: false },
    ]);
  });
});
