import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { documentStates } from './document-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { nodes } from './nodes-schema';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { sheetWorkbooks } from './tables/sheet-workbooks';
import { uuidv7PrimaryKey } from './uuidv7';
import { workspaces } from './workspace-schema';

/**
 * Node subtype tables (database.md §1, PLAN rows 12–13): class-table
 * inheritance under the unified `nodes` identity. `documents` and
 * `sheets` are 1:1 subtypes keyed by `node_id` PK/FK ON DELETE
 * CASCADE, carrying the queryable projection of the editor state
 * that stays in `document_states` / `sheet_workbooks` (the JSONB
 * interchange cache): documents project plaintext + word count,
 * sheets project tabs + sparse cells. Writers maintain both in the
 * save transaction (`packages/server/src/node-subtypes.ts`); the
 * maintenance reconciler backfills rows written before the subtypes
 * existed, so the projection is never a stale second truth.
 *
 * `node_comments` / `node_tags` / `node_tag_assignments` are the
 * cross-kind satellites: comments and tags attach to any node with
 * a real FK instead of living only inside per-kind JSONB blobs
 * (document comments reconcile into `node_comments` on save) or a
 * polymorphic (entity_type, entity_id) pair. Every table carries
 * the node's `workspace_id` NOT NULL from birth, so tenant RLS
 * applies directly (`packages/server/src/db/node-subtypes-rls-sql.ts`).
 */

export const DOCUMENT_MODES = ['wysiwyg', 'typst', 'latex', 'markdown', 'pdf'] as const;

