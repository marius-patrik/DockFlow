/**
 * CI Changes job outputs (`.github/workflows/ci.yml`): hosted-first
 * runner allocation, docs/skills-only job selection, and the
 * generated headless matrix.
 *
 * Hosted-first allocation (ci-runner-allocator.ts, Patrik
 * 2027-01-01): portable jobs run on GitHub-hosted runners; the
 * self-hosted pool is overflow only, engaged when queued hosted
 * jobs across live CI runs pass HOSTED_OVERFLOW_QUEUED_JOBS
 * (ci-runner-allocator.ts). This job
 * probes that queue (actions:read token, early-exit past the
 * threshold); probe failure fails to hosted. The chosen route and
 * its reason are logged on every run.
 *
 * Docs/skills-only selection: when every changed file is Markdown
 * (docs and `.agents/skills/**` are all-Markdown; Biome excludes
 * `**\/*.md`, so no named code gate reads them), only the
 * dependency-free docs shard plus the Verify aggregator run —
 * the docs shard is the whole gate for docs-only changes
 * (.dev/scripts/verify-shards.ts). Heavy and named jobs report
 * skipped, which GitHub counts as success for required checks,
 * while Verify stays a real check via `--docs-only-verdict`
 * below. Classification is fail-safe: unknown changed-file set
 * (workflow_dispatch, fork head, compare API failure or
 * truncation, empty diff) means full CI, never a guessed skip.
 * The changed set comes from the compare API (base...head), so
 * renames count both paths: renaming code to `.md` is not
 * docs-only.
 *
 * Env in: EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT,
 * CI_POOL_VAR, HEAD_REPO, GITHUB_TOKEN, GITHUB_RUN_ID, BASE_SHA,
 * HEAD_SHA. Out: portable_runner (JSON label array shared by
 * every portable job), docs_only ("true"/"false") and
 * headless_matrix appended to $GITHUB_OUTPUT.
 *
 * `--docs-only-verdict` mode (Verify job, docs-only runs): reads
 * the GitHub `needs` context from NEEDS and exits 1 unless
 * Changes and the docs shard succeeded and every heavy/named job
 * was skipped (or succeeded); a failure, cancellation or missing
 * result fails closed. The heavy job list is the aggregator's
 * canonical one, imported, not restated.
 */
import { appendFileSync } from 'node:fs';
import { explorerShardCount } from '../explorer/space';
import { HOSTED_OVERFLOW_QUEUED_JOBS, portableRoute } from './ci-runner-allocator';
import { VERIFY_AGGREGATOR_HEAVY_JOBS } from './verify-aggregator/evaluate-verify-aggregator';

interface RunList {
  workflow_runs?: Array<{ id: number }>;
}
interface JobList {
  jobs?: Array<{ status: string; labels?: string[] }>;
}
interface Compare {
  total_commits?: number;
  files?: Array<{ filename: string; previous_filename?: string }>;
}

const apiHeaders = (token: string) => ({
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
});

/**
 * Queued hosted (`ubuntu-24.04`) jobs across live CI runs, or
 * undefined when the probe cannot answer. Early-exits once past
 * `threshold` (exact count beyond it changes nothing) and scans
 * at most 20 live runs, so the probe itself stays cheap under
 * overload. Jobs waiting on `needs` are not listed by the API
 * until their needs succeed, so queued here means actually
 * waiting for a hosted runner.
 */
export async function queuedHostedJobs(input: {
  repository: string;
  token: string;
  threshold: number;
  currentRunId?: string | undefined;
  fetchFn?: typeof fetch;
}): Promise<number | undefined> {
  const fetchFn = input.fetchFn ?? fetch;
  const headers = apiHeaders(input.token);
  const get = async <T>(url: string): Promise<T> => {
    const res = await fetchFn(url, { headers });
    if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
    return (await res.json()) as T;
  };
  try {
    const runIds = new Set<number>();
    for (const status of ['queued', 'in_progress']) {
      const data = await get<RunList>(
        `https://api.github.com/repos/${input.repository}/actions/workflows/ci.yml/runs?status=${status}&per_page=100`,
      );
      for (const run of data.workflow_runs ?? []) {
        if (String(run.id) !== input.currentRunId) runIds.add(run.id);
      }
    }
    let queued = 0;
    for (const runId of [...runIds].slice(0, 20)) {
      const data = await get<JobList>(
        `https://api.github.com/repos/${input.repository}/actions/runs/${runId}/jobs?per_page=100`,
      );
      queued += (data.jobs ?? []).filter(
        (job) => job.status === 'queued' && (job.labels ?? []).includes('ubuntu-24.04'),
      ).length;
      if (queued > input.threshold) return queued;
    }
    return queued;
  } catch (error) {
    console.log(`hosted-queue probe failed, failing to hosted-first: ${String(error)}`);
    return undefined;
  }
}

