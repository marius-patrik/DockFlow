import { describe, expect, test } from 'bun:test';
import type { CommitRecord } from '../../scripts/autonomy-metrics';
import { computeMetrics } from '../../scripts/compute-metrics';
import { formatMetrics } from '../../scripts/format-metrics';
import { isConflictRepair } from '../../scripts/is-conflict-repair';
import { isFix } from '../../scripts/is-fix';
import { isRevert } from '../../scripts/is-revert';
import { mergeBranchName } from '../../scripts/merge-branch-name';
import { parseGitLog } from '../../scripts/parse-git-log';

const NOW = 1_800_000_000;
const rec = (subject: string, parents = 1, ageDays = 0): CommitRecord => ({
  hash: subject,
  parents: Array.from({ length: parents }, (_, i) => `p${i}`),
  time: NOW - ageDays * 86400,
  subject,
});

describe('parseGitLog', () => {
  test('parses records, skips junk', () => {
    const text =
      "abc\x1fp1 p2\x1f1800000000\x1fMerge branch 'agent/x'\x1e\n" +
      'def\x1fp1\x1f1799990000\x1ffeat: thing\x1e\n' +
      'junk\x1e\n' +
      'bad\x1fp1\x1fnotanumber\x1fx\x1e';
    const records = parseGitLog(text);
    expect(records).toHaveLength(2);
    expect(records[0]?.parents).toEqual(['p1', 'p2']);
    expect(records[1]?.subject).toBe('feat: thing');
  });
});

describe('subject classifiers', () => {
  test('merge branch, revert, fix, conflict repair', () => {
    expect(mergeBranchName("Merge branch 'agent/ux-54'")).toBe('agent/ux-54');
    expect(mergeBranchName('feat: x')).toBeNull();
    expect(isRevert('Revert "feat: x"')).toBe(true);
    expect(isRevert('revert: x')).toBe(true);
    expect(isFix('fix(video): seek')).toBe(true);
    expect(isFix('feat: prefix-free')).toBe(false);
    expect(isConflictRepair('fix: unfuse whats-new entries')).toBe(true);
    expect(isConflictRepair('feat: union types')).toBe(false);
  });
});

describe('computeMetrics', () => {
  test('window, rates and branch count', () => {
    const commits = [
      rec("Merge branch 'agent/a'", 2),
      rec("Merge branch 'agent/b'", 2),
      rec('feat: one'),
      rec('fix: two'),
      rec('Revert "feat: one"'),
      rec('feat: old', 1, 30),
    ];
    const m = computeMetrics(commits, { days: 7, now: NOW, unmergedBranches: 12 });
    expect(m.commits).toBe(5);
    expect(m.merges).toBe(2);
    expect(m.branchesMerged).toBe(2);
    expect(m.reverts).toBe(1);
    expect(m.revertRate).toBe(0.5);
    expect(m.fixes).toBe(1);
    expect(m.unmergedBranches).toBe(12);
    expect(m.warnings.length).toBeGreaterThan(0);
    expect(formatMetrics(m)).toContain('WARN');
  });

  test('empty window is honest zeroes, no warnings', () => {
    const m = computeMetrics([], { days: 7, now: NOW });
    expect(m.commits).toBe(0);
    expect(m.revertRate).toBe(0);
    expect(m.warnings).toEqual([]);
    expect(formatMetrics(m)).toContain('no warning thresholds tripped');
  });

  test('healthy window trips nothing', () => {
    const commits = [
      ...Array.from({ length: 20 }, (_, i) => rec(`Merge branch 'agent/s${i}'`, 2)),
      ...Array.from({ length: 40 }, (_, i) => rec(`feat: slice ${i}`)),
      rec('fix: one'),
    ];
    const m = computeMetrics(commits, { days: 7, now: NOW });
    expect(m.warnings).toEqual([]);
    expect(m.mergesPerDay).toBeCloseTo(20 / 7);
  });
});
