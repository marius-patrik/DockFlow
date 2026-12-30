/**
 * Auto-rebase open PR branches onto their base + bot formatting
 * (2026-12-28 01:40: "make it so ci automatically rebases dev
 * based branches if no conflicts", "via bot push", "and formatting
 * should also bot push").
 *
 * Contract: .agents/notes/plans/ci-up-to-date-branches.md
 * Usage: bun .dev/scripts/update-pr-branches.ts --base dev|main|all [--pr N]
 *        [--force] [--dry-run]
 * Env: GITHUB_TOKEN, GITHUB_REPOSITORY (owner/repo).
 *
 * For each behind PR head: git rebase onto the base tip (never a merge
 * commit), then Biome-format the files the PR changes and commit any
 * formatting as github-actions[bot], then push --force-with-lease
 * guarded by the head SHA seen at listing time. Up-to-date PRs still
 * get the formatting pass. Skips drafts, forks, `no-auto-update`
 * PRs and head=`dev`/`main` (promotion back-merge via its own PR);
 * `--force` (explicit /rebase or /update-branch command) lifts the
 * draft and no-auto-update skips only. Rebase conflicts abort clean,
 * label the PR `needs-rebase` and comment once; success clears it.
 */

import { api } from './update-pr-branches-api';
import { git } from './update-pr-branches-git';
import { listPulls } from './update-pr-branches-list-pulls';
import { summarise } from './update-pr-branches-summarise';
import { updatePull } from './update-pr-branches-update-pull';

async function main(): Promise<void> {
  if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required');
  git('config', 'user.name', 'github-actions[bot]');
  git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
  let pulls: ApiPull[];
  if (prArg !== null) {
    const res = await api(`/pulls/${prArg}`);
    if (!res.ok) throw new Error(`get PR #${prArg}: ${res.status}`);
    pulls = [(await res.json()) as ApiPull];
  } else {
    const bases = baseArg === 'all' ? ['dev', 'main'] : [baseArg];
    pulls = (await Promise.all(bases.map(listPulls))).flat();
  }
  const lines: string[] = [];
  for (const pr of pulls) lines.push(await updatePull(summarise(pr)));
  for (const line of lines) console.log(line);
  console.log(
    `update-pr-branches: ${pulls.length} open PR(s) checked, ` +
      `${lines.filter((l) => l.includes('rebased onto')).length} rebased, ` +
      `${lines.filter((l) => l.includes('bot format commit')).length} formatted, ` +
      `${lines.filter((l) => l.includes('CONFLICT')).length} conflict(s)`,
  );
  if (prArg !== null && lines.some((l) => l.includes('CONFLICT') || l.includes('ERROR')))
    process.exit(1);
}

export type BranchCommand = 'update' | 'rebase';

export interface PullRequestSummary {
  number: number;
  draft: boolean;
  headRef: string;
  headSha: string;
  headRepo: string | null;
  baseRef: string;
  labels: string[];
}

export type UpdateDecision = { action: 'update' } | { action: 'skip'; reason: string };

export const FORMAT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.jsonc',
  '.css',
]);

export const token = process.env.GITHUB_TOKEN ?? '';

export const repo = process.env.GITHUB_REPOSITORY ?? '';

const args = process.argv.slice(2);

export const dryRun = args.includes('--dry-run');

export const force = args.includes('--force');

const baseArg = args[args.indexOf('--base') + 1] ?? 'all';

const prArg = args.includes('--pr') ? Number(args[args.indexOf('--pr') + 1]) : null;

// GitHub API field names are wire-fixed; computed keys keep them exact.
export const FULL_NAME = 'full_name';

export const BEHIND_BY = 'behind_by';

export interface ApiPull {
  number: number;
  draft: boolean;
  head: { ref: string; sha: string; repo: { [FULL_NAME]: string } | null };
  base: { ref: string };
  labels: { name: string }[];
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
