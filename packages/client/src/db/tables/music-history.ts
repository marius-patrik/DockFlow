import { index, integer, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { uuidv7ExpandColumn } from '../uuidv7';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Play history per account (music slice 3): snapshot title/artist so
 *  catalogue previews count too; trackId set for library tracks. */
export const musicHistory = pgTable(
  'music_history',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    trackId: integer('track_id'),
    title: text('title').notNull(),
    artist: text('artist').notNull().default(''),
    album: text('album').notNull().default(''),
    artworkUrl: text('artwork_url'),
    contextLabel: text('context_label').notNull().default(''),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_history_uuid_id_idx').on(table.uuidId),
    index('music_history_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_history', table.workspaceId),
    index('music_history_user_played_idx').on(table.userId, table.playedAt),
  ],
);
