import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { docSnapshots, docUpdates } from './db/doc-log-schema';

/**
 * CRDT/update-log compaction (database.md §22, PLAN row 19): folds
 * `doc_updates` into `doc_snapshots(node_id, state, upto_seq)` with a
 * plaintext projection, so readers load snapshot + tail instead of
 * replaying the whole log. The update payload today is the full
 * document state JSON (the collaboration room transforms ops in
 * memory; saves append state), so the snapshot state is the latest
 * covered update's bytes verbatim — when CRDT op bytes replace the
 * payload, this is the one place that merges them.
 *
 * Thresholds are account settings, never a hardcoded gate:
 * `database.docSnapshotUpdateThreshold` /
 * `database.docSnapshotByteThreshold` decide when a save compacts,
 * `database.docSnapshotPruneUpdates` opts into deleting covered
 * updates (default off: history is the product, §4). Pruning runs
 * under the transaction-local audited-purge GUC the append-only
 * guard honours, inside the same transaction as the snapshot, and
 * only ever removes rows the new snapshot covers.
 */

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
