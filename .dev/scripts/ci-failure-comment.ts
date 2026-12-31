/**
 * CI exact failures as one PR comment per head (Patrik, 2027-01-01):
 * "make it so ci posts exact failures as a comment on prs".
 *
 * Canonical mechanism, also documented for DarkFactory installs in
 * .agents/docs/guides/darkfactory-install.md (PR #886 branch):
 * .github/workflows/ci-failure-comment.yml fires on workflow_run
 * completed for CI and Up to date, and this script reconciles exactly
 * one comment per PR per head SHA. The comment carries a hidden marker
 * with the head SHA and one delimited section per workflow, so a
 * second workflow (or a rerun) updates its own section in place and
 * never duplicates the comment or another workflow's section. A later
 * success on the same head replaces that workflow's failure section
 * with a passed line, so the comment never claims a stale red.
 *
 * Each failure section names the failed job, the failed step, the
 * root files and failing tests extracted from the job log, and a log
 * excerpt around the first error markers, with links to the run and
 * job. Nobody should have to open the Actions UI to learn why CI is
 * red; the exact failure is on the PR.
 */

export interface FailedStep {
  name: string;
  conclusion: string | null;
}

export interface FailedJob {
  id: number;
  name: string;
  conclusion: string | null;
  htmlUrl: string;
  steps: FailedStep[];
  log: string;
}

export interface FailureReport {
  workflowName: string;
  conclusion: string;
  runId: number;
  runUrl: string;
  headSha: string;
  jobs: FailedJob[];
}

/** Hidden marker identifying the one comment for a head SHA. */
export function commentMarker(headSha: string): string {
  return `<!-- ci-failure-comment head=${headSha} -->`;
}

function sectionStart(workflowName: string): string {
  return `<!-- ci-failure-section workflow=${workflowName} -->`;
}

const SECTION_END = '<!-- /ci-failure-section -->';

/** Strip the ISO timestamp GitHub prefixes to every log line. */
export function stripLogTimestamp(line: string): string {
  return line.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, '');
}

const ERROR_LINE =
  /(error|fail|✗|×|exception|panic|not ok|assertion|expected|received|timed? ?out|conflicting)/i;

/**
 * Log excerpt: lines around the first error markers, deduplicated,
 * bounded. Falls back to the log tail when nothing matches, because a
 * tail is still more exact than no excerpt at all.
 */
export function logExcerpt(log: string, maxLines = 40): string {
  const lines = log.split('\n').map(stripLogTimestamp);
  const picked = new Set<number>();
  let hits = 0;
  for (let i = 0; i < lines.length && hits < 12; i++) {
    const line = lines[i] ?? '';
    if (ERROR_LINE.test(line) && !/^\s*$/.test(line)) {
      hits++;
      for (let j = Math.max(0, i - 2); j <= Math.min(lines.length - 1, i + 4); j++) picked.add(j);
    }
  }
  const chosen =
    picked.size > 0
      ? [...picked].sort((a, b) => a - b).flatMap((i) => lines[i] ?? [])
      : lines.slice(-maxLines);
  const bounded = chosen.slice(0, maxLines).map((line) => line.slice(0, 300));
  return bounded.join('\n').trim();
}

