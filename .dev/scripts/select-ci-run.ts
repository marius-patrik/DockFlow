/**
 * Pick the CI run that decides a head from `gh run list` order
 * (newest first): any fully successful run proves the head green
 * (a later cancelled re-run does not unprove it); otherwise the
 * newest run decides, so a re-run after a cancellation is heard.
 */
export function selectCiRun<
  T extends { workflowName: string; status: string; conclusion: string | null },
>(runs: readonly T[]): T | undefined {
  const ci = runs.filter((r) => r.workflowName === 'CI');
  return ci.find((r) => r.status === 'completed' && r.conclusion === 'success') ?? ci[0];
}
