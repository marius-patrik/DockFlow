/**
 * Hosted-first CI runner allocation (Patrik, 2027-01-01, Option 1
 * wave one): GitHub-hosted runners are first priority and take
 * every portable job they can; the self-hosted pool is overflow
 * only. This inverts the previous pool-first routing (portable
 * jobs pinned to `self-hosted,dockflow-ci`, hosted taking only
 * overflow past a queued-pool threshold), which left hosted
 * running its fixed slice while the single desktop disk saturated
 * under the queued pool (queue 33, CPU 19%, measured 2027-01-01).
 *
 * Portable = runs identically on Windows and Linux (Bun-only
 * steps); which jobs those are is defined once by the workflow
 * jobs consuming `portable_runner`, not restated here. Jobs
 * needing Linux binaries, Docker, or Postgres service containers
 * are hosted-only by design (the pool is mixed-OS and runs-on
 * labels are AND, so no label set can promise them a Linux host)
 * and never overflow to the pool.
 *
 * Overflow mechanism: runs-on labels are AND, so there is no
 * hosted-or-pool route for one job; the Changes job therefore
 * counts queued hosted (`ubuntu-24.04`) jobs across live CI runs
 * and, only past HOSTED_OVERFLOW_QUEUED_JOBS, routes
 * this run's portable jobs to the self-hosted pool, which the
 * autoscalers then feed by spawning ephemeral runners for the
 * queued `dockflow-ci` jobs. At or under the threshold — the
 * normal case — portable jobs run hosted and the pool idles.
 * Probe failure (queued count unknown) fails to hosted, never to
 * the pool: hosted-first is the default, a guess must not strand
 * jobs on self-hosted hosts that may be off (desktop is not
 * always on).
 *
 * DOCKFLOW_CI_POOL is exact, never guessed: `true` enrolls the
 * self-hosted pool as overflow, `false` or unset means hosted
 * only (no overflow available). Any other value is a
 * configuration error and throws, failing the Changes job:
 * silently treating e.g. `True` or `yes` as either state is how
 * a typo changes routing with no signal. A fork head always
 * routes hosted (untrusted code never runs self-hosted), even
 * past the overflow threshold. There is deliberately no
 * online-probe: the workflow token cannot list self-hosted
 * runners (measured 2026-12-30, probe always reported 0 with 5
 * online), so allocation must not depend on it.
 */

export const POOL_RUNNER = ['self-hosted', 'dockflow-ci'];
export const HOSTED_RUNNER = ['ubuntu-24.04'];

/**
 * Queued hosted jobs past which the self-hosted pool engages as
 * overflow. Scale is hosted-queue depth, not pool depth: one CI
 * run queues ~12 hosted jobs and hosted concurrency is ~20, so
 * the old pool-overflow threshold (24 queued pool jobs) would
 * route to self-hosted routinely with just two runs live —
 * pool-first in disguise. 96 is roughly five runs of hosted jobs
 * queued beyond concurrency: hosted is genuinely saturated and
 * the pool absorbing portable jobs relieves it. Below it, hosted
 * takes everything, as approved.
 */
export const HOSTED_OVERFLOW_QUEUED_JOBS = 96;

export interface PortableRoute {
  runner: string[];
  route: 'pool' | 'hosted';
  /** Why this route was chosen; the Changes job logs it verbatim. */
  reason: string;
}

export function portableRoute(input: {
  /** DOCKFLOW_CI_POOL repo variable: pool enrolled as overflow. */
  variable: string | undefined;
  eventName: string | undefined;
  headRepo: string | undefined;
  repository: string | undefined;
  /**
   * Queued hosted jobs across live runs, probed by the Changes
   * job (actions:read). Undefined = probe failed or not run:
   * fail to hosted-first, never overflow on a guess.
   */
  queuedHostedJobs?: number | undefined;
  /** Overflow threshold; canonical value HOSTED_OVERFLOW_QUEUED_JOBS. */
  overflowThreshold?: number | undefined;
}): PortableRoute {
  const { variable } = input;
  if (variable !== undefined && variable !== '' && variable !== 'true' && variable !== 'false')
    throw new Error(
      `DOCKFLOW_CI_POOL must be exactly "true" or "false" (or unset); got ${JSON.stringify(variable)}`,
    );
  if (input.eventName === 'pull_request' && input.headRepo !== input.repository)
    return {
      runner: HOSTED_RUNNER,
      route: 'hosted',
      reason:
        `fork head (${input.headRepo ?? 'unknown'} != ${input.repository ?? 'unknown'}); ` +
        'portable jobs route to hosted runners (untrusted code never runs self-hosted).',
    };
  if (
    variable === 'true' &&
    input.queuedHostedJobs !== undefined &&
    input.overflowThreshold !== undefined &&
    input.queuedHostedJobs > input.overflowThreshold
  )
    return {
      runner: POOL_RUNNER,
      route: 'pool',
      reason:
        `queued hosted jobs ${input.queuedHostedJobs} > overflow threshold ` +
        `${input.overflowThreshold}; hosted is saturated, portable jobs overflow ` +
        'to the self-hosted pool (hosted-first, pool is overflow only).',
    };
  return {
    runner: HOSTED_RUNNER,
    route: 'hosted',
    reason:
      variable === 'true'
        ? 'hosted-first: portable jobs route to GitHub-hosted runners; ' +
          'the self-hosted pool is overflow only past hosted saturation.'
        : 'hosted-first: portable jobs route to GitHub-hosted runners; ' +
          'DOCKFLOW_CI_POOL is not "true", so no self-hosted overflow is enrolled.',
  };
}