/**
 * Canonical overflow threshold, defined once in the allocator.
 * (The old .dev/ci-runners/config.json pool.overflowQueuedJobs
 * was pool-queue scale; hosted-queue scale differs, see allocator.)
 */
export function overflowThreshold(): number {
  return HOSTED_OVERFLOW_QUEUED_JOBS;
}

/**
 * Docs/skills-only: a non-empty changed set where every path is
 * Markdown. Skills (`.agents/skills/**`) are all-Markdown, so
 * they classify here with docs. Anything else — code, config,
 * workflow YAML, `.mdx` — is full CI.
 */
export function isDocsOnly(files: readonly string[]): boolean {
  return files.length > 0 && files.every((file) => file.toLowerCase().endsWith('.md'));
}

/**
 * Changed paths for base...head via the compare API, or undefined
 * when the set cannot be proven complete (fail-safe to full CI).
 * The compare API caps `files` at 300 and commits at 250; a
 * response at either cap may be truncated, so it proves nothing.
 */
export async function changedFiles(input: {
  repository: string;
  token: string;
  baseSha?: string | undefined;
  headSha?: string | undefined;
  fetchFn?: typeof fetch;
}): Promise<string[] | undefined> {
  const { baseSha, headSha } = input;
  if (!baseSha || !headSha || /^0+$/.test(baseSha) || baseSha === headSha) return undefined;
  const fetchFn = input.fetchFn ?? fetch;
  try {
    const res = await fetchFn(
      `https://api.github.com/repos/${input.repository}/compare/${baseSha}...${headSha}`,
      { headers: apiHeaders(input.token) },
    );
    if (!res.ok) throw new Error(`compare ${baseSha}...${headSha} -> ${res.status}`);
    const data = (await res.json()) as Compare;
    const files = data.files ?? [];
    if (files.length === 0 || files.length >= 300 || (data.total_commits ?? 0) >= 250)
      return undefined;
    return files.flatMap((file) =>
      file.previous_filename ? [file.previous_filename, file.filename] : [file.filename],
    );
  } catch (error) {
    console.log(`changed-files probe failed, failing safe to full CI: ${String(error)}`);
    return undefined;
  }
}

export interface DocsOnlyVerdict {
  ok: boolean;
  failures: string[];
}

/**
 * Verify verdict for a docs-only run: Changes and the docs shard
 * must have succeeded; every heavy/named job must be skipped (its
 * gate did not apply) or succeeded — never failure, cancelled or
 * missing, so a broken gate cannot hide behind docs-only.
 */
export function evaluateDocsOnlyVerdict(
  needs: Record<string, { result?: string } | undefined>,
): DocsOnlyVerdict {
  const failures: string[] = [];
  const resultOf = (job: string): string => needs[job]?.result ?? 'missing';
  for (const job of ['changes', 'docs']) {
    if (resultOf(job) !== 'success') failures.push(`${job}: ${resultOf(job)} (expected success)`);
  }
  for (const job of VERIFY_AGGREGATOR_HEAVY_JOBS) {
    const result = resultOf(job);
    if (result !== 'skipped' && result !== 'success')
      failures.push(`${job}: ${result} (expected skipped or success on a docs-only run)`);
  }
  return { ok: failures.length === 0, failures };
}