export const documents = pgTable(
  'documents',
  {
    nodeId: uuid('node_id')
      .primaryKey()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Editor-state row this subtype projects; 1:1 both ways. */
    documentStateId: integer('document_state_id')
      .notNull()
      .references(() => documentStates.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('wysiwyg'),
    /** Plaintext projection maintained on every save (§1). */
    plaintext: text('plaintext').notNull().default(''),
    wordCount: integer('word_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('documents_document_state_idx').on(table.documentStateId),
    index('documents_workspace_idx').on(table.workspaceId, table.nodeId),
    check('documents_mode', sql`${table.mode} in ('wysiwyg', 'typst', 'latex', 'markdown', 'pdf')`),
    check('documents_word_count_nonnegative', sql`${table.wordCount} >= 0`),
  ],
);

export type DocumentSubtype = typeof documents.$inferSelect;

export const sheets = pgTable(
  'sheets',
  {
    nodeId: uuid('node_id')
      .primaryKey()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Workbook snapshot row this subtype projects; 1:1 both ways. */
    sheetWorkbookId: integer('sheet_workbook_id')
      .notNull()
      .references(() => sheetWorkbooks.id, { onDelete: 'cascade' }),
    tabCount: integer('tab_count').notNull().default(0),
    cellCount: integer('cell_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('sheets_sheet_workbook_idx').on(table.sheetWorkbookId),
    index('sheets_workspace_idx').on(table.workspaceId, table.nodeId),
    check('sheets_tab_count_nonnegative', sql`${table.tabCount} >= 0`),
    check('sheets_cell_count_nonnegative', sql`${table.cellCount} >= 0`),
  ],
);

export type SheetSubtype = typeof sheets.$inferSelect;

export const sheetTabs = pgTable(
  'sheet_tabs',
  {
    id: uuidv7PrimaryKey(),
    sheetNodeId: uuid('sheet_node_id')
      .notNull()
      .references(() => sheets.nodeId, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    /** Workbook-local worksheet id (`sheetOrder` entry). */
    tabKey: text('tab_key').notNull(),
    name: text('name').notNull(),
    position: integer('position').notNull(),
    rowCount: integer('row_count').notNull().default(1000),
    columnCount: integer('column_count').notNull().default(26),
    isHidden: boolean('is_hidden').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('sheet_tabs_sheet_tab_key_idx').on(table.sheetNodeId, table.tabKey),
    uniqueIndex('sheet_tabs_sheet_position_idx').on(table.sheetNodeId, table.position),
    index('sheet_tabs_workspace_idx').on(table.workspaceId, table.sheetNodeId),
    check('sheet_tabs_position_nonnegative', sql`${table.position} >= 0`),
    check('sheet_tabs_row_count_positive', sql`${table.rowCount} >= 1`),
    check('sheet_tabs_column_count_positive', sql`${table.columnCount} >= 1`),
    check('sheet_tabs_tab_key_nonempty', sql`length(trim(${table.tabKey})) > 0`),
  ],
);

export type SheetTab = typeof sheetTabs.$inferSelect;

/**
 * Sparse cell projection (§1): one row per non-empty cell, the
 * queryable truth beside the workbook JSONB cache. `input` is the
 * formula when the cell carries one, else the literal as entered;
 * the computed/literal value lands in exactly one typed column.
 */
export const sheetCells = pgTable(
  'sheet_cells',
  {
    tabId: uuid('tab_id')
      .notNull()
      .references(() => sheetTabs.id, { onDelete: 'cascade' }),
    sheetNodeId: uuid('sheet_node_id')
      .notNull()
      .references(() => sheets.nodeId, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    rowKey: integer('row_key').notNull(),
    colKey: integer('col_key').notNull(),
    input: text('input'),
    valueText: text('value_text'),
    valueNumber: doublePrecision('value_number'),
    valueBoolean: boolean('value_boolean'),
    /** Cell style payload (named-style id or style record). */
    format: jsonb('format'),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tabId, table.rowKey, table.colKey] }),
    index('sheet_cells_sheet_idx').on(table.sheetNodeId, table.rowKey, table.colKey),
    index('sheet_cells_workspace_idx').on(table.workspaceId, table.sheetNodeId),
    check('sheet_cells_row_key_nonnegative', sql`${table.rowKey} >= 0`),
    check('sheet_cells_col_key_nonnegative', sql`${table.colKey} >= 0`),
    check(
      'sheet_cells_one_typed_value',
      sql`num_nonnulls(${table.valueText}, ${table.valueNumber}, ${table.valueBoolean}) <= 1`,
    ),
    schemaVersionCheck('sheet_cells', table.schemaVersion),
    jsonbSizeCheck('sheet_cells', table.format, 'auxiliary'),
  ],
);

export type SheetCellRow = typeof sheetCells.$inferSelect;

export const NODE_COMMENT_SOURCES = ['node', 'document', 'sheet'] as const;

export const nodeComments = pgTable(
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
    body: text('body').notNull(),
    /** Anchored selection text for document comments. */
    quote: text('quote').notNull().default(''),
    source: text('source').notNull().default('node'),
    /** Source-local comment id; reconcile key for projected comments. */
    sourceKey: text('source_key'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('node_comments_node_idx').on(table.nodeId, table.createdAt),
    index('node_comments_workspace_idx').on(table.workspaceId, table.nodeId),
    index('node_comments_author_idx').on(table.authorId),
    uniqueIndex('node_comments_source_key_idx')
      .on(table.nodeId, table.source, table.sourceKey)
      .where(sql`${table.sourceKey} is not null`),
    check('node_comments_body_nonempty', sql`length(trim(${table.body})) > 0`),
    check('node_comments_source', sql`${table.source} in ('node', 'document', 'sheet')`),
  ],
);

export type NodeComment = typeof nodeComments.$inferSelect;

export const nodeTags = pgTable(
  'node_tags',
  {
    id: uuidv7PrimaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('node_tags_workspace_lower_name_idx').on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    check('node_tags_name_nonempty', sql`length(trim(${table.name})) > 0`),
  ],
);

export type NodeTag = typeof nodeTags.$inferSelect;

export const nodeTagAssignments = pgTable(
  'node_tag_assignments',
  {
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => nodeTags.id, { onDelete: 'cascade' }),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.nodeId, table.tagId] }),
    index('node_tag_assignments_tag_idx').on(table.tagId, table.nodeId),
    index('node_tag_assignments_workspace_idx').on(table.workspaceId, table.nodeId),
  ],
);

export type NodeTagAssignment = typeof nodeTagAssignments.$inferSelect;
