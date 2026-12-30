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
import { musicPlaylists } from './music-playlists';
import { musicTracks } from './music-tracks';

/**
 * Playlist membership as real join rows (DB slice 6, issue #298,
 * TODO row 119): replaces the JSONB `track_ids`/`item_ids` arrays as
 * the integrity-bearing copy — a deleted track/item cascades out of
 * every playlist instead of leaving a dangling id in JSON. Order is
 * a fractional `order_key` (unique per playlist, midpoint-minted on
 * move/insert — no renumbering); the JSONB arrays stay as the read
 * cache the sync writers derive from these rows.
 */
export const musicPlaylistItems = appSchema.table(
  'music_playlist_items',
  {
    playlistId: integer('playlist_id')
      .notNull()
      .references(() => musicPlaylists.id, { onDelete: 'cascade' }),
    trackId: integer('track_id')
      .notNull()
      .references(() => musicTracks.id, { onDelete: 'cascade' }),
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
    primaryKey({ columns: [table.playlistId, table.trackId] }),
    index('music_playlist_items_workspace_idx').on(table.workspaceId, table.playlistId),
    uniqueIndex('music_playlist_items_playlist_track_idx').on(table.playlistId, table.trackId),
    index('music_playlist_items_track_idx').on(table.trackId),
    uniqueIndex('music_playlist_items_playlist_order_key_idx').on(table.playlistId, table.orderKey),
    check(
      'music_playlist_items_order_key_shape',
      sql`${table.orderKey} ~ '^[0-9a-z]+$' and right(${table.orderKey}, 1) <> '0' and length(${table.orderKey}) <= 64`,
    ),
  ],
);
