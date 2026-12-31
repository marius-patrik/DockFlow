import { existsSync } from 'node:fs';
import path from 'node:path';
import { ageInDays } from './age-in-days';
import { classifyOrphanBranch } from './classify-orphan-branch';
import { classifyWorktree } from './classify-worktree';
import { parseWorktreePorcelain } from './parse-worktree-porcelain';
import type { AuditRow } from './worktree-audit';
import { git } from './worktree-audit-git';

export function collectAudit(options: {
  staleDays: number;
  dirtyAll: boolean;
  now?: Date;
}): AuditRow[] {
  const now = options.now ?? new Date();
  const worktrees = parseWorktreePorcelain(git(['worktree', 'list', '--porcelain']));
  const merged = new Set(
    git(['branch', '--merged', 'main', '--format=%(refname:short)'])
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const branchInfo = new Map<string, { lastCommitAt: string; ahead: number; behind: number }>();
  for (const line of git([
    'for-each-ref',
    'refs/heads',
    '--format=%(refname:short)%09%(committerdate:iso-strict)',
  ]).split('\n')) {
    if (!line.trim()) continue;
    const [name, date = ''] = line.split('\t');
    if (!name) continue;
    branchInfo.set(name, { lastCommitAt: date, ahead: 0, behind: 0 });
  }
  // Ahead/behind only for unmerged branches — merged ones are 0 ahead
  // by definition and the count is the per-branch cost.
  for (const name of branchInfo.keys()) {
    if (name === 'main' || merged.has(name)) continue;
    const counts = git(['rev-list', '--left-right', '--count', `main...${name}`]).trim();
    const [behind, ahead] = counts.split(/\s+/).map(Number);
    const info = branchInfo.get(name);
    if (info) {
      info.ahead = ahead ?? 0;
      info.behind = behind ?? 0;
    }
  }

  const rows: AuditRow[] = [];
  const worktreeBranches = new Set<string>();
  for (const wt of worktrees) {
    if (wt.branch) worktreeBranches.add(wt.branch);
    const info = wt.branch ? branchInfo.get(wt.branch) : undefined;
    const isMerged = wt.branch ? merged.has(wt.branch) : false;
    const pathExists = existsSync(wt.path);
    let dirty: boolean | null = null;
    if (pathExists && wt.branch !== 'main' && (isMerged || options.dirtyAll)) {
      dirty = git(['status', '--porcelain'], wt.path).trim().length > 0;
    }
    const ageDays = ageInDays(info?.lastCommitAt ?? null, now);
    rows.push({
      kind: 'worktree',
      name: wt.branch ?? path.basename(wt.path),
      path: wt.path,
      class: classifyWorktree({
        branch: wt.branch,
        detached: wt.detached,
        prunable: wt.prunable,
        pathExists,
        merged: isMerged,
        dirty,
        ageDays,
        staleDays: options.staleDays,
      }),
      merged: isMerged,
      dirty,
      ahead: info?.ahead ?? null,
      behind: info?.behind ?? null,
      lastCommitAt: info?.lastCommitAt ?? null,
      ageDays,
    });
  }
  for (const [name, info] of branchInfo) {
    if (name === 'main' || worktreeBranches.has(name)) continue;
    const isMerged = merged.has(name);
    rows.push({
      kind: 'branch',
      name,
      path: null,
      class: classifyOrphanBranch(isMerged),
      merged: isMerged,
      dirty: null,
      ahead: info.ahead,
      behind: info.behind,
      lastCommitAt: info.lastCommitAt,
      ageDays: ageInDays(info.lastCommitAt, now),
    });
  }
  return rows;
}
