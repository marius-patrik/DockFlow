import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  index,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { appSchema } from './namespaces';
import { nodes } from './nodes-schema';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * Node comments + tags (database.md §1): comments and tags attach to
 * `nodes.id` with real foreign keys, so one permission check
 * (`packages/server/src/node-access.ts`: owner / workspace membership
 * / share role, strongest wins) governs reading, commenting and
 * tagging instead of per-surface polymorphic references.
 *
 * `node_comments` threads through `parent_comment_id` (the mechanism
 * proves the parent is on the same node; the `(node_id, id)` unique
 * is the composite-FK target for the tenant flip), soft-deletes so a
 * thread keeps its shape, and carries `resolved_at` for review
 * threads. Author/resolver set-null on account erasure: the thread
 * survives anonymised. Projected comments (rows 12–13) reconcile
 * from per-kind editor state through `source`/`source_key` — the
 * partial unique on `(node_id, source, source_key)` is the
 * reconcile key — carrying the anchored `quote` and the display
 * `author_name` snapshot from the source blob.
 *
 * `tags` are workspace-scoped definitions with canonical lowercase
 * names — one live tag per (workspace, name) — and `node_tags` is
 * the join. All three tables carry the node's `workspace_id`
 * explicitly (NOT NULL from birth) so they are tenant-scoped and
 * composite-FK-ready; mechanism in
 * `packages/server/src/node-comments-tags.ts`, RLS in
 * `packages/server/src/db/node-comments-tags-rls-sql.ts`.
 */
export const NODE_COMMENT_SOURCES = ['node', 'document', 'sheet'] as const;

export const nodeComments = appSchema.table(
  'node_comments',
  {
    id: uuidv7PrimaryKey(),
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => user.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull().default(''),
    parentCommentId: uuid('parent_comment_id').references((): AnyPgColumn => nodeComments.id, {
      onDelete: 'cascade',
    }),
    body: text('body').notNull(),
    /** Anchored selection text for document comments. */
    quote: text('quote').notNull().default(''),
    source: text('source').notNull().default('node'),
    /** Source-local comment id; reconcile key for projected comments. */
    sourceKey: text('source_key'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: text('resolved_by').references(() => user.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('node_comments_workspace_idx').on(table.workspaceId, table.nodeId),
    // Thread read: one node's live comments in creation order.
    index('node_comments_node_created_idx')
      .on(table.nodeId, table.createdAt, table.id)
      .where(sql`${table.deletedAt} is null`),
    index('node_comments_author_idx').on(table.authorId),
    index('node_comments_parent_idx').on(table.parentCommentId),
    index('node_comments_resolved_by_idx').on(table.resolvedBy),
    // Composite-FK target for (node_id, parent_comment_id) at the
    // tenant flip; also proves a parent lives on the same node.
    uniqueIndex('node_comments_node_id_id_idx').on(table.nodeId, table.id),
    uniqueIndex('node_comments_source_key_idx')
      .on(table.nodeId, table.source, table.sourceKey)
      .where(sql`${table.sourceKey} is not null and ${table.deletedAt} is null`),
    check('node_comments_body_nonempty', sql`length(trim(${table.body})) > 0`),
    check('node_comments_source', sql`${table.source} in ('node', 'document', 'sheet')`),
    check(
      'node_comments_not_own_parent',
      sql`${table.parentCommentId} is null or ${table.parentCommentId} <> ${table.id}`,
    ),
  ],
);

export type NodeComment = typeof nodeComments.$inferSelect;

export const tags = appSchema.table(
  'tags',
  {
    id: uuidv7PrimaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Canonical lowercase name; writers normalise, the CHECK proves it. */
    name: text('name').notNull(),
    color: text('color'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('tags_workspace_idx').on(table.workspaceId, table.name),
    index('tags_created_by_idx').on(table.createdBy),
    // One live tag per (workspace, canonical name); a soft-deleted
    // tag frees the name for a fresh definition.
    uniqueIndex('tags_live_workspace_name_idx')
      .on(table.workspaceId, table.name)
      .where(sql`${table.deletedAt} is null`),
    check(
      'tags_name_canonical',
      sql`length(trim(${table.name})) > 0 and ${table.name} = lower(trim(${table.name}))`,
    ),
    check('tags_color_hex', sql`${table.color} is null or ${table.color} ~ '^#[0-9a-fA-F]{6}$'`),
  ],
);

export type Tag = typeof tags.$inferSelect;

export const nodeTags = appSchema.table(
  'node_tags',
  {
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    addedBy: text('added_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.nodeId, table.tagId] }),
    index('node_tags_workspace_idx').on(table.workspaceId, table.tagId),
    index('node_tags_tag_idx').on(table.tagId, table.nodeId),
    index('node_tags_added_by_idx').on(table.addedBy),
  ],
);

export type NodeTag = typeof nodeTags.$inferSelect;
