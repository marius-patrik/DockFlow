/**
 * Dynamic CI runner allocation (2026-12-30): no job is fixed to a
 * runner pool. Every self-hosted runner (desktop Windows, agent
 * VMs, anything added later) carries the one shared `dockflow-ci`
 * label, so the pool size is whatever is enrolled and online at
 * run time — add a runner and it takes jobs, remove one and the
 * allocation shrinks, no workflow edit either way.
 *
 * GitHub `runs-on` labels are AND, never OR: a job cannot say
 * "any self-hosted runner OR ubuntu", so pinning more jobs to the
 * pool than there are online runners queues the excess while
 * hosted runners sit idle. The Changes job therefore probes the
 * online pool size and allocates dynamically: the longest
 * portable jobs (warm self-hosted caches) take the online pool
 * slots, every remaining portable job goes to elastic hosted
 * ubuntu, and all jobs start immediately. Pool offline, variable
 * off, or fork head => everything hosted, so an offline pool can
 * never queue CI.
 *
 * Portable = runs identically on Windows and Linux (Bun-only
 * steps). Jobs needing Linux binaries, Docker, or Postgres
 * service containers (tests, smoke-container, headless) stay on
 * elastic hosted runners, whose count already scales with the
 * number of jobs.
 */

export const POOL_RUNNER = ['self-hosted', 'dockflow-ci'];
export const HOSTED_RUNNER = ['ubuntu-24.04'];

/** Portable jobs, longest first: pool slots fill in this order. */
export const PORTABLE_JOBS = [
  'typecheck',
  'build',
  'static',
  'dead_code',
  'lint',
  'format',
  'docs',
] as const;

export type PortableJob = (typeof PORTABLE_JOBS)[number];

export function allocateRunners(input: {
  /** DOCKFLOW_CI_POOL repo variable. */
  variable: string | undefined;
  eventName: string | undefined;
  headRepo: string | undefined;
  repository: string | undefined;
  /** Self-hosted runners with the dockflow-ci label reporting online. */
  poolOnline: number;
  /** Docs-only run: only the docs job runs, so it takes a pool slot. */
  docsOnly: boolean;
}): Record<PortableJob, string[]> {
  const poolUsable =
    input.variable === 'true' &&
    input.poolOnline > 0 &&
    !(input.eventName === 'pull_request' && input.headRepo !== input.repository);
  const slots = poolUsable ? input.poolOnline : 0;
  const order: readonly PortableJob[] = input.docsOnly ? ['docs'] : PORTABLE_JOBS;
  const allocation = {} as Record<PortableJob, string[]>;
  for (const job of PORTABLE_JOBS) allocation[job] = HOSTED_RUNNER;
  order.slice(0, slots).forEach((job) => {
    allocation[job] = POOL_RUNNER;
  });
  return allocation;
}
