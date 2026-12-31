/**
 * The CI `Verify` aggregator verdict (`.github/workflows/ci.yml`).
 *
 * Green Verify means every verify shard, every named required-check
 * job, and the app-container smoke job succeeded. The smoke suite
 * runs exactly once in CI, inside the app image (`smoke-container`
 * job); the build shard no longer repeats it on the runner, so this
 * aggregator requiring `smoke-container` is what keeps the smokes
 * gating. Skipped is failure: every job runs on every non-draft
 * run, so a skipped result proves nothing. A missing job result
 * fails closed.
 */

/** Heavy jobs: success required, always. Order matches ci.yml `needs`. */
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
  expect('docs', ['success']);
  for (const job of VERIFY_AGGREGATOR_HEAVY_JOBS) expect(job, ['success']);

  return { ok: failures.length === 0, failures };
}
