import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { appSchema } from './namespaces';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * Unified node identity (DB slice 6, issue #298, TODO row 119;
 * `.agents/requirements/database-design.md` D3).
 *
 * New document-like types register a row here first, so sharing,
 * trash, search and provenance attach to `nodes.id` with real foreign
 * keys instead of polymorphic (kind, id) pairs with no integrity.
 * Existing types backfill opportunistically when touched; nothing is
 * migrated by this slice alone.
 *
 * `owner_id` is the tenant key through the workspace_id backfill
 * expand phase (row 27); composite parent FK arrives with contract.
 * `parent_id` is a real self-FK: deleting a folder cascades its
 * subtree identity rows. `deleted_at` is the trash bin (soft delete
 * only here; hard delete stays an explicit purge). `version` is the
 * optimistic-concurrency counter, starting at 1.
 */
export const nodes = appSchema.table(
  'nodes',
  {
    id: uuidv7PrimaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    parentId: uuid('parent_id').references((): AnyPgColumn => nodes.id, {
      onDelete: 'cascade',
    }),
    /** Registered kind, e.g. 'folder' | 'document' | 'sheet' (text+CHECK, never enum). */
    kind: text('kind').notNull(),
    name: text('name').notNull().default(''),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('nodes_workspace_idx').on(table.workspaceId, table.ownerId),
    // Composite parent key (database.md §19 shard-readiness): child
    // rows composite-FK on (workspace_id, node_id) at the flip;
    // created CONCURRENTLY by migration 0070.
    uniqueIndex('nodes_workspace_id_id_idx').on(table.workspaceId, table.id),
    index('nodes_parent_idx').on(table.parentId),
    index('nodes_owner_parent_idx').on(table.ownerId, table.parentId),
    index('nodes_owner_kind_idx').on(table.ownerId, table.kind),
    // Live folder listing: equality (owner, parent) then recency sort,
    // trashed rows excluded from the index entirely (§6 partial).
    index('nodes_live_parent_updated_idx')
      .on(table.ownerId, table.parentId, table.updatedAt)
      .where(sql`${table.deletedAt} is null`),
    // Unique live sibling names (§1): case-insensitive, trashed rows
    // excluded so a trashed name can be reused. Root siblings have a
    // null parent, so the parent key coalesces to the nil uuid —
    // plain (owner, parent, lower(name)) would treat every root row
    // as distinct. Writers allocate a free name under a per-owner
    // advisory lock (`packages/server/src/node-sibling-name.ts`);
    // migration 0051 dedupes existing rows before creating it.
    uniqueIndex('nodes_live_parent_lower_name_idx')
      .on(
        table.ownerId,
        sql`coalesce(${table.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
        sql`lower(${table.name})`,
      )
      .where(sql`${table.deletedAt} is null`),
    // Trash bin listing: one owner's trashed rows, newest first (§11).
    // Live queries filter `deleted_at is null` explicitly through the
    // live partial indexes above — no `live_nodes` view (§11 decision:
    // the explicit predicate keeps owner/workspace scoping visible at
    // every call site instead of hiding it behind a view).
    index('nodes_trashed_owner_deleted_idx')
      .on(table.ownerId, table.deletedAt)
      .where(sql`${table.deletedAt} is not null`),
    // Retention purge scan: oldest trashed first across owners (§11).
    index('nodes_trash_purge_idx')
      .on(table.deletedAt, table.id)
      .where(sql`${table.deletedAt} is not null`),
    check('nodes_kind_nonempty', sql`length(trim(${table.kind})) > 0`),
    check('nodes_version_positive', sql`${table.version} >= 1`),
    check(
      'nodes_not_own_parent',
      sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`,
    ),
  ],
);

export type Node = typeof nodes.$inferSelect;
export type NewNode = typeof nodes.$inferInsert;

/** Fail-closed input validation for registering a node identity row. */
export function validateNodeInput(input: { ownerId: string; kind: string; name?: string }): {
  ownerId: string;
  kind: string;
  name: string;
} {
  const ownerId = input.ownerId.trim();
  const kind = input.kind.trim();
  if (!ownerId) throw new Error('node ownerId must not be empty');
  if (!/^[a-z][a-z0-9-]*$/.test(kind)) {
    throw new Error(`node kind must be kebab-case, got: ${input.kind}`);
  }
  return { ownerId, kind, name: input.name ?? '' };
}
