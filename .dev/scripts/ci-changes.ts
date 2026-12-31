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
 * Env in: EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT,
 * CI_POOL_VAR, HEAD_REPO. Out: portable_runner (JSON label array
 * shared by every portable job) and headless_matrix appended to
 * $GITHUB_OUTPUT.
 */
import { appendFileSync } from 'node:fs';
import { explorerShardCount } from '../explorer/space';
import { poolRoute } from './ci-runner-allocator';

if (import.meta.main) {
  const { EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT, CI_POOL_VAR, HEAD_REPO } = process.env;
  // Throws on a DOCKFLOW_CI_POOL value that is neither exactly
  // "true"/"false" nor unset: the Changes job fails loudly instead
  // of silently draining (or pooling) on a typo.
  const { runner, route, reason } = poolRoute({
    variable: CI_POOL_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
  });
  if (!CI_POOL_VAR) console.log(`::warning::${reason}`);
  console.log(`portable_runner route=${route} reason=${reason}`);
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
