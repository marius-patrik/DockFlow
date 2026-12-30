/**
 * Notice kind for a queued background job: repeat requests coalesce
 * into the already-active job server-side (`deduped: true`, same job
 * id), so the surface says the job was already queued instead of
 * claiming a second one started.
 */
export function queuedJobNotice(result: { deduped: boolean }): 'queued' | 'already-queued' {
  return result.deduped ? 'already-queued' : 'queued';
}
