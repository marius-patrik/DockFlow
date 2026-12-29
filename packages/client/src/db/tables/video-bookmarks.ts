import { index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { workspaceIdColumn } from '../workspace-id-column';

export const videoBookmarks = pgTable(
  'video_bookmarks',
  {
    id: serial('id').primaryKey(),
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
    index('video_bookmarks_workspace_idx').on(table.workspaceId, table.userId),
    index('video_bookmarks_user_path_idx').on(table.userId, table.path),
  ],
);