if (import.meta.main && process.argv.includes('--docs-only-verdict')) {
  let needs: Record<string, { result?: string }>;
  try {
    needs = JSON.parse(process.env.NEEDS ?? '') as Record<string, { result?: string }>;
  } catch {
    console.error('::error::Docs-only verdict: NEEDS env is not valid JSON');
    process.exit(1);
  }
  for (const [job, value] of Object.entries(needs)) {
    console.log(`${job}: ${value?.result ?? 'missing'}`);
  }
  const verdict = evaluateDocsOnlyVerdict(needs);
  if (!verdict.ok) {
    for (const failure of verdict.failures)
      console.error(`::error::Verify (docs-only): ${failure}`);
    process.exit(1);
  }
  console.log('Verify (docs-only): docs shard green, heavy/named jobs skipped by path selection.');
} else if (import.meta.main) {
  const {
    EVENT_NAME,
    GITHUB_REPOSITORY,
    GITHUB_OUTPUT,
    CI_POOL_VAR,
    HEAD_REPO,
    GITHUB_TOKEN,
    GITHUB_RUN_ID,
    BASE_SHA,
    HEAD_SHA,
  } = process.env;
  const threshold = overflowThreshold();
  // The pool can only engage as overflow when enrolled; probing
  // otherwise would waste API calls on a route that cannot change.
  const queued =
    CI_POOL_VAR === 'true' && GITHUB_TOKEN && GITHUB_REPOSITORY
      ? await queuedHostedJobs({
          repository: GITHUB_REPOSITORY,
          token: GITHUB_TOKEN,
          threshold,
          currentRunId: GITHUB_RUN_ID,
        })
      : undefined;
  // Throws on a DOCKFLOW_CI_POOL value that is neither exactly
  // "true"/"false" nor unset: the Changes job fails loudly instead
  // of silently changing routing on a typo.
  const { runner, route, reason } = portableRoute({
    variable: CI_POOL_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
    queuedHostedJobs: queued,
    overflowThreshold: threshold,
  });
  console.log(
    `portable_runner route=${route} queued_hosted_jobs=${queued ?? 'unknown'} ` +
      `overflow_threshold=${threshold} reason=${reason}`,
  );
  const files =
    GITHUB_TOKEN && GITHUB_REPOSITORY
      ? await changedFiles({
          repository: GITHUB_REPOSITORY,
          token: GITHUB_TOKEN,
          baseSha: BASE_SHA,
          headSha: HEAD_SHA,
        })
      : undefined;
  const docsOnly = files !== undefined && isDocsOnly(files);
  console.log(
    `docs_only=${docsOnly} changed_files=${files === undefined ? 'unknown (full CI)' : files.length}`,
  );
  // Headless matrix is generated, not hand-listed: client-smoke
  // panels shard across elastic hosted runners, so shard count is
  // a computed value (6 smoke shards + flow/geometry/shell-explorer).
  const smokeShards = 6;
  const headlessMatrix = [
    ...Array.from({ length: smokeShards }, (_, i) => ({
      part: 'smoke',
      smoke_shard: `${i}/${smokeShards}`,
      explorer_shard: '',
    })),
    { part: 'flow', smoke_shard: '', explorer_shard: '' },
    { part: 'geometry', smoke_shard: '', explorer_shard: '' },
    // Shell + explorer share one job (wave two, #1950): each part's
    // verify step is ~23s median but job setup (containers, deps,
    // browser, servers) is ~50s, so two jobs paid setup twice for
    // under a minute of work. verify.ts reads a comma list.
    ...(process.env.EXPLORER_FULL === '1'
      ? [{ part: 'shell', smoke_shard: '', explorer_shard: '' }]
      : [{ part: 'shell,explorer', smoke_shard: '', explorer_shard: '' }]),
    // Explorer (issue #1735): one frontier-empty cell gates today.
    // EXPLORER_FULL=1 expands to the full panel x profile x data
    // space, sharded by the computed count; matrix jobs are the
    // work-stealing queue. Smoke is replaced only once a full run
    // is proven, so full stays opt-in until then.
    ...(process.env.EXPLORER_FULL === '1'
      ? Array.from({ length: explorerShardCount() }, (_, i) => ({
          part: 'explorer',
          smoke_shard: '',
          explorer_shard: `${i}/${explorerShardCount()}`,
        }))
      : []),
  ];
  console.log(`portable_runner=${JSON.stringify(runner)}`);
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `portable_runner=${JSON.stringify(runner)}\ndocs_only=${docsOnly}\nheadless_matrix=${JSON.stringify(headlessMatrix)}\n`,
    );
}
