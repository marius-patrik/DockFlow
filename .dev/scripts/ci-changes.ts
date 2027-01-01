/**
 * CI Changes job outputs (`.github/workflows/ci.yml`): dynamic
 * runner allocation and the generated headless matrix. Every
 * non-draft run executes the full job set — no docs-only or
 * behind-base classification, no skipped required checks.
 *
 * Dynamic runner allocation (ci-runner-allocator.ts): no job is
 * fixed to a runner or fixed-size pool. Every self-hosted runner
 * shares the dockflow-ci label and every portable job asks for
 * it: whichever runner is free takes the next job, total runner
 * count is however many are enrolled. DOCKFLOW_CI_POOL=false, an
 * unset variable, or a fork head routes portable jobs to hosted
 * ubuntu; any other variable value fails this job (see allocator).
 * The chosen route and its reason are logged on every run.
 *
 * Hosted overflow (2027-01-01): runs-on labels are AND, so
 * portable jobs were pinned all-or-nothing to the pool; hosted
 * ran only its fixed slice while the queue grew and the single
 * desktop disk saturated. This job counts queued dockflow-ci
 * jobs across live CI runs (actions:read token, early-exit past
 * the canonical threshold in .dev/ci-runners/config.json
 * pool.overflowQueuedJobs) and the allocator routes this run's
 * portable jobs hosted past it. Probe failure fails open to the
 * pool: a guess must never strand or drain jobs.
 *
 * Env in: EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT,
 * CI_POOL_VAR, HEAD_REPO, GITHUB_TOKEN, GITHUB_RUN_ID. Out:
 * portable_runner (JSON label array shared by every portable
 * job) and headless_matrix appended to $GITHUB_OUTPUT.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { explorerShardCount } from '../explorer/space';
import { poolRoute } from './ci-runner-allocator';

interface RunList {
  workflow_runs?: Array<{ id: number }>;
}
interface JobList {
  jobs?: Array<{ status: string; labels?: string[] }>;
}

/**
 * Queued dockflow-ci jobs across live CI runs, or undefined when
 * the probe cannot answer. Early-exits once past `threshold`
 * (exact count beyond it changes nothing) and scans at most 20
 * live runs, so the probe itself stays cheap under overload.
 */
export async function queuedPortableJobs(input: {
  repository: string;
  token: string;
  threshold: number;
  currentRunId?: string | undefined;
  fetchFn?: typeof fetch;
}): Promise<number | undefined> {
  const fetchFn = input.fetchFn ?? fetch;
  const headers = {
    authorization: `Bearer ${input.token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
  };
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
        (job) => job.status === 'queued' && (job.labels ?? []).includes('dockflow-ci'),
      ).length;
      if (queued > input.threshold) return queued;
    }
    return queued;
  } catch (error) {
    console.log(`overflow probe failed, failing open to pool: ${String(error)}`);
    return undefined;
  }
}

/** Canonical overflow threshold; one definition, in config.json. */
export function overflowThreshold(): number {
  const config = JSON.parse(
    readFileSync(path.join(import.meta.dir, '../ci-runners/config.json'), 'utf8'),
  ) as { pool?: { overflowQueuedJobs?: number } };
  const value = config.pool?.overflowQueuedJobs;
  if (typeof value !== 'number')
    throw new Error('.dev/ci-runners/config.json pool.overflowQueuedJobs must be a number');
  return value;
}

if (import.meta.main) {
  const {
    EVENT_NAME,
    GITHUB_REPOSITORY,
    GITHUB_OUTPUT,
    CI_POOL_VAR,
    HEAD_REPO,
    GITHUB_TOKEN,
    GITHUB_RUN_ID,
  } = process.env;
  const threshold = overflowThreshold();
  const queued =
    CI_POOL_VAR === 'true' && GITHUB_TOKEN && GITHUB_REPOSITORY
      ? await queuedPortableJobs({
          repository: GITHUB_REPOSITORY,
          token: GITHUB_TOKEN,
          threshold,
          currentRunId: GITHUB_RUN_ID,
        })
      : undefined;
  // Throws on a DOCKFLOW_CI_POOL value that is neither exactly
  // "true"/"false" nor unset: the Changes job fails loudly instead
  // of silently draining (or pooling) on a typo.
  const { runner, route, reason } = poolRoute({
    variable: CI_POOL_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
    queuedPortableJobs: queued,
    overflowThreshold: threshold,
  });
  if (!CI_POOL_VAR) console.log(`::warning::${reason}`);
  console.log(
    `portable_runner route=${route} queued_portable_jobs=${queued ?? 'unknown'} ` +
      `overflow_threshold=${threshold} reason=${reason}`,
  );
  // Headless matrix is generated, not hand-listed: client-smoke
  // panels shard across elastic hosted runners, so shard count is
  // a computed value (6 smoke shards + flow/geometry/shell).
  const smokeShards = 6;
  const headlessMatrix = [
    ...Array.from({ length: smokeShards }, (_, i) => ({
      part: 'smoke',
      smoke_shard: `${i}/${smokeShards}`,
      explorer_shard: '',
    })),
    { part: 'flow', smoke_shard: '', explorer_shard: '' },
    { part: 'geometry', smoke_shard: '', explorer_shard: '' },
    { part: 'shell', smoke_shard: '', explorer_shard: '' },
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
      : [{ part: 'explorer', smoke_shard: '', explorer_shard: '' }]),
  ];
  console.log(`portable_runner=${JSON.stringify(runner)}`);
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `portable_runner=${JSON.stringify(runner)}\nheadless_matrix=${JSON.stringify(headlessMatrix)}\n`,
    );
}
