export interface DocSnapshotPolicy {
  /** Compact once this many updates sit past the latest snapshot. */
  updateThreshold: number;
  /** Compact once this many payload bytes sit past the snapshot. */
  byteThreshold: number;
  /** Delete covered updates after snapshotting (opt-in). */
  pruneUpdates: boolean;
  /** Coalesce unnamed doc-update appends inside this window (§19); 0 = every save. */
  docUpdateCoalesceMs: number;
}

export const DOC_SNAPSHOT_DEFAULT_POLICY: DocSnapshotPolicy = {
  updateThreshold: 100,
  byteThreshold: 1_048_576,
  pruneUpdates: false,
  docUpdateCoalesceMs: 0,
};

export interface DocCompactionResult {
  compacted: boolean;
  snapshotId: string | null;
  uptoSeq: number | null;
  compactedUpdates: number;
  prunedUpdates: number;
  updatesSinceSnapshot: number;
  bytesSinceSnapshot: number;
}

export interface TailStats {
  updates: number;
  bytes: number;
  latestSeq: number | null;
}
