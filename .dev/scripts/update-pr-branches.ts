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

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export type BranchCommand = 'update' | 'rebase';

export function parseBranchCommand(body: string): BranchCommand | null {
  const first = body.trim().split(/\s+/)[0];
  if (first === '/update-branch') return 'update';
  if (first === '/rebase') return 'rebase';
  return null;
}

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

export function decideUpdate(
  pr: PullRequestSummary,
  repo: string,
  behindBy: number,
  force = false,
): UpdateDecision {
  if (pr.headRepo !== repo) return { action: 'skip', reason: 'fork head' };
  if (pr.headRef === 'dev' || pr.headRef === 'main')
    return { action: 'skip', reason: 'protected head, back-merge via PR' };
  if (!force && pr.draft) return { action: 'skip', reason: 'draft' };
  if (!force && pr.labels.includes('no-auto-update'))
    return { action: 'skip', reason: 'no-auto-update label' };
  if (behindBy <= 0) return { action: 'skip', reason: 'already up to date' };
  return { action: 'update' };
}

const FORMAT_EXTENSIONS = new Set([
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

/** Files Biome formatting bot-pushes: PR-changed, still present, formattable. */
export function formattableFiles(changed: string[], present: (path: string) => boolean): string[] {
  return changed.filter((path) => {
    const dot = path.lastIndexOf('.');
    return dot > 0 && FORMAT_EXTENSIONS.has(path.slice(dot)) && present(path);
  });
}

const token = process.env.GITHUB_TOKEN ?? '';
const repo = process.env.GITHUB_REPOSITORY ?? '';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const baseArg = args[args.indexOf('--base') + 1] ?? 'all';
const prArg = args.includes('--pr') ? Number(args[args.indexOf('--pr') + 1]) : null;

async function api(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
    },
  });
}

// GitHub API field names are wire-fixed; computed keys keep them exact.
const FULL_NAME = 'full_name';
const BEHIND_BY = 'behind_by';

interface ApiPull {
  number: number;
  draft: boolean;
  head: { ref: string; sha: string; repo: { [FULL_NAME]: string } | null };
  base: { ref: string };
  labels: { name: string }[];
}

function summarise(pr: ApiPull): PullRequestSummary {
  return {
    number: pr.number,
    draft: pr.draft,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    headRepo: pr.head.repo?.[FULL_NAME] ?? null,
    baseRef: pr.base.ref,
    labels: pr.labels.map((label) => label.name),
  };
}

async function listPulls(base: string): Promise<ApiPull[]> {
  const pulls: ApiPull[] = [];
  for (let page = 1; ; page++) {
    const res = await api(
      `/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100&page=${page}`,
    );
    if (!res.ok) throw new Error(`list PRs base=${base}: ${res.status}`);
    const batch = (await res.json()) as ApiPull[];
    pulls.push(...batch);
    if (batch.length < 100) return pulls;
  }
}

async function behindBy(pr: PullRequestSummary): Promise<number> {
  const res = await api(`/compare/${encodeURIComponent(pr.baseRef)}...${pr.headSha}`);
  if (!res.ok) throw new Error(`compare PR #${pr.number}: ${res.status}`);
  const body = (await res.json()) as { [BEHIND_BY]: number };
  return body[BEHIND_BY];
}

async function setNeedsRebaseLabel(pr: PullRequestSummary, needed: boolean): Promise<void> {
  const has = pr.labels.includes('needs-rebase');
  if (needed && !has) {
    await api(`/issues/${pr.number}/labels`, {
      method: 'POST',
      body: JSON.stringify({ labels: ['needs-rebase'] }),
    });
    await api(`/issues/${pr.number}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        body: `Auto-rebase of \`${pr.headRef}\` onto \`${pr.baseRef}\` hit conflicts and was aborted. Resolve locally: \`git fetch origin && git rebase origin/${pr.baseRef}\`, or comment \`/rebase\` to retry. PRs merge only when up to date with their base.`,
      }),
    });
  } else if (!needed && has) {
    await api(`/issues/${pr.number}/labels/needs-rebase`, {
      method: 'DELETE',
    });
  }
}

