import {
  type CiRunObservation,
  type CiVerdict,
  failedJobConclusions,
  type QueueState,
} from './land-queue-state';

/**
 * Fold a CI observation for the dev head into the pause state.
 * Dev is red the moment any job concludes in failure — the run
 * need not have completed, so non-fix landing pauses while the
 * remaining jobs still run instead of landing onto a known-red
 * head. The pause lifts only on a fully successful CI run for
 * the dev head: a pending run (queued, in progress, or finished
 * without success) leaves an existing pause exactly as it is,
 * and fix branches keep claiming throughout (claimBatch).
 */
export function applyCiObservation(
  state: QueueState,
  sha: string,
  run: CiRunObservation,
  now = new Date().toISOString(),
): { state: QueueState; verdict: CiVerdict; failedJobs: string[] } {
  const failedJobs = run.jobs
    .filter((job) => job.conclusion !== null && failedJobConclusions.has(job.conclusion))
    .map((job) => job.name);
  if (run.status === 'completed' && run.conclusion === 'success') {
    if (!state.ciRedSha) return { state, verdict: 'green', failedJobs };
    const next: QueueState = { ...state, updatedAt: now };
    delete next.ciRedSha;
    return { state: next, verdict: 'green', failedJobs };
  }
  const runFailed = run.status === 'completed' && run.conclusion === 'failure';
  if (runFailed || failedJobs.length > 0) {
    if (state.ciRedSha === sha) return { state, verdict: 'red', failedJobs };
    return { state: { ...state, ciRedSha: sha, updatedAt: now }, verdict: 'red', failedJobs };
  }
  return { state, verdict: 'pending', failedJobs };
}
