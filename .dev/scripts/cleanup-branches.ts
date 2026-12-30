/**
 * Automated parallel branch/worktree cleanup (2026-12-28:
 * "parallelize this as much as we can, you are doing it too much
 * by hand"; 280 remote branches).
 *
 * One command, no hand work:
 *   bun .dev/scripts/cleanup-branches.ts              # dry-run report
 *   bun .dev/scripts/cleanup-branches.ts --apply      # local + remote
 *   bun .dev/scripts/cleanup-branches.ts --apply --local-only
 *   bun .dev/scripts/cleanup-branches.ts --apply --remote-only
 *   bun .dev/scripts/cleanup-branches.ts --setup-github
 *     (default branch = dev, delete head branch on PR merge —
 *      stops merged branches accumulating at the source)
 *
 * Safety contract — a branch is deleted only when ALL hold:
 *   - its tip is an ancestor of the base (origin/dev by default),
 *     i.e. every commit is already in dev;
 *   - it is not dev/main/the current branch;
 *   - it is not the head of an open PR (checked via gh, local or
 *     via the push-host mirror when the VM has no gh login);
 *   - locally: its worktree (if any) is clean (checked in
 *     parallel) and is not the worktree this runs from.
 * Unmerged branches/worktrees are never touched — stack tips and
 * in-flight slices survive by construction.
 *
 * Parallelism: dirty checks and worktree removals run through a
 * bounded pool (--concurrency, default 16); remote deletions are
 * batched refspec pushes (40 refs/push, 4 pushes in flight)
 * through the Mac mirror when direct push has no credentials.
 * Remote inventory comes from a public fetch of origin (no auth
 * needed to read a public repo), so merged-ness is computed
 * locally with git ancestry, not 280 API compare calls.
 */

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { chunk } from './chunk';
import { gh } from './cleanup-branches-gh';
import { gitLines } from './cleanup-branches-git-lines';
import { listWorktrees } from './cleanup-branches-list-worktrees';
import { run } from './cleanup-branches-run';
import { pool } from './pool';
import { selectDeletable } from './select-deletable';

