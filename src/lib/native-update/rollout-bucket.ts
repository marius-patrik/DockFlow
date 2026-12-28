/**
 * Deterministic staged-rollout cohort (TODO row 69): an install's
 * bucket for a version is stable across launches (same seed + same
 * version = same bucket), spreads installs evenly 0–99, and reshuffles
 * per version so the same installs are not always last. Eligible when
 * the bucket falls inside the rollout percentage; a null/100 percent
 * is a full rollout for everyone.
 */
export function rolloutBucket(seed: string, version: string): number {
  let hash = 0x811c9dc5;
  const input = `${seed}@${version}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 100;
}
