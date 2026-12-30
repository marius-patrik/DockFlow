import { applyCiCheck } from './apply-ci-check';
import type { CiRunObservation, CiVerdict, QueueState } from './land-queue-state';

/** Fold a CI run observation (applyCiCheck with a run in hand). */
export function applyCiObservation(
  state: QueueState,
  sha: string,
  run: CiRunObservation,
  now = new Date().toISOString(),
): { state: QueueState; verdict: CiVerdict; failedJobs: string[] } {
  return applyCiCheck(state, sha, { kind: 'run', run }, now);
}