async function openPrHeads(): Promise<Set<string>> {
  const r = await gh([
    'pr',
    'list',
    '--repo',
    repoSlug,
    '--state',
    'open',
    '--limit',
    '500',
    '--json',
    'headRefName',
    '--jq',
    '.[].headRefName',
  ]);
  if (r.code !== 0) {
    throw new Error(`cannot list open PRs (refusing to delete blind): ${r.out.trim()}`);
  }
  return new Set(
    r.out
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

async function cleanupLocal(opts: {
  base: string;
  apply: boolean;
  concurrency: number;
  openPrHeads: Set<string>;
  minAgeHours: number;
}): Promise<{ deleted: string[]; skippedDirty: string[]; candidates: number }> {
  const [mergedDev, mergedMain, currentLines, worktrees] = await Promise.all([
    gitLines(['branch', '--merged', opts.base, '--format=%(refname:short)']),
    gitLines(['branch', '--merged', 'origin/main', '--format=%(refname:short)']).catch(() => []),
    gitLines(['branch', '--show-current']),
    listWorktrees(),
  ]);
  // Historical slices merged to main before dev existed; ancestry
  // into either integration branch means the work is landed.
  const merged = [...new Set([...mergedDev, ...mergedMain])];
  const ages = new Map(
    (
      await gitLines([
        'for-each-ref',
        'refs/heads',
        '--format=%(refname:short)%09%(committerdate:unix)',
      ])
    ).map((l) => {
      const [n, t] = l.split('\t');
      return [n, Number(t)] as const;
    }),
  );
  const cutoff = Date.now() / 1000 - opts.minAgeHours * 3600;
  const candidates = selectDeletable({
    merged,
    openPrHeads: opts.openPrHeads,
    current: currentLines[0] ?? '',
  }).filter((b) => (ages.get(b) ?? 0) < cutoff);
  const wtByBranch = new Map(
    worktrees.filter((w) => w.branch).map((w) => [w.branch as string, w.path]),
  );
  // Parallel dirty check — the expensive part, fanned out.
  const dirty = await pool(candidates, opts.concurrency, async (branch) => {
    const wt = wtByBranch.get(branch);
    if (!wt || wt === root || !existsSync(wt)) return wt === root;
    const r = await run(['git', 'status', '--porcelain'], { cwd: wt });
    return r.code !== 0 || r.out.trim().length > 0;
  });
  const clean = candidates.filter((_, i) => !dirty[i]);
  const skippedDirty = candidates.filter((_, i) => dirty[i]);
  if (!opts.apply) return { deleted: clean, skippedDirty, candidates: candidates.length };

  // Parallel worktree removal (no --force: git refuses if a tree
  // went dirty since the check), one serial retry for lock races.
  const withWt = clean.filter((b) => wtByBranch.has(b));
  const failed: string[] = [];
  await pool(withWt, opts.concurrency, async (branch) => {
    const wt = wtByBranch.get(branch) as string;
    const r = await run(['git', 'worktree', 'remove', wt]);
    if (r.code !== 0) failed.push(branch);
  });
  for (const branch of failed) {
    const wt = wtByBranch.get(branch) as string;
    await run(['git', 'worktree', 'remove', wt]); // serial retry
  }
  await run(['git', 'worktree', 'prune']);
  // Batch branch deletion in parallel chunks. -D is safe here:
  // ancestry into base was verified above; -d would re-check
  // against HEAD, which is not the integration branch.
  const deleted: string[] = [];
  await pool(chunk(clean, 40), 4, async (group) => {
    const r = await run(['git', 'branch', '-D', ...group]);
    if (r.code === 0) deleted.push(...group);
    else {
      for (const b of group) {
        if ((await run(['git', 'branch', '-D', b])).code === 0) deleted.push(b);
      }
    }
  });
  return { deleted, skippedDirty, candidates: candidates.length };
}

async function cleanupRemote(opts: {
  base: string;
  apply: boolean;
  openPrHeads: Set<string>;
}): Promise<{ deleted: string[]; candidates: number; total: number }> {
  // Public fetch: inventory + ancestry locally, zero API compares.
  const fetch = await run([
    'git',
    'fetch',
    '--prune',
    'origin',
    '+refs/heads/*:refs/remotes/origin/*',
  ]);
  if (fetch.code !== 0) throw new Error(`fetch origin failed: ${fetch.out.trim()}`);
  const [all, mergedDev, mergedMain, currentLines] = await Promise.all([
    gitLines(['for-each-ref', 'refs/remotes/origin', '--format=%(refname:short)']),
    gitLines(['branch', '-r', '--merged', opts.base, '--format=%(refname:short)']),
    gitLines(['branch', '-r', '--merged', 'origin/main', '--format=%(refname:short)']).catch(
      () => [],
    ),
    gitLines(['branch', '--show-current']),
  ]);
  const mergedRemote = [...new Set([...mergedDev, ...mergedMain])];
  const strip = (s: string) => s.replace(/^origin\//, '');
  const candidates = selectDeletable({
    merged: mergedRemote.map(strip),
    openPrHeads: opts.openPrHeads,
    current: currentLines[0] ?? '',
  }).filter((b) => b !== 'HEAD');
  if (!opts.apply) return { deleted: candidates, candidates: candidates.length, total: all.length };

  const deleted: string[] = [];
  const refspecs = (group: string[]) => group.map((b) => `:refs/heads/${b}`);
  await pool(chunk(candidates, 40), 4, async (group) => {
    let r = await run(['git', 'push', 'origin', ...refspecs(group)]);
    if (r.code !== 0) {
      // No VM credentials: delete through the Mac mirror's gh auth.
      r = await run([
        'ssh',
        '-F',
        sshConfig,
        macHost,
        `export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH; gh auth setup-git >/dev/null 2>&1; ` +
          `git -C ~/dev/dockflow-mirror.git push origin ${refspecs(group).join(' ')}`,
      ]);
    }
    if (r.code === 0) deleted.push(...group);
    else
      console.error(`remote delete chunk failed (${group.length}): ${r.out.trim().slice(0, 300)}`);
  });
  return { deleted, candidates: candidates.length, total: all.length };
}

async function setupGithub(): Promise<void> {
  const r = await gh([
    'repo',
    'edit',
    repoSlug,
    '--default-branch',
    'dev',
    '--delete-branch-on-merge',
  ]);
  if (r.code !== 0) throw new Error(`gh repo edit failed: ${r.out.trim()}`);
  const verify = await gh([
    'api',
    `repos/${repoSlug}`,
    '--jq',
    '"default=\\(.default_branch) delete_on_merge=\\(.delete_branch_on_merge)"',
  ]);
  console.log(`github: ${verify.out.trim()}`);
}

export const root = path.resolve(import.meta.dir, '../..');

export const sshConfig = path.join(homedir(), '.ssh/config');

export const macHost = process.env.DOCKFLOW_PUSH_HOST ?? 'dockflow-host';

const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';

export const PROTECTED_BRANCHES = new Set(['dev', 'main', 'master']);

export interface Worktree {
  path: string;
  branch: string | null;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const concurrency = Number(args[args.indexOf('--concurrency') + 1]) || 16;
  const minAgeHours = args.includes('--min-age-hours')
    ? Number(args[args.indexOf('--min-age-hours') + 1])
    : 2;
  const baseArg = args.includes('--base') ? args[args.indexOf('--base') + 1] : undefined;
  if (args.includes('--setup-github')) await setupGithub();

  const heads = await openPrHeads();
  const hasOriginDev = (await run(['git', 'rev-parse', '--verify', '-q', 'origin/dev'])).code === 0;
  const base = baseArg ?? (hasOriginDev ? 'origin/dev' : 'dev');
  console.log(
    `cleanup-branches: base=${base} open-PR heads protected=${heads.size} ` +
      `concurrency=${concurrency} mode=${apply ? 'APPLY' : 'dry-run'}`,
  );
  const jobs: Promise<void>[] = [];
  if (!args.includes('--remote-only')) {
    jobs.push(
      (async () => {
        const r = await cleanupLocal({ base, apply, concurrency, openPrHeads: heads, minAgeHours });
        console.log(
          `local: ${r.candidates} merged candidates, ${apply ? 'deleted' : 'would delete'} ` +
            `${r.deleted.length}, skipped dirty/current ${r.skippedDirty.length}` +
            (r.skippedDirty.length ? ` (${r.skippedDirty.slice(0, 8).join(', ')}…)` : ''),
        );
      })(),
    );
  }
  if (!args.includes('--local-only')) {
    jobs.push(
      (async () => {
        const r = await cleanupRemote({ base, apply, openPrHeads: heads });
        console.log(
          `remote: ${r.total} branches, ${r.candidates} merged candidates, ` +
            `${apply ? 'deleted' : 'would delete'} ${r.deleted.length}`,
        );
      })(),
    );
  }
  await Promise.all(jobs); // local + remote in parallel
  if (!apply) console.log('dry-run only — re-run with --apply to delete');
}