const FILE_PATH =
  /(?:^|[\s('"`])((?:[\w.@-]+\/)+[\w.@-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|ya?ml|toml|md|css|rs|py|sh|ps1|sql|html))(?:[:)\s'"`,]|$)/g;

/** Root files named in the log, most-mentioned first, bounded. */
export function rootFiles(log: string, max = 12): string[] {
  const counts = new Map<string, number>();
  for (const match of log.matchAll(FILE_PATH)) {
    const path = (match[1] ?? '').replace(/^\.\//, '');
    if (path.includes('node_modules/')) continue;
    counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([path]) => path);
}

/** Failing test names from bun/jest/vitest style log lines. */
export function failingTests(log: string, max = 20): string[] {
  const names = new Set<string>();
  for (const raw of log.split('\n')) {
    const line = stripLogTimestamp(raw).trim();
    const match =
      line.match(/^\(fail\)\s+(.+)$/) ??
      line.match(/^✗\s+(.+)$/) ??
      line.match(/^FAIL\s+(.+)$/) ??
      line.match(/^not ok\s+\d+\s+-?\s*(.+)$/);
    if (match?.[1]) names.add(match[1].slice(0, 200));
    if (names.size >= max) break;
  }
  return [...names];
}

/** One workflow's section of the per-head comment. */
export function renderSection(report: FailureReport): string {
  const lines = [sectionStart(report.workflowName)];
  if (report.conclusion === 'success') {
    lines.push(
      `### ✅ ${report.workflowName} passed on \`${report.headSha.slice(0, 9)}\` — [run](${report.runUrl})`,
    );
  } else {
    lines.push(
      `### ❌ ${report.workflowName} ${report.conclusion} on \`${report.headSha.slice(0, 9)}\` — [run ${report.runId}](${report.runUrl})`,
      '',
    );
    if (report.jobs.length === 0) {
      lines.push('No failed job was reported by the Actions API for this run.', '');
    }
    for (const job of report.jobs) {
      const failedSteps = job.steps.filter(
        (step) => step.conclusion === 'failure' || step.conclusion === 'timed_out',
      );
      lines.push(
        `#### Job: [${job.name}](${job.htmlUrl}) (${job.conclusion ?? 'failed'})`,
        '',
        `- **Failed step:** ${
          failedSteps.length > 0
            ? failedSteps.map((step) => `\`${step.name}\``).join(', ')
            : 'not reported'
        }`,
      );
      const files = rootFiles(job.log);
      if (files.length > 0) {
        lines.push(`- **Root files:** ${files.map((file) => `\`${file}\``).join(', ')}`);
      }
      const tests = failingTests(job.log);
      if (tests.length > 0) {
        lines.push('- **Failing tests:**');
        for (const name of tests) lines.push(`  - \`${name}\``);
      }
      const excerpt = logExcerpt(job.log);
      if (excerpt) {
        lines.push(
          '',
          '<details><summary>Log excerpt</summary>',
          '',
          '```text',
          excerpt,
          '```',
          '',
          '</details>',
        );
      }
      lines.push('');
    }
  }
  lines.push(SECTION_END);
  return lines.join('\n');
}

/**
 * Reconcile the per-head comment body: replace this workflow's section
 * if present, append it otherwise. Other workflows' sections and the
 * marker survive untouched, so reruns and second workflows update in
 * place with no duplicates.
 */
export function reconcileCommentBody(
  existing: string | null,
  report: FailureReport,
  updatedAt: string,
): string {
  const section = renderSection(report);
  const header = [
    commentMarker(report.headSha),
    `## CI exact failures — head \`${report.headSha.slice(0, 9)}\``,
    '',
    `One comment per head, updated in place. Last update ${updatedAt}.`,
    '',
  ].join('\n');
  if (!existing?.includes(commentMarker(report.headSha))) {
    return `${header}${section}\n`;
  }
  const start = existing.indexOf(sectionStart(report.workflowName));
  if (start === -1) {
    const body = existing.replace(/Last update .*?\./, `Last update ${updatedAt}.`);
    return `${body.trimEnd()}\n\n${section}\n`;
  }
  const end = existing.indexOf(SECTION_END, start);
  const tail = end === -1 ? '' : existing.slice(end + SECTION_END.length);
  const body = `${existing.slice(0, start)}${section}${tail}`;
  return body.replace(/Last update .*?\./, `Last update ${updatedAt}.`);
}

// --- GitHub API reconciliation (workflow entry point) ---

interface GhJob {
  id: number;
  name: string;
  conclusion: string | null;
  // biome-ignore lint/style/useNamingConvention: GitHub API field name
  html_url: string;
  steps?: { name: string; conclusion: string | null }[];
}

async function gh<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API ${init?.method ?? 'GET'} ${path} -> ${response.status}`);
  }
  return (await response.json()) as T;
}

async function jobLog(token: string, repo: string, jobId: number): Promise<string> {
  const response = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${jobId}/logs`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!response.ok) return `(log unavailable: HTTP ${response.status})`;
  const text = await response.text();
  // Bound memory: failure evidence lives at the end of long logs.
  return text.length > 2_000_000 ? text.slice(-2_000_000) : text;
}

