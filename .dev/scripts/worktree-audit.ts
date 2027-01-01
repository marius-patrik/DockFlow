/**
 * Worktree/branch lifetime audit (.agents/requirements/autonomy.md item 14).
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
import { collectAudit } from './collect-audit';
import { summarise } from './summarise';
import { git } from './worktree-audit-git';
import { gitOk } from './worktree-audit-git-ok';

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
