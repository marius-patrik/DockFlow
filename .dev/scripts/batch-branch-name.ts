import { createHash } from 'node:crypto';

/**
 * Deterministic batch branch name from its constituent set: a
 * retry/re-run of the same batch reuses the same branch and PR
 * instead of minting a fresh timestamped branch every attempt.
 */
export function batchBranchName(tips: string[], index: number): string {
  const hash = createHash('sha256')
    .update([...tips].sort().join('\n'))
    .digest('hex')
    .slice(0, 10);
  return `agent/land-batch-${hash}-${index + 1}`;
}
