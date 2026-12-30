import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { appSchema } from '../namespaces';
import { parentWorkspaceIdColumn } from '../workspace-id-column';
import { videoLibraryItems } from './video-library-items';
import { videoPlaylists } from './video-playlists';

export const videoPlaylistItems = appSchema.table(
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
    // Fractional order key (database.md §1, migration 0065): text
    // midpoint keys (`../order-key.ts`) so insert/move mints one
    // key between neighbours instead of renumbering the list.
    orderKey: text('order_key').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.itemId] }),
    index('video_playlist_items_workspace_idx').on(table.workspaceId, table.playlistId),
    uniqueIndex('video_playlist_items_playlist_item_idx').on(table.playlistId, table.itemId),
    index('video_playlist_items_item_idx').on(table.itemId),
    uniqueIndex('video_playlist_items_playlist_order_key_idx').on(table.playlistId, table.orderKey),
    check(
      'video_playlist_items_order_key_shape',
      sql`${table.orderKey} ~ '^[0-9a-z]+$' and right(${table.orderKey}, 1) <> '0' and length(${table.orderKey}) <= 64`,
    ),
  ],
);
