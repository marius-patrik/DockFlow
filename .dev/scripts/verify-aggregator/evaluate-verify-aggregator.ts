/**
 * The CI `Verify` aggregator verdict (`.github/workflows/ci.yml`).
 *
 * Green Verify means every verify shard, every named required-check
 * job, and the app-container smoke job succeeded. The smoke suite
 * runs exactly once in CI, inside the app image (`smoke-container`
 * job); the build shard no longer repeats it on the runner, so this
 * aggregator requiring `smoke-container` is what keeps the smokes
 * gating. Docs-only and behind-base runs skip the heavy jobs by
 * design (see ci.yml header): there, `skipped` is the expected
 * result for heavy jobs and only the docs shard (unless behind)
 * must have succeeded. A missing job result fails closed.
 */

/** Heavy jobs: success required on a full run, skipped allowed on
 * docs-only / behind-base runs. Order matches ci.yml `needs`. */
export const VERIFY_AGGREGATOR_HEAVY_JOBS = [
  'static',
  'tests',
  'build',
  'smoke-container',
  'headless',
  'typecheck',
  'lint',
  'format',
  'dead-code',
] as const;

export interface VerifyAggregatorInput {
  /** GitHub `needs` context: job id -> { result }. */
  needs: Record<string, { result?: string } | undefined>;
  docsOnly: boolean;
  behind: boolean;
}

export interface VerifyAggregatorVerdict {
  ok: boolean;
  failures: string[];
}

export function evaluateVerifyAggregator(input: VerifyAggregatorInput): VerifyAggregatorVerdict {
  const failures: string[] = [];
  const resultOf = (job: string): string => input.needs[job]?.result ?? 'missing';
  const expect = (job: string, allowed: readonly string[]) => {
    const result = resultOf(job);
    if (!allowed.includes(result)) {
      failures.push(`${job}: ${result} (expected ${allowed.join(' or ')})`);
    }
  };

  expect('changes', ['success']);
  // Docs must succeed unless behind (then it skips with the heavy
  // jobs; the updated head re-runs it for real, and Up-to-date
  // blocks the behind head from landing meanwhile).
  expect('docs', input.behind ? ['success', 'skipped'] : ['success']);
  const heavyAllowed = input.docsOnly || input.behind ? ['success', 'skipped'] : ['success'];
  for (const job of VERIFY_AGGREGATOR_HEAVY_JOBS) expect(job, heavyAllowed);

  return { ok: failures.length === 0, failures };
}
