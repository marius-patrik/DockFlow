import type { TranscodeJob } from './video-performance';

/** Cancel semantics: queued jobs drop out; running jobs are flagged
 * for cooperative cancel (encoder killed at next segment boundary). */
export function cancelJob(
  jobs: TranscodeJob[],
  jobId: string,
): { jobs: TranscodeJob[]; action: 'removed-queued' | 'flagged-running' | 'not-found' } {
  const job = jobs.find((entry) => entry.id === jobId);
  if (!job || job.state === 'done' || job.state === 'cancelled') {
    return { jobs, action: 'not-found' };
  }
  return {
    jobs: jobs.map((entry) =>
      entry.id === jobId ? { ...entry, state: 'cancelled' as const } : entry,
    ),
    action: job.state === 'running' ? 'flagged-running' : 'removed-queued',
  };
}
