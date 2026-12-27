/**
 * Worktree-by-default enforcement (docs/plans/autonomy.md phase 2):
 * implementation work happens in an agent slot worktree on an
 * `agent/slot-<n>-<task>` branch, never as direct commits on main in
 * the shared checkout — that is what produced hundreds of unstaged
 * files and swept, non-atomic commits. Integration merges into main
 * are the exception and are not direct commits.
 *
 * Usage:
 *   bun scripts/worktree-guard.ts [--hook]
 * Exit 1 (with the fix) when a direct commit on main is attempted
 * without DOCKFLOW_ALLOW_MAIN_COMMIT=1 (integration/human escape,
 * deliberate and visible in the command). Without --hook it also
 * passes outside a git checkout (docs tooling, tarballs).
 */
import { execFileSync } from 'node:child_process';

export interface GuardInput {
  branch: string | null;
  allowMainCommit: boolean;
}

export interface GuardVerdict {
  ok: boolean;
  reason: string;
}

export function evaluateGuard({ branch, allowMainCommit }: GuardInput): GuardVerdict {
  if (branch === null) return { ok: true, reason: 'not a git checkout' };
  if (branch !== 'main' && branch !== 'master')
    return { ok: true, reason: `branch ${branch} (slot worktree)` };
  if (allowMainCommit)
    return { ok: true, reason: 'direct main commit explicitly allowed (integration)' };
  return {
    ok: false,
    reason:
      'direct commits on main are blocked (worktree-by-default). ' +
      'Claim a slot: bun scripts/dispatch.ts <task-slug>, work in its ' +
      'worktree, integrate via bun scripts/merge-queue.ts <branch>. ' +
      'Integration/human escape: DOCKFLOW_ALLOW_MAIN_COMMIT=1 git commit …',
  };
}

function currentBranch(): string | null {
  try {
    const branch = execFileSync('git', ['branch', '--show-current'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return branch || null;
  } catch {
    return null;
  }
}

if (import.meta.main) {
  const verdict = evaluateGuard({
    branch: currentBranch(),
    allowMainCommit: process.env.DOCKFLOW_ALLOW_MAIN_COMMIT === '1',
  });
  console.log(`${verdict.ok ? 'ok' : 'FAIL'} worktree-guard: ${verdict.reason}`);
  process.exit(verdict.ok ? 0 : 1);
}
