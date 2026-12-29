import { index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { workspaceIdColumn, workspaceIdNotNullCheck } from '../workspace-id-column';

/** Play history per account (music slice 3): snapshot title/artist so
 *  catalogue previews count too; trackId set for library tracks. */
export const musicHistory = pgTable(
  'music_history',
  {
    id: serial('id').primaryKey(),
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
    index('music_history_workspace_idx').on(table.workspaceId, table.userId),
    workspaceIdNotNullCheck('music_history', table.workspaceId),
    index('music_history_user_played_idx').on(table.userId, table.playedAt),
  ],
);
