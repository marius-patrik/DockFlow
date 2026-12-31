import { DOC_SNAPSHOT_DEFAULT_POLICY, type DocSnapshotPolicy } from './doc-snapshot';

function boundedInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Resolve the policy from stored settings values; junk falls back. */
export function resolveDocSnapshotPolicy(
  data: Record<string, unknown> | undefined,
): DocSnapshotPolicy {
  return {
    updateThreshold: boundedInt(
      data?.['database.docSnapshotUpdateThreshold'],
      DOC_SNAPSHOT_DEFAULT_POLICY.updateThreshold,
      1,
      100_000,
    ),
    byteThreshold: boundedInt(
      data?.['database.docSnapshotByteThreshold'],
      DOC_SNAPSHOT_DEFAULT_POLICY.byteThreshold,
      1024,
      67_108_864,
    ),
    pruneUpdates: data?.['database.docSnapshotPruneUpdates'] === true,
    docUpdateCoalesceMs: boundedInt(
      data?.['database.docUpdateCoalesceMs'],
      DOC_SNAPSHOT_DEFAULT_POLICY.docUpdateCoalesceMs,
      0,
      3_600_000,
    ),
  };
}
