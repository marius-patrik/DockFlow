import { describe, expect, test } from 'bun:test';
import { ageInDays } from '../../scripts/age-in-days';
import { classifyOrphanBranch } from '../../scripts/classify-orphan-branch';
import { classifyWorktree } from '../../scripts/classify-worktree';
import { parseWorktreePorcelain } from '../../scripts/parse-worktree-porcelain';
import { summarise } from '../../scripts/summarise';
import type { AuditRow } from '../../scripts/worktree-audit';

const base = {
  branch: 'agent/x',
  detached: false,
  prunable: false,
  pathExists: true,
  merged: false,
  dirty: null,
  ageDays: 0.1,
  staleDays: 2,
};

describe('worktree audit', () => {
  test('parses porcelain incl. detached, bare, prunable', () => {
    const entries = parseWorktreePorcelain(
      [
        'worktree /repo',
        'HEAD abc123',
        'branch refs/heads/main',
        '',
        'worktree /repo-wt/a',
        'HEAD def456',
        'branch refs/heads/agent/a',
        '',
        'worktree /repo-wt/b',
        'HEAD 999aaa',
        'detached',
        '',
        'worktree /gone',
        'HEAD 111bbb',
        'branch refs/heads/agent/gone',
        'prunable gitdir file points to non-existent location',
        '',
      ].join('\n'),
    );
    expect(entries).toHaveLength(4);
    expect(entries[0]!.branch).toBe('main');
    expect(entries[1]!.branch).toBe('agent/a');
    expect(entries[2]!.detached).toBe(true);
    expect(entries[2]!.branch).toBeNull();
    expect(entries[3]!.prunable).toBe(true);
  });

  test('classification: main/prunable/detached win over merged', () => {
    expect(classifyWorktree({ ...base, branch: 'main', merged: true })).toBe('main');
    expect(classifyWorktree({ ...base, prunable: true, merged: true })).toBe('prunable');
    expect(classifyWorktree({ ...base, pathExists: false })).toBe('prunable');
    expect(classifyWorktree({ ...base, detached: true, branch: null })).toBe('detached');
  });

  test('merged clean is safe-remove, merged dirty needs review', () => {
    expect(classifyWorktree({ ...base, merged: true, dirty: false })).toBe('safe-remove');
    expect(classifyWorktree({ ...base, merged: true, dirty: null })).toBe('safe-remove');
    expect(classifyWorktree({ ...base, merged: true, dirty: true })).toBe('merged-dirty');
  });

  test('unmerged age splits active vs stale at the threshold', () => {
    expect(classifyWorktree({ ...base, ageDays: 2 })).toBe('active');
    expect(classifyWorktree({ ...base, ageDays: 2.01 })).toBe('stale');
    expect(classifyWorktree({ ...base, ageDays: null })).toBe('active');
  });

  test('orphan branches split on merged', () => {
    expect(classifyOrphanBranch(true)).toBe('orphan-merged');
    expect(classifyOrphanBranch(false)).toBe('orphan-unmerged');
  });

  test('age and summary counts', () => {
    const now = new Date('2026-12-29T00:00:00Z');
    expect(ageInDays('2026-12-27T00:00:00Z', now)).toBe(2);
    expect(ageInDays(null, now)).toBeNull();
    expect(ageInDays('junk', now)).toBeNull();
    const row = (klass: AuditRow['class']): AuditRow => ({
      kind: 'worktree',
      name: 'x',
      path: null,
      class: klass,
      merged: false,
      dirty: null,
      ahead: null,
      behind: null,
      lastCommitAt: null,
      ageDays: null,
    });
    const counts = summarise([row('active'), row('active'), row('stale'), row('main')]);
    expect(counts.active).toBe(2);
    expect(counts.stale).toBe(1);
    expect(counts['safe-remove']).toBe(0);
  });
});
