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
 * count is however many are enrolled. DOCKFLOW_CI_POOL=false or
 * fork head routes portable jobs to hosted ubuntu.
 *
 * Env in: EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT,
 * CI_POOL_VAR, HEAD_REPO. Out: portable_runner (JSON label array
 * shared by every portable job) and headless_matrix appended to
 * $GITHUB_OUTPUT.
 */
import { appendFileSync } from 'node:fs';
import { poolRunner } from './ci-runner-allocator';

if (import.meta.main) {
  const { EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT, CI_POOL_VAR, HEAD_REPO } = process.env;
  const runner = poolRunner({
    variable: CI_POOL_VAR,
    eventName: EVENT_NAME,
    headRepo: HEAD_REPO || GITHUB_REPOSITORY,
    repository: GITHUB_REPOSITORY,
  });
  // Headless matrix is generated, not hand-listed: client-smoke
  // panels shard across elastic hosted runners, so shard count is
  // a computed value (6 smoke shards + flow/geometry/shell).
  const smokeShards = 6;
  const headlessMatrix = [
    ...Array.from({ length: smokeShards }, (_, i) => ({
      part: 'smoke',
      smoke_shard: `${i}/${smokeShards}`,
    })),
    { part: 'flow', smoke_shard: '' },
    { part: 'geometry', smoke_shard: '' },
    { part: 'shell', smoke_shard: '' },
  ];
  console.log(`portable_runner=${JSON.stringify(runner)}`);
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `portable_runner=${JSON.stringify(runner)}\nheadless_matrix=${JSON.stringify(headlessMatrix)}\n`,
    );
}
