import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { appSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * Content-addressed blob catalogue (DB-8, database-contracts §10):
 * bytes live outside Postgres in a BlobStore (`packages/server/src/blob-store.ts`),
 * rows here are the catalogue. A blob is global by content — ownership
 * comes from the referencing `file_versions` / `media_derivatives`
 * rows, never from the blob row itself, so identical bytes uploaded by
 * two workspaces are one stored object. Refcount is derived by
 * counting references; GC deletes zero-reference blobs after a grace
 * period. `storage_key` is the store-relative key (`aa/bb/<sha256>`
 * for the local store; registered legacy bytes keep their current key
 * until re-homed).
 */
export const blobs = appSchema.table(
  'blobs',
  {
    sha256: text('sha256').primaryKey(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    contentType: text('content_type'),
    storageKey: text('storage_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('blobs_storage_key_unique').on(table.storageKey),
    check('blobs_sha256_hex', sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
    check('blobs_size_nonnegative', sql`${table.sizeBytes} >= 0`),
  ],
);

export type Blob = typeof blobs.$inferSelect;

/**
 * One version of a node's bytes (database.md §1, PLAN row 19):
 * `node_id` and `workspace_id` are real FKs (migration 0073), so a
 * file version cannot outlive its node or tenant. Quota charges
 * logical size per file version (contracts D9 default).
 * One version of a node's bytes, FK to `nodes.id` + `workspaces.id`
 * (row 13: versions reference the node identity with real integrity,
 * cascade on purge). Quota charges logical size per file version
 * (contracts D9 default).
 */
export const fileVersions = appSchema.table(
  'file_versions',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    versionNo: integer('version_no').notNull(),
    /** Named snapshot label; null for ordinary upload versions (§10). */
    name: text('name'),
    blobSha: text('blob_sha')
      .notNull()
      .references(() => blobs.sha256, { onDelete: 'restrict' }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('file_versions_node_version_unique').on(table.nodeId, table.versionNo),
    index('file_versions_blob_idx').on(table.blobSha),
    index('file_versions_workspace_idx').on(table.workspaceId, table.createdAt),
    index('file_versions_created_by_idx').on(table.createdBy),
    check('file_versions_version_positive', sql`${table.versionNo} >= 1`),
    check(
      'file_versions_name_nonempty',
      sql`${table.name} is null or length(btrim(${table.name})) > 0`,
    ),
  ],
);

export type FileVersion = typeof fileVersions.$inferSelect;

/**
 * Derived bytes for a node (thumbnail, transcode, waveform, …):
 * regenerable from the source blob via `kind` + `recipe_version`, so
 * a recipe bump supersedes by inserting the next version, never by
 * mutating bytes in place.
 */
export const mediaDerivatives = appSchema.table(
  'media_derivatives',
  {
    id: uuidv7PrimaryKey(),
    // Real FK since migration 0066 (database.md §1): purging a node
    // cascades its derivatives; orphan rows (regenerable bytes)
    // were deleted in the migration before the FK landed. The
    // workspace FK lands with the subtype migration (row 13).
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    blobSha: text('blob_sha')
      .notNull()
      .references(() => blobs.sha256, { onDelete: 'restrict' }),
    recipeVersion: integer('recipe_version').notNull().default(1),
    metadata: jsonb('metadata'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('media_derivatives_node_kind_recipe_unique').on(
      table.nodeId,
      table.kind,
      table.recipeVersion,
    ),
    index('media_derivatives_blob_idx').on(table.blobSha),
    index('media_derivatives_workspace_idx').on(table.workspaceId, table.createdAt),
    check('media_derivatives_kind_kebab', sql`${table.kind} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('media_derivatives_recipe_positive', sql`${table.recipeVersion} >= 1`),
    schemaVersionCheck('media_derivatives', table.schemaVersion),
    jsonbSizeCheck('media_derivatives', table.metadata, 'auxiliary'),
  ],
);

export type MediaDerivative = typeof mediaDerivatives.$inferSelect;
