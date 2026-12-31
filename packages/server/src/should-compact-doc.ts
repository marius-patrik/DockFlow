import type { DocSnapshotPolicy } from './doc-snapshot';

/** Pure compaction decision, unit-tested without a database. */
export function shouldCompactDoc(input: {
  updatesSinceSnapshot: number;
  bytesSinceSnapshot: number;
  policy: DocSnapshotPolicy;
}): boolean {
  if (input.updatesSinceSnapshot <= 0) return false;
  return (
    input.updatesSinceSnapshot >= input.policy.updateThreshold ||
    input.bytesSinceSnapshot >= input.policy.byteThreshold
  );
}
