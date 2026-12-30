import { createHash } from 'node:crypto';
import { desc, eq, sql } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { blobs } from './db/blob-schema';
import { docUpdates, docVersions } from './db/doc-log-schema';

/**
 * Append-only document history writer (database.md §4, PLAN row 25).
 * Called inside the document save transaction: an unchanged state
 * appends nothing (content-hash dedupe against the latest update),
 * a changed state appends one `doc_updates` row, and a throttled
 * snapshot (first save, or the previous version is at least
 * `DOC_VERSION_THROTTLE_MS` old) records a `doc_versions` row over
 * the content-addressed blob catalogue — restore is a new version,
 * never a rewrite. Named snapshots pass `name` and always record.
 */

export const DOC_VERSION_THROTTLE_MS = 10 * 60 * 1000;

export { shouldCoalesceDocUpdate } from './should-coalesce-doc-update';

export interface AppendDocUpdateInput {
  nodeId: string;
  workspaceId: string;
  actorId: string;
  /** Serialized document state; stored as the update payload + snapshot bytes. */
  payload: string;
  name?: string | null | undefined;
  now?: Date;
  /** Account coalesce window (`database.docUpdateCoalesceMs`); 0 = append every save. */
  coalesceMs?: number;
}

export interface AppendDocUpdateResult {
  appended: boolean;
  /** True when the save folded into the latest append (§19 coalescing). */
  coalesced?: boolean;
  versionNo: number | null;
  contentHash: string;
}
