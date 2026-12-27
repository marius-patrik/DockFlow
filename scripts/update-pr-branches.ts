/**
 * Auto-update open PR branches with their base (Patrik 2026-12-28).
 *
 * Contract: .agents/notes/plans/ci-up-to-date-branches.md
 * Usage: bun scripts/update-pr-branches.ts --base dev|main|all [--pr N] [--dry-run]
 * Env: GITHUB_TOKEN, GITHUB_REPOSITORY (owner/repo).
 *
 * Merges the base tip into each behind PR head via the GitHub
 * update-branch API (expected-head-SHA guarded, never force-pushes).
 * Skips drafts, forks, `no-auto-update`-labelled PRs and head=`dev`
 * (promotion back-merge goes through its own PR). Conflicts label the
 * PR `needs-rebase` and comment once; success clears the label.
 */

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
): UpdateDecision {
  if (pr.draft) return { action: 'skip', reason: 'draft' };
  if (pr.headRepo !== repo) return { action: 'skip', reason: 'fork head' };
  if (pr.headRef === 'dev' || pr.headRef === 'main')
    return { action: 'skip', reason: 'protected head, back-merge via PR' };
  if (pr.labels.includes('no-auto-update'))
    return { action: 'skip', reason: 'no-auto-update label' };
  if (behindBy <= 0) return { action: 'skip', reason: 'already up to date' };
  return { action: 'update' };
}

const token = process.env.GITHUB_TOKEN ?? '';
const repo = process.env.GITHUB_REPOSITORY ?? '';
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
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

interface ApiPull {
  number: number;
  draft: boolean;
  // biome-ignore lint/style/useNamingConvention: GitHub API field name
  head: { ref: string; sha: string; repo: { full_name: string } | null };
  base: { ref: string };
  labels: { name: string }[];
}

function summarise(pr: ApiPull): PullRequestSummary {
  return {
    number: pr.number,
    draft: pr.draft,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    headRepo: pr.head.repo?.full_name ?? null,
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
  // biome-ignore lint/style/useNamingConvention: GitHub API field name
  const body = (await res.json()) as { behind_by: number };
  return body.behind_by;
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
        body: `This branch is behind \`${pr.baseRef}\` and auto-update hit a conflict. Rebase/merge \`${pr.baseRef}\` in, or comment \`/rebase\` to retry. PRs merge only when up to date with their base.`,
      }),
    });
  } else if (!needed && has) {
    await api(`/issues/${pr.number}/labels/needs-rebase`, {
      method: 'DELETE',
    });
  }
}

async function updatePull(pr: PullRequestSummary): Promise<string> {
  const behind = await behindBy(pr);
  const decision = decideUpdate(pr, repo, behind);
  if (decision.action === 'skip')
    return `#${pr.number} skip (${decision.reason}, behind ${behind})`;
  if (dryRun) return `#${pr.number} would update (behind ${behind})`;
  const res = await api(`/pulls/${pr.number}/update-branch`, {
    method: 'PUT',
    // biome-ignore lint/style/useNamingConvention: GitHub API field name
    body: JSON.stringify({ expected_head_sha: pr.headSha }),
  });
  if (res.ok) {
    await setNeedsRebaseLabel(pr, false);
    return `#${pr.number} updated with ${pr.baseRef} (was behind ${behind})`;
  }
  const detail = await res.text();
  await setNeedsRebaseLabel(pr, true);
  return `#${pr.number} CONFLICT updating with ${pr.baseRef}: ${res.status} ${detail.slice(0, 200)}`;
}

async function main(): Promise<void> {
  if (!token || !repo) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required');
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
      `${lines.filter((l) => l.includes(' updated ')).length} updated, ` +
      `${lines.filter((l) => l.includes('CONFLICT')).length} conflict(s)`,
  );
  if (prArg !== null && lines.some((l) => l.includes('CONFLICT'))) process.exit(1);
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
