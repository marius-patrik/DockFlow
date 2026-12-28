import { rolloutBucket } from './rollout-bucket';

/** Eligible when the install bucket falls inside the rollout percentage. */
export function rolloutVerdict(
  seed: string,
  version: string,
  rolloutPercent: number | null,
): 'eligible' | 'deferred' {
  if (rolloutPercent === null || rolloutPercent >= 100) return 'eligible';
  return rolloutBucket(seed, version) < rolloutPercent ? 'eligible' : 'deferred';
}
