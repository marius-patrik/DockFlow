import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { videoLibraryItems } from './video-library-items';
import { videoPlaylists } from './video-playlists';

export const videoPlaylistItems = pgTable(
  'video_playlist_items',
  {
    playlistId: integer('playlist_id')
      .notNull()
      .references(() => videoPlaylists.id, { onDelete: 'cascade' }),
    itemId: integer('item_id')
      .notNull()
      .references(() => videoLibraryItems.id, { onDelete: 'cascade' }),
    // Expand phase (row 9): parent-derived workspace, stamped from the
    // playlist by trigger; composite FKs ride the NOT NULL flip.
    workspaceId: parentWorkspaceIdColumn(),
    position: integer('position').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.position] }),
    index('video_playlist_items_workspace_idx').on(table.workspaceId, table.playlistId),
    uniqueIndex('video_playlist_items_playlist_item_idx').on(table.playlistId, table.itemId),
    index('video_playlist_items_item_idx').on(table.itemId),
    check('video_playlist_items_position_nonneg', sql`${table.position} >= 0`),
  ],
);
