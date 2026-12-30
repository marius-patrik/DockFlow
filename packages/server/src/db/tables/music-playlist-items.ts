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
import { musicPlaylists } from './music-playlists';
import { musicTracks } from './music-tracks';

/**
 * Playlist membership as real join rows (DB slice 6, issue #298,
 * TODO row 119): replaces the JSONB `track_ids`/`item_ids` arrays as
 * the integrity-bearing copy — a deleted track/item cascades out of
 * every playlist instead of leaving a dangling id in JSON. Position
 * is explicit and unique per playlist; the JSONB arrays stay as the
 * read cache until writers switch over in a follow-up slice.
 */
export const musicPlaylistItems = pgTable(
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
    position: integer('position').notNull(),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playlistId, table.position] }),
    index('music_playlist_items_workspace_idx').on(table.workspaceId, table.playlistId),
    uniqueIndex('music_playlist_items_playlist_track_idx').on(table.playlistId, table.trackId),
    index('music_playlist_items_track_idx').on(table.trackId),
    check('music_playlist_items_position_nonneg', sql`${table.position} >= 0`),
  ],
);
