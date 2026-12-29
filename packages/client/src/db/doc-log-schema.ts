import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { blobs } from './blob-schema';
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
 * (except actor nulling on account erasure) and DELETE. Compaction of
 * the update log into snapshots is the collaboration slice; the log
 * shape already carries the per-node `seq` it will compact by.
 * Writers: `packages/server/src/doc-log.ts`.
 */

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const docUpdates = pgTable(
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
    check('doc_updates_content_hash', sql`${table.contentHash} ~ '^[0-9a-f]{64}$'`),
    check('doc_updates_size_cap', sql`pg_column_size(${table.update}) <= 8388608`),
  ],
);

export type DocUpdate = typeof docUpdates.$inferSelect;

export const docVersions = pgTable(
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
