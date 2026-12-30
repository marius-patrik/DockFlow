import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  customType,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { blobs } from './blob-schema';
import { appSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * Append-only document history (database.md §4 event sourcing vs CRUD,
 * PLAN row 25): history is the product for documents, so saves append
 * to `doc_updates` instead of only overwriting current state, and
 * throttled/named snapshots land in `doc_versions` pointing at
 * content-addressed blobs. Rows are insert-only — the append-only
 * trigger (`packages/server/src/db/append-only-sql.ts`) refuses UPDATE
 * (except actor nulling on account erasure) and DELETE. Compaction
 * (database.md §22) folds the update log into `doc_snapshots`: a
 * snapshot carries the full state bytes at `upto_seq` plus the
 * plaintext projection, so a reader loads snapshot + tail updates
 * (`seq > upto_seq`) instead of replaying the whole log.
 * Writers: `packages/server/src/doc-log.ts` (updates/versions),
 * `packages/server/src/doc-snapshot.ts` (snapshots/compaction).
 */

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const docUpdates = appSchema.table(
  'doc_updates',
  {
    id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Per-node append order; identity-assigned, unique per node. */
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    /** The appended update payload (document state JSON today; CRDT op bytes later). */
    update: bytea('update').notNull(),
    /** SHA-256 of `update`; writers skip appending an unchanged state. */
    contentHash: text('content_hash').notNull(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('doc_updates_node_seq_idx').on(table.nodeId, table.seq),
    index('doc_updates_workspace_idx').on(table.workspaceId, table.createdAt),
    index('doc_updates_actor_idx').on(table.actorId),
    index('doc_updates_created_brin_idx').using('brin', table.createdAt),
    check('doc_updates_content_hash', sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`),
    check('doc_updates_size_cap', sql`pg_column_size(${table.update}) <= 8388608`),
  ],
);

export type DocUpdate = typeof docUpdates.$inferSelect;

export const docVersions = appSchema.table(
  'doc_versions',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    /** Named snapshot label; null for throttled autosave snapshots. */
    name: text('name'),
    /** Snapshot bytes in the blob catalogue; restore = new version. */
    blobSha: text('blob_sha')
      .notNull()
      .references(() => blobs.sha256, { onDelete: 'restrict' }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('doc_versions_node_version_idx').on(table.nodeId, table.versionNo),
    index('doc_versions_workspace_idx').on(table.workspaceId, table.createdAt),
    index('doc_versions_blob_idx').on(table.blobSha),
    index('doc_versions_created_by_idx').on(table.createdBy),
    check('doc_versions_version_positive', sql`${table.versionNo} >= 1`),
    check(
      'doc_versions_name_nonempty',
      sql`${table.name} is null or length(btrim(${table.name})) > 0`,
    ),
  ],
);

export type DocVersion = typeof docVersions.$inferSelect;

/**
 * Compaction checkpoint (database.md §22): `state` is the full
 * document state payload of the latest covered update, `upto_seq`
 * the highest `doc_updates.seq` folded in, `plaintext` the text
 * projection extracted at snapshot time (search/preview without
 * parsing state). Insert-only like the log it compacts; covered
 * updates are pruned only when the account opts in
 * (`database.docSnapshotPruneUpdates`), under the audited purge GUC.
 */
export const docSnapshots = appSchema.table(
  'doc_snapshots',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Highest doc_updates.seq folded into this snapshot. */
    uptoSeq: bigint('upto_seq', { mode: 'number' }).notNull(),
    /** Full state bytes at upto_seq (same payload shape as doc_updates.update). */
    state: bytea('state').notNull(),
    /** SHA-256 of `state`, matching the covered update's content_hash. */
    contentHash: text('content_hash').notNull(),
    /** Plaintext projection of the state at snapshot time. */
    plaintext: text('plaintext').notNull().default(''),
    /** Covered updates folded into this snapshot since the previous one. */
    compactedUpdates: integer('compacted_updates').notNull().default(0),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('doc_snapshots_node_upto_idx').on(table.nodeId, table.uptoSeq),
    index('doc_snapshots_workspace_idx').on(table.workspaceId, table.createdAt),
    index('doc_snapshots_created_by_idx').on(table.createdBy),
    check('doc_snapshots_content_hash', sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`),
    check('doc_snapshots_upto_positive', sql`${table.uptoSeq} >= 1`),
    check('doc_snapshots_compacted_nonnegative', sql`${table.compactedUpdates} >= 0`),
    check('doc_snapshots_size_cap', sql`pg_column_size(${table.state}) <= 8388608`),
  ],
);

export type DocSnapshot = typeof docSnapshots.$inferSelect;
