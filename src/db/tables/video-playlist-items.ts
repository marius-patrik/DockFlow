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
    position: integer('position').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.position] }),
    uniqueIndex('video_playlist_items_playlist_item_idx').on(table.playlistId, table.itemId),
    index('video_playlist_items_item_idx').on(table.itemId),
    check('video_playlist_items_position_nonneg', sql`${table.position} >= 0`),
  ],
);