async function resolvePrNumbers(
  token: string,
  repo: string,
  headSha: string,
  env: Record<string, string | undefined>,
): Promise<number[]> {
  const fromEnv = (env.PR_NUMBERS ?? '')
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => value > 0);
  if (fromEnv.length > 0) return fromEnv;
  const pulls = await gh<{ number: number }[]>(
    token,
    `/repos/${repo}/commits/${headSha}/pulls?per_page=20`,
  );
  return pulls.map((pull) => pull.number);
}

async function collectFailedJobs(
  token: string,
  repo: string,
  runId: number,
  conclusion: string,
): Promise<FailedJob[]> {
  if (conclusion === 'success') return [];
  const jobs: FailedJob[] = [];
  for (let page = 1; ; page++) {
    const data = await gh<{ jobs: GhJob[] }>(
      token,
      `/repos/${repo}/actions/runs/${runId}/jobs?per_page=100&page=${page}`,
    );
    for (const job of data.jobs) {
      if (job.conclusion === 'failure' || job.conclusion === 'timed_out') {
        jobs.push({
          id: job.id,
          name: job.name,
          conclusion: job.conclusion,
          htmlUrl: job.html_url,
          steps: job.steps ?? [],
          log: await jobLog(token, repo, job.id),
        });
      }
    }
    if (data.jobs.length < 100) break;
  }
  return jobs;
}

async function upsertComment(
  token: string,
  repo: string,
  pr: number,
  report: FailureReport,
  updatedAt: string,
): Promise<void> {
  const marker = commentMarker(report.headSha);
  let existing: { id: number; body: string } | undefined;
  for (let page = 1; !existing; page++) {
    const comments = await gh<{ id: number; body: string }[]>(
      token,
      `/repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`,
    );
    existing = comments.find((comment) => comment.body?.includes(marker));
    if (comments.length < 100) break;
  }
  const body = reconcileCommentBody(existing?.body ?? null, report, updatedAt);
  if (existing) {
    await gh(token, `/repos/${repo}/issues/comments/${existing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    });
    console.log(`updated comment ${existing.id} on PR #${pr} for head ${report.headSha}`);
  } else if (report.conclusion !== 'success') {
    const created = await gh<{ id: number }>(token, `/repos/${repo}/issues/${pr}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    console.log(`created comment ${created.id} on PR #${pr} for head ${report.headSha}`);
  } else {
    console.log(
      `PR #${pr} head ${report.headSha} passed with no failure comment; nothing to update`,
    );
  }
}

export async function main(env: Record<string, string | undefined>): Promise<void> {
  const token = env.GITHUB_TOKEN;
  const repo = env.GITHUB_REPOSITORY;
  const runId = Number(env.RUN_ID);
  const headSha = env.HEAD_SHA ?? '';
  const workflowName = env.WORKFLOW_NAME ?? 'CI';
  const conclusion = env.CONCLUSION ?? 'failure';
  const runUrl = env.RUN_URL ?? '';
  if (!token || !repo || !runId || !headSha) {
    throw new Error('ci-failure-comment needs GITHUB_TOKEN, GITHUB_REPOSITORY, RUN_ID, HEAD_SHA');
  }

  const prNumbers = await resolvePrNumbers(token, repo, headSha, env);
  if (prNumbers.length === 0) {
    console.log(`no PR for head ${headSha}; nothing to comment`);
    return;
  }
  const jobs = await collectFailedJobs(token, repo, runId, conclusion);
  const report: FailureReport = { workflowName, conclusion, runId, runUrl, headSha, jobs };
  const updatedAt = new Date().toISOString();
  for (const pr of prNumbers) {
    await upsertComment(token, repo, pr, report, updatedAt);
  }
}

if (import.meta.main) {
  await main(process.env);
}
