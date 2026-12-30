import { index, integer, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/**
 * Video bookmarks. Serial PK is legacy (PLAN row 67): `uuid_id` is
 * the expand-phase UUIDv7 (migration 0014 backfills it from
 * `created_at`; new rows mint it app-side). The contract phase —
 * NOT NULL, PK swap, serial drop — lands only after dual-write is
 * verified in production.
 */
export const videoBookmarks = pgTable(
  'video_bookmarks',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    path: text('path').notNull(),
    positionSec: integer('position_sec').notNull(),
    name: text('name').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('video_bookmarks_user_path_idx').on(
      table.userId,
      table.path,
      table.positionSec,
      table.id,
    ),
    uniqueIndex('video_bookmarks_uuid_id_idx').on(table.uuidId),
    index('video_bookmarks_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('video_bookmarks', table.workspaceId),
  ],
);
