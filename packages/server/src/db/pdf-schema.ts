import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  serial,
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
import { uuidv7ExpandColumn } from './uuidv7';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * PDF annotations (highlights + sticky notes) for the PDF panel, per user.
 *
 * Kept in its own module so the PDF feature can land independently;
 * `packages/server/src/db/schema.ts` re-exports this file (see /tmp/pdf-integration.md)
 * so drizzle-kit picks the table up for migrations.
 *
 * `fileKey` identifies the document: `path:<project-relative path>` for
 * workspace files, `url:<sha256 hex of the URL>` for remote PDFs (the raw
 * URL is not stored). `rects` are page-relative fractions
 * ({x, y, w, h} in 0..1 of the displayed page box) captured at
 * `rotation` degrees; the client re-projects them when the view rotates.
 * For sticky notes `rects` holds a single zero-size anchor point.
 */
export const pdfAnnotations = appSchema.table(
  'pdf_annotations',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    /** Node identity for the annotated file (row 13): the writer
     * registers the `pdf` node first, so this is NOT NULL; the
     * migration backfills nodes for pre-existing file keys. */
    nodeId: uuid('node_id')
      .notNull()
      .references(() => nodes.id, { onDelete: 'cascade' }),
    fileKey: text('file_key').notNull(),
    /** 1-based page number. */
    page: integer('page').notNull(),
    /** 'highlight' | 'note' */
    type: text('type').notNull(),
    rects: jsonb('rects').notNull(),
    /** View rotation (0/90/180/270) the rects were captured at. */
    rotation: integer('rotation').notNull().default(0),
    color: text('color').notNull().default('yellow'),
    /** Selected text for highlights, note body for sticky notes. */
    text: text('text').notNull().default(''),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('pdf_annotations_uuid_id_idx').on(table.uuidId),
    index('pdf_annotations_user_file_idx').on(
      table.userId,
      table.fileKey,
      table.page,
      table.createdAt,
      table.id,
    ),
    index('pdf_annotations_node_idx').on(table.nodeId, table.page),
    index('pdf_annotations_workspace_idx').on(table.workspaceId, table.userId),
    check('pdf_annotations_type', sql`${table.type} in ('highlight', 'note')`),
    schemaVersionCheck('pdf_annotations', table.schemaVersion),
    jsonbSizeCheck('pdf_annotations', table.rects, 'auxiliary'),
  ],
);
