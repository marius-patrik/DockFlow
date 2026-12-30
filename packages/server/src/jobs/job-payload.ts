import type { ClaimedJob } from './job-types';

/**
 * Fail-closed payload readers for handlers. A malformed payload is
 * a producer bug: throwing retries and finally dead-letters the job
 * with the reason in `last_error`, where an operator sees it —
 * coercing a bad id to a default would run the job against the
 * wrong tenant or silently no-op a job that mattered.
 */
export function jobPayloadString(job: ClaimedJob, key: string): string {
  const value = job.payload[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`job ${job.id} (${job.kind}): payload.${key} must be a non-empty string`);
  }
  return value.trim();
}

export function jobPayloadOptionalInt(job: ClaimedJob, key: string): number | undefined {
  const value = job.payload[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`job ${job.id} (${job.kind}): payload.${key} must be an integer`);
  }
  return value;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Workspace/node ids are uuid columns; refuse anything else up front. */
export function jobPayloadUuid(job: ClaimedJob, key: string, fallback?: string | null): string {
  const raw = job.payload[key];
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : (fallback ?? null);
  if (!value || !UUID_RE.test(value)) {
    throw new Error(`job ${job.id} (${job.kind}): payload.${key} must be a uuid`);
  }
  return value;
}

/** The requesting account, whose authorization handlers re-check. */
export function jobRequestingUserId(job: ClaimedJob): string {
  if (!job.userId) {
    throw new Error(`job ${job.id} (${job.kind}): no requesting user on the job row`);
  }
  return job.userId;
}
