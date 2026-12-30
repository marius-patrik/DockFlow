import {
  type CiCheck,
  type CiVerdict,
  failedJobConclusions,
  inconclusiveConclusions,
  type QueueState,
  withoutCiPause,
} from './land-queue-state';

/**
 * Fold one CI check for the dev head into the pause state.
 * Exact semantics — the pause clears only two ways:
 *   green: a fully successful CI run on the current head;
 *   superseded: the red SHA is no longer the head and the new
 *     head stays inconclusive (cancelled/skipped/… run, or no
 *     run at all) for the whole grace window, so no verdict is
 *     forthcoming for the head that replaced the red one.
 * Everything else keeps or sets the pause and re-queries next
 * cycle: any job concluding in failure pauses immediately, even
 * mid-run; a pending run with no failed jobs keeps an existing
 * pause; an inconclusive run on the red head itself never
 * clears it (a fix landing supersedes the head instead); a
 * failed gh query is no evidence either way and does not start
 * or advance the inconclusive grace. Fix branches keep
 * claiming throughout (claimBatch).
 */
export function applyCiCheck(
  state: QueueState,
  sha: string,
  check: CiCheck,
  now = new Date().toISOString(),
  inconclusiveGraceMs = 10 * 60_000,
): { state: QueueState; verdict: CiVerdict; failedJobs: string[] } {
  if (check.kind === 'query-failed') return { state, verdict: 'query-failed', failedJobs: [] };
  const run = check.kind === 'run' ? check.run : null;
  const failedJobs = (run?.jobs ?? [])
    .filter((job) => job.conclusion !== null && failedJobConclusions.has(job.conclusion))
    .map((job) => job.name);
  if (run?.status === 'completed' && run.conclusion === 'success') {
    if (!state.ciRedSha && !state.ciInconclusiveSha) return { state, verdict: 'green', failedJobs };
    return { state: withoutCiPause(state, now), verdict: 'green', failedJobs };
  }
  const runFailed = run?.status === 'completed' && run.conclusion === 'failure';
  if (runFailed || failedJobs.length > 0) {
    if (state.ciRedSha === sha && !state.ciInconclusiveSha)
      return { state, verdict: 'red', failedJobs };
    const next: QueueState = { ...state, ciRedSha: sha, updatedAt: now };
    delete next.ciInconclusiveSha;
    delete next.ciInconclusiveSince;
    return { state: next, verdict: 'red', failedJobs };
  }
  const inconclusive =
    run === null ||
    (run.status === 'completed' &&
      run.conclusion !== null &&
      inconclusiveConclusions.has(run.conclusion));
  if (!inconclusive) {
    // Pending (queued/in progress/…): a verdict is coming.
    if (!state.ciInconclusiveSha) return { state, verdict: 'pending', failedJobs };
    const next: QueueState = { ...state, updatedAt: now };
    delete next.ciInconclusiveSha;
    delete next.ciInconclusiveSince;
    return { state: next, verdict: 'pending', failedJobs };
  }
  if (!state.ciRedSha) return { state, verdict: 'inconclusive', failedJobs };
  if (state.ciRedSha === sha) {
    // The red head itself is inconclusive now (cancelled re-run,
    // deleted run): the pause stands until green or a fix
    // supersedes the head; no grace runs against it.
    if (state.ciInconclusiveSha === sha) return { state, verdict: 'inconclusive', failedJobs };
    return {
      state: { ...state, ciInconclusiveSha: sha, ciInconclusiveSince: now, updatedAt: now },
      verdict: 'inconclusive',
      failedJobs,
    };
  }
  const since =
    state.ciInconclusiveSha === sha && state.ciInconclusiveSince ? state.ciInconclusiveSince : now;
  if (Date.parse(now) - Date.parse(since) >= inconclusiveGraceMs) {
    return { state: withoutCiPause(state, now), verdict: 'superseded', failedJobs };
  }
  if (state.ciInconclusiveSha === sha) return { state, verdict: 'inconclusive', failedJobs };
  return {
    state: { ...state, ciInconclusiveSha: sha, ciInconclusiveSince: since, updatedAt: now },
    verdict: 'inconclusive',
    failedJobs,
  };
}