function git(...argv: string[]): string {
  return execFileSync('git', argv, { encoding: 'utf8' }).trim();
}

function gitOk(...argv: string[]): boolean {
  try {
    execFileSync('git', argv, { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function biomeFormat(files: string[]): string[] {
  const failed: string[] = [];
  const local = 'node_modules/.bin/biome';
  for (const file of files) {
    try {
      if (existsSync(local)) execFileSync(local, ['format', '--write', file], { stdio: 'pipe' });
      else
        execFileSync('bun', ['x', '@biomejs/biome', 'format', '--write', file], { stdio: 'pipe' });
    } catch {
      failed.push(file);
    }
  }
  return failed;
}

/**
 * Return the shared checkout to a clean state between PRs. One PR's
 * conflict, failed push or format residue must never poison the next
 * PR's checkout ("you need to resolve your current index first"
 * cascaded through a whole sweep, 2026-12-30).
 */
function resetWorktree(): void {
  gitOk('rebase', '--abort');
  gitOk('merge', '--abort');
  gitOk('reset', '--hard', 'HEAD');
  gitOk('clean', '-fd');
}

/** Rebase (when behind) + format + bot push one PR. Returns a report line. */
async function rebaseAndFormat(pr: PullRequestSummary, behind: number): Promise<string> {
  resetWorktree();
  git('fetch', 'origin', pr.headRef, pr.baseRef);
  git('checkout', '-B', pr.headRef, `origin/${pr.headRef}`);
  if (behind > 0 && !gitOk('rebase', `origin/${pr.baseRef}`)) {
    resetWorktree();
    await setNeedsRebaseLabel(pr, true);
    return `#${pr.number} CONFLICT rebasing onto ${pr.baseRef} (behind ${behind}), aborted`;
  }
  const changed = git('diff', '--name-only', `origin/${pr.baseRef}...HEAD`)
    .split('\n')
    .filter(Boolean);
  const failed = biomeFormat(formattableFiles(changed, (path) => existsSync(path)));
  let formatted = false;
  if (git('status', '--porcelain')) {
    git('add', '-A');
    git('commit', '-m', 'style: biome format (bot)');
    formatted = true;
  }
  if (git('rev-parse', 'HEAD') === pr.headSha) {
    await setNeedsRebaseLabel(pr, false);
    return `#${pr.number} already up to date and formatted`;
  }
  git('push', `--force-with-lease=${pr.headRef}:${pr.headSha}`, 'origin', `HEAD:${pr.headRef}`);
  await setNeedsRebaseLabel(pr, false);
  const parts = [
    behind > 0 ? `rebased onto ${pr.baseRef} (was behind ${behind})` : 'up to date',
    formatted ? 'bot format commit' : 'no format changes',
  ];
  if (failed.length) parts.push(`format failed: ${failed.join(', ')}`);
  return `#${pr.number} ${parts.join('; ')}`;
}

async function updatePull(pr: PullRequestSummary): Promise<string> {
  const behind = await behindBy(pr);
  const decision = decideUpdate(pr, repo, behind, force);
  const upToDate = decision.action === 'skip' && decision.reason === 'already up to date';
  if (decision.action === 'skip' && !upToDate)
    return `#${pr.number} skip (${decision.reason}, behind ${behind})`;
  if (dryRun)
    return `#${pr.number} would ${behind > 0 ? `rebase onto ${pr.baseRef}` : 'format-check'} (behind ${behind})`;
  try {
    return await rebaseAndFormat(pr, behind);
  } catch (error) {
    resetWorktree();
    return `#${pr.number} ERROR: ${error instanceof Error ? error.message.slice(0, 300) : String(error)}`;
  }
}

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

if (import.meta.main) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
