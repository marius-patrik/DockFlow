import type { ChecksSummary } from '@dockflow/lib/github-remote';

/** Summarise check runs (status/conclusion pairs) for the branch card. */
export function summariseChecks(
  checks: Array<{ name: string; status: string; conclusion: string | null }>,
): ChecksSummary {
  const summary: ChecksSummary = { passing: 0, failing: 0, pending: 0, failingNames: [] };
  for (const check of checks) {
    if (check.status !== 'completed') summary.pending += 1;
    else if (['success', 'neutral', 'skipped'].includes(check.conclusion ?? ''))
      summary.passing += 1;
    else {
      summary.failing += 1;
      summary.failingNames.push(check.name);
    }
  }
  return summary;
}
