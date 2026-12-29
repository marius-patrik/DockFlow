/**
 * Worktree/branch lifetime audit (.agents/notes/plans/autonomy.md item 14).
 *
 * Parallel dispatch leaves hundreds of worktrees and agent branches;
 * without an inventory, merged slices linger, stale slices rot
 * silently, and nobody can tell what is safe to remove. This audit
 * classifies every worktree and local branch against main:
 *
 *   main            the primary worktree / main branch itself
 *   active          unmerged, last commit within --stale-days
 *   stale           unmerged, no commit within --stale-days (review:
 *                   revive, land, or abandon — never auto-removed)
 *   safe-remove     merged into main and clean (worktree + branch)
 *   merged-dirty    merged but uncommitted changes present (review)
 *   orphan-merged   branch with no worktree, merged (safe to delete)
 *   orphan-unmerged branch with no worktree, unmerged (review)
 *   prunable        worktree path missing on disk (git worktree prune)
 *   detached        worktree with no branch
 *
 * Report-only by default. `--apply-safe` removes ONLY safe-remove
 * worktrees (with their branches) and orphan-merged branches, and
 * prunes prunable entries; it never touches main, the current
 * worktree, dirty trees, or anything unmerged. Not wired into
 * verify: the inventory legitimately changes while agents run, so
 * this is a dispatch/integration-time tool, not a gate. `--strict`
 * exits 1 when safe removals or stale entries exist, for scripts
 * that want the signal.
 *
 * Dirty state is checked only where it changes the verdict (merged
 * worktrees) unless --dirty-all is given — a status scan of every
 * worktree is the expensive part.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';

export interface WorktreeEntry {
  path: string;
  head: string | null;
  branch: string | null;
  bare: boolean;
  detached: boolean;
  prunable: boolean;
}

export type AuditClass =
  | 'main'
  | 'active'
  | 'stale'
  | 'safe-remove'
  | 'merged-dirty'
  | 'orphan-merged'
  | 'orphan-unmerged'
  | 'prunable'
  | 'detached';

export interface AuditRow {
  kind: 'worktree' | 'branch';
  name: string;
  path: string | null;
  class: AuditClass;
  merged: boolean;
  dirty: boolean | null;
  ahead: number | null;
  behind: number | null;
  lastCommitAt: string | null;
  ageDays: number | null;
}

export function parseWorktreePorcelain(text: string): WorktreeEntry[] {
  const entries: WorktreeEntry[] = [];
  let current: WorktreeEntry | null = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('worktree ')) {
      if (current) entries.push(current);
      current = {
        path: line.slice('worktree '.length).trim(),
        head: null,
        branch: null,
        bare: false,
        detached: false,
        prunable: false,
      };
    } else if (!current) {
      // preamble before first worktree block
    } else if (line.startsWith('HEAD ')) {
      current.head = line.slice(5).trim();
    } else if (line.startsWith('branch ')) {
      current.branch = line
        .slice(7)
        .trim()
        .replace(/^refs\/heads\//, '');
    } else if (line === 'bare') {
      current.bare = true;
    } else if (line === 'detached') {
      current.detached = true;
    } else if (line.startsWith('prunable')) {
      current.prunable = true;
    }
  }
  if (current) entries.push(current);
  return entries;
}

export function classifyWorktree(input: {
  branch: string | null;
  detached: boolean;
  prunable: boolean;
  pathExists: boolean;
  merged: boolean;
  dirty: boolean | null;
  ageDays: number | null;
  staleDays: number;
}): AuditClass {
  if (input.branch === 'main') return 'main';
  if (input.prunable || !input.pathExists) return 'prunable';
  if (input.detached || !input.branch) return 'detached';
  if (input.merged) return input.dirty ? 'merged-dirty' : 'safe-remove';
  if (input.ageDays !== null && input.ageDays > input.staleDays) return 'stale';
  return 'active';
}

export function classifyOrphanBranch(merged: boolean): AuditClass {
  return merged ? 'orphan-merged' : 'orphan-unmerged';
}

export function summarise(rows: AuditRow[]): Record<AuditClass, number> {
  const counts: Record<AuditClass, number> = {
    main: 0,
    active: 0,
    stale: 0,
    'safe-remove': 0,
    'merged-dirty': 0,
    'orphan-merged': 0,
    'orphan-unmerged': 0,
    prunable: 0,
    detached: 0,
  };
  for (const row of rows) counts[row.class]++;
  return counts;
}

export function ageInDays(lastCommitAt: string | null, now: Date): number | null {
  if (!lastCommitAt) return null;
  const then = Date.parse(lastCommitAt);
  if (Number.isNaN(then)) return null;
  return Math.max(0, (now.getTime() - then) / 86_400_000);
}

function git(args: string[], cwd?: string): string {
  const result = Bun.spawnSync(['git', ...args], {
    ...(cwd !== undefined ? { cwd } : {}),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout.toString();
}

function gitOk(args: string[], cwd?: string): boolean {
  return (
    Bun.spawnSync(['git', ...args], {
      ...(cwd !== undefined ? { cwd } : {}),
      stdout: 'pipe',
      stderr: 'pipe',
    }).exitCode === 0
  );
}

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

function applySafe(rows: AuditRow[]): string[] {
  const actions: string[] = [];
  const here = process.cwd();
  for (const row of rows) {
    if (row.class === 'safe-remove' && row.path && row.path !== here) {
      // No --force: git itself refuses if the tree went dirty since
      // the audit, which is exactly the guard we want.
      if (gitOk(['worktree', 'remove', row.path])) {
        actions.push(`removed worktree ${row.path}`);
        if (gitOk(['branch', '-d', row.name])) actions.push(`deleted branch ${row.name}`);
      } else {
        actions.push(`SKIPPED (git refused) worktree ${row.path}`);
      }
    } else if (row.class === 'orphan-merged') {
      if (gitOk(['branch', '-d', row.name])) actions.push(`deleted branch ${row.name}`);
      else actions.push(`SKIPPED (git refused) branch ${row.name}`);
    }
  }
  if (rows.some((r) => r.class === 'prunable')) {
    git(['worktree', 'prune']);
    actions.push('pruned missing worktrees');
  }
  return actions;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const staleDays = Number(args[args.indexOf('--stale-days') + 1]) || 2;
  const rows = collectAudit({ staleDays, dirtyAll: args.includes('--dirty-all') });
  const counts = summarise(rows);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ counts, rows }, null, 2));
  } else {
    console.log(
      `worktree audit: ${rows.filter((r) => r.kind === 'worktree').length} worktrees, ` +
        `${rows.length} rows total (stale = unmerged, no commit in ${staleDays}d)`,
    );
    for (const [klass, count] of Object.entries(counts)) {
      if (count) console.log(`  ${klass}: ${count}`);
    }
    const list = (klass: AuditClass, label: string) => {
      const items = rows.filter((r) => r.class === klass);
      if (!items.length) return;
      console.log(`\n${label}:`);
      for (const r of items) {
        const age = r.ageDays === null ? '' : ` ${r.ageDays.toFixed(1)}d`;
        const ahead = r.ahead ? ` +${r.ahead}/-${r.behind ?? 0}` : '';
        console.log(`  ${r.name}${age}${ahead}${r.path ? `  ${r.path}` : ''}`);
      }
    };
    list('safe-remove', 'Safe to remove (merged + clean) — --apply-safe removes these');
    list('orphan-merged', 'Orphan merged branches — --apply-safe deletes these');
    list('merged-dirty', 'Merged but dirty (review before removing)');
    list('stale', 'Stale unmerged (revive, land, or abandon)');
    list('orphan-unmerged', 'Orphan unmerged branches (review)');
    list('prunable', 'Prunable (path missing)');
    list('detached', 'Detached worktrees');
  }
  if (args.includes('--apply-safe')) {
    const actions = applySafe(rows);
    console.log(actions.length ? actions.join('\n') : 'nothing safe to remove');
  }
  if (
    args.includes('--strict') &&
    (counts['safe-remove'] > 0 || counts['orphan-merged'] > 0 || counts.stale > 0)
  ) {
    process.exit(1);
  }
}
