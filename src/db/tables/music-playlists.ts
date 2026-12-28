import { index, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';

export const musicPlaylists = pgTable(
  'music_playlists',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    trackIds: jsonb('track_ids').notNull().default([]),
    /** manual = stored trackIds; smart = rules evaluated live (slice 5). */
    kind: text('kind').notNull().default('manual'),
    rules: jsonb('rules'),
    /** Playlist depth (slice 37): description, cover, folder, pinned,
     *  visibility, trash, collaborators, version history, activity —
     *  junk-repaired by normalizePlaylistDetails. */
    details: jsonb('details').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('music_playlists_user_updated_idx').on(table.userId, table.updatedAt)],
);
